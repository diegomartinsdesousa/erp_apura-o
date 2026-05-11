import {
  Building2,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDown,
  Loader2,
  Printer,
  Search,
  Upload,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { EmpresaRow } from '../data/empresasSeed'
import {
  BUSCA_NFSE_CONFIG_CHANGED_EVENT,
  BUSCA_NFSE_CONFIG_STORAGE_KEY,
  getInfosimplesNfseTimeoutSec,
  getInfosimplesToken,
  loadBuscaNfseConfig,
} from '../data/buscaNfseConfigStorage'
import { EMPRESAS_CHANGED_EVENT, EMPRESAS_STORAGE_KEY, loadEmpresas } from '../data/empresasStorage'
import { PortalDropdown } from '../components/ui/PortalDropdown'
import { fetchAllNfseEmitidasPages, postNfseDetalhes } from '../lib/infosimplesNfseDetalhes'
import { cnpjDigits, formatCnpjInput } from '../lib/cnpj'
import type { NfseEmitidaRow } from '../types/infosimplesNfseEmitidas'

const fmt = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

type Row = {
  id: string
  date: string
  numero: string
  venda: string
  cliente: string
  valor: number
  situacao: 'emitida' | 'falha' | 'cancelada' | 'aberto' | 'transmissao'
  /** Texto retornado pelo portal (quando existir). */
  situacaoTexto?: string
  chaveAcesso?: string
}

const situacaoBadge: Record<
  Row['situacao'],
  { label: string; className: string }
> = {
  emitida: {
    label: 'Emitida com sucesso',
    className: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
  },
  falha: {
    label: 'Com falha',
    className: 'bg-red-50 text-red-800 ring-1 ring-red-200',
  },
  cancelada: {
    label: 'Cancelada',
    className: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
  },
  aberto: {
    label: 'Em aberto',
    className: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
  },
  transmissao: {
    label: 'Em transmissão',
    className: 'bg-amber-50 text-amber-900 ring-1 ring-amber-200',
  },
}

function mapPortalSituacao(raw?: string): Row['situacao'] {
  const t = (raw ?? '').toLowerCase()
  if (t.includes('cancel')) return 'cancelada'
  if (t.includes('falh') || t.includes('rejeit')) return 'falha'
  if (t.includes('transmit')) return 'transmissao'
  if (t.includes('emit') || t.includes('autoriz') || t.includes('normal') || t.includes('gerada'))
    return 'emitida'
  return 'aberto'
}

function parseValorEmitida(row: NfseEmitidaRow): number {
  if (row.normalizado_preco_servico != null && Number.isFinite(row.normalizado_preco_servico)) {
    return row.normalizado_preco_servico
  }
  const s = row.preco_servico ?? ''
  const cleaned = s.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')
  const n = parseFloat(cleaned)
  return Number.isFinite(n) ? n : 0
}

/** Chave numérica para a API de detalhes (NFS-e nacional: 50 dígitos; outros layouts: 44). */
function normalizaChaveNfseParaApi(raw: string): string | null {
  const digitos = raw.replace(/\D/g, '')
  if (digitos.length < 44 || digitos.length > 55) return null
  return digitos
}

function emitidaToRow(row: NfseEmitidaRow, idx: number): Row {
  const chaveBruta = row.chave_acesso
  const chaveTxt = (chaveBruta == null ? '' : String(chaveBruta)).trim()
  const chaveDigitos = chaveTxt.replace(/\D/g, '')
  const id = chaveDigitos ? `portal:${chaveDigitos}` : `portal:idx-${idx}`
  const st = row.situacao?.trim()
  return {
    id,
    date: row.data_emissao ?? '—',
    numero: chaveDigitos ? chaveDigitos.slice(-12) : String(idx + 1).padStart(6, '0'),
    venda: row.competencia ?? '—',
    cliente: row.nome ?? row.cpf_cnpj ?? '—',
    valor: parseValorEmitida(row),
    situacao: mapPortalSituacao(row.situacao),
    situacaoTexto: st || undefined,
    chaveAcesso: chaveDigitos.length > 0 ? chaveDigitos : undefined,
  }
}

const NFSE_LIST_CACHE_PREFIX = 'erp-apuracao-nfse-emitidas-cache-v1'

function nfseListCacheKey(empresaId: string): string {
  return `${NFSE_LIST_CACHE_PREFIX}:${empresaId}`
}

function loadNfseListCache(empresaId: string): Row[] | null {
  if (!empresaId) return null
  try {
    const raw = localStorage.getItem(nfseListCacheKey(empresaId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as Row[]) : null
  } catch {
    return null
  }
}

function saveNfseListCache(empresaId: string, list: Row[]): void {
  localStorage.setItem(nfseListCacheKey(empresaId), JSON.stringify(list))
}

/** Corpo comum às consultas NFS-e do portal (login CPF ou CNPJ da empresa + senha). */
function buildPortalLoginBody(empresa: EmpresaRow, token: string): Record<string, string> {
  const senha = empresa.portalNfseSenha?.trim()
  if (!senha) throw new Error('Cadastre a senha do portal NFS-e na empresa.')
  const body: Record<string, string> = {
    token,
    timeout: getInfosimplesNfseTimeoutSec(),
    login_senha: senha,
  }
  const cpf = empresa.portalNfseLoginCpfDigits?.trim()
  if (cpf && cpf.length === 11) body.login_cpf = cpf
  else body.login_cnpj = empresa.cnpjDigits
  return body
}

/**
 * XML/DANFS-e: prioriza CPF/CNPJ + senha salvos em Integrações → Busca NFSe nacional
 * (quando completos), pois costuma ser o mesmo perfil usado em «Detalhes por chave».
 * Caso contrário, usa o cadastro da empresa.
 */
function buildPortalLoginBodyForDetalhes(empresa: EmpresaRow, token: string): Record<string, string> {
  const cfg = loadBuscaNfseConfig()
  if (cfg.authMode === 'cert') {
    return buildPortalLoginBody(empresa, token)
  }
  const senhaInt = cfg.loginSenha?.trim()
  if (!senhaInt) {
    return buildPortalLoginBody(empresa, token)
  }
  const cnpjInt = cnpjDigits(cfg.loginCnpj ?? '')
  const cpfInt = (cfg.loginCpf ?? '').replace(/\D/g, '').slice(0, 11)
  if (cpfInt.length === 11 && cnpjInt.length === 14) {
    return buildPortalLoginBody(empresa, token)
  }
  if (cpfInt.length === 11) {
    return {
      token,
      timeout: getInfosimplesNfseTimeoutSec(),
      login_senha: senhaInt,
      login_cpf: cpfInt,
    }
  }
  if (cnpjInt.length === 14) {
    return {
      token,
      timeout: getInfosimplesNfseTimeoutSec(),
      login_senha: senhaInt,
      login_cnpj: cnpjInt,
    }
  }
  return buildPortalLoginBody(empresa, token)
}

/** Identifica o par login+senha (sem token) para deduplicar tentativas na API de detalhes. */
function portalNfseLoginSignature(body: Record<string, string>): string {
  const cpf = body.login_cpf ?? ''
  const cnpj = body.login_cnpj ?? ''
  const senha = body.login_senha ?? ''
  return `${cpf}|${cnpj}|${senha}`
}

/**
 * Corpos distintos para consulta de detalhes/XML/DANFS-e: primeiro o mesmo critério de
 * `buildPortalLoginBodyForDetalhes` (Integração, se completa), depois o cadastro da empresa.
 * Usado para repetir a chamada em 600–699 quando um perfil lista notas e o outro falha no portal.
 */
function collectNfseDetalhesLoginBodies(empresa: EmpresaRow, token: string): Record<string, string>[] {
  const out: Record<string, string>[] = []
  const seen = new Set<string>()
  const push = (fn: () => Record<string, string>) => {
    try {
      const b = fn()
      const sig = portalNfseLoginSignature(b)
      if (seen.has(sig)) return
      seen.add(sig)
      out.push(b)
    } catch {
      /* cadastro da empresa incompleto etc. */
    }
  }
  push(() => buildPortalLoginBodyForDetalhes(empresa, token))
  push(() => buildPortalLoginBody(empresa, token))
  return out
}

function totalsFromRows(rows: Row[]) {
  const z = { aberto: 0, transmissao: 0, emitida: 0, falha: 0, cancelada: 0 }
  for (const r of rows) {
    z[r.situacao] += r.valor
  }
  const total = z.aberto + z.transmissao + z.emitida + z.falha + z.cancelada
  return { ...z, total }
}

/** Competência típica do portal: MM/AAAA ou M/AAAA (coluna competência da API). */
function parseCompetenciaMesAno(text: string | undefined): { month: number; year: number } | null {
  if (!text?.trim()) return null
  const t = text.trim()
  const mmYy = /^(\d{1,2})\s*[\/\-]\s*(\d{4})$/u.exec(t)
  if (mmYy) {
    const month = parseInt(mmYy[1], 10)
    const year = parseInt(mmYy[2], 10)
    if (month >= 1 && month <= 12 && year >= 2000 && year <= 2100) return { month, year }
  }
  const yyMm = /^(\d{4})\s*[\/\-]\s*(\d{1,2})$/u.exec(t)
  if (yyMm) {
    const year = parseInt(yyMm[1], 10)
    const month = parseInt(yyMm[2], 10)
    if (month >= 1 && month <= 12 && year >= 2000 && year <= 2100) return { month, year }
  }
  return null
}

function addCalendarMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month - 1 + delta, 1)
  return { year: d.getFullYear(), month: d.getMonth() + 1 }
}

function formatCompetenciaTitulo(month: number, year: number): string {
  const raw = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  )
  if (!raw.length) return raw
  const lower = raw.toLocaleLowerCase('pt-BR')
  return lower.charAt(0).toLocaleUpperCase('pt-BR') + lower.slice(1)
}

function rowMatchesCompetencia(row: Row, year: number, month: number): boolean {
  const p = parseCompetenciaMesAno(row.venda)
  if (!p) return false
  return p.year === year && p.month === month
}

/** Maior (ano, mês) encontrado na lista — útil para abrir já no período mais recente com dados. */
function pickDefaultCompetenciaFromRows(rows: Row[]): { year: number; month: number } | null {
  let best: { year: number; month: number } | null = null
  for (const r of rows) {
    const p = parseCompetenciaMesAno(r.venda)
    if (!p) continue
    if (!best || p.year > best.year || (p.year === best.year && p.month > best.month)) {
      best = { year: p.year, month: p.month }
    }
  }
  return best
}

export function NfsePage() {
  const [empresas, setEmpresas] = useState<EmpresaRow[]>(() => loadEmpresas())
  const [empresaId, setEmpresaId] = useState('')
  const [allRows, setAllRows] = useState<Row[]>([])
  const [situacaoFiltro, setSituacaoFiltro] = useState<'todas' | 'emitida' | 'cancelada'>('todas')
  const [fonteDados, setFonteDados] = useState<'nenhuma' | 'portal'>('nenhuma')
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [buscaLoading, setBuscaLoading] = useState(false)
  const [buscaError, setBuscaError] = useState<string | null>(null)
  const [buscaInfo, setBuscaInfo] = useState<string | null>(null)
  const [configVersion, setConfigVersion] = useState(0)
  const [docDownloadRowId, setDocDownloadRowId] = useState<string | null>(null)
  const [docDownloadError, setDocDownloadError] = useState<string | null>(null)
  const [compMonth, setCompMonth] = useState(() => new Date().getMonth() + 1)
  const [compYear, setCompYear] = useState(() => new Date().getFullYear())
  const [textoBuscaTabela, setTextoBuscaTabela] = useState('')

  const reloadEmpresas = useCallback(() => setEmpresas(loadEmpresas()), [])

  useEffect(() => {
    const onChanged = () => reloadEmpresas()
    window.addEventListener(EMPRESAS_CHANGED_EVENT, onChanged)
    const onStorage = (e: StorageEvent) => {
      if (e.key === EMPRESAS_STORAGE_KEY) reloadEmpresas()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(EMPRESAS_CHANGED_EVENT, onChanged)
      window.removeEventListener('storage', onStorage)
    }
  }, [reloadEmpresas])

  useEffect(() => {
    const bump = () => setConfigVersion((v) => v + 1)
    window.addEventListener(BUSCA_NFSE_CONFIG_CHANGED_EVENT, bump)
    const onStorage = (e: StorageEvent) => {
      if (e.key === BUSCA_NFSE_CONFIG_STORAGE_KEY) bump()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(BUSCA_NFSE_CONFIG_CHANGED_EVENT, bump)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const tokenInfosimples = useMemo(() => getInfosimplesToken(), [configVersion])

  const empresaSelecionada = useMemo(
    () => empresas.find((e) => e.id === empresaId),
    [empresas, empresaId],
  )

  const podeBuscarPortal =
    Boolean(empresaSelecionada?.portalNfseSenha?.trim()) && Boolean(tokenInfosimples) && !buscaLoading

  useEffect(() => {
    setSelected(new Set())
    setBuscaError(null)
    setSituacaoFiltro('todas')
    setDocDownloadError(null)
    setTextoBuscaTabela('')
    const d = new Date()
    const fallbackComp = { year: d.getFullYear(), month: d.getMonth() + 1 }
    if (!empresaId) {
      setCompYear(fallbackComp.year)
      setCompMonth(fallbackComp.month)
      setAllRows([])
      setFonteDados('nenhuma')
      setBuscaInfo(null)
      return
    }
    const cached = loadNfseListCache(empresaId)
    if (cached && cached.length > 0) {
      setAllRows(cached)
      const snap = pickDefaultCompetenciaFromRows(cached) ?? fallbackComp
      setCompYear(snap.year)
      setCompMonth(snap.month)
      setFonteDados('portal')
      setBuscaInfo('Última lista carregada para esta empresa. Use «Buscar NFS-e» para atualizar do portal.')
    } else {
      setCompYear(fallbackComp.year)
      setCompMonth(fallbackComp.month)
      setAllRows([])
      setFonteDados('nenhuma')
      setBuscaInfo(null)
    }
  }, [empresaId])

  /** Lista completa retornada pelo portal (todas as páginas). A API não filtra por competência. */
  const rowsNaCompetencia = useMemo(
    () => allRows.filter((r) => rowMatchesCompetencia(r, compYear, compMonth)),
    [allRows, compYear, compMonth],
  )

  const displayRows = useMemo(() => {
    const situ =
      situacaoFiltro === 'todas' ? rowsNaCompetencia : rowsNaCompetencia.filter((r) => r.situacao === situacaoFiltro)
    const q = textoBuscaTabela.trim().toLowerCase()
    if (!q) return situ
    return situ.filter((r) => {
      const blob = [r.cliente, r.numero, r.venda, r.date, r.chaveAcesso ?? '', r.situacaoTexto ?? '']
        .join(' ')
        .toLowerCase()
      return blob.includes(q)
    })
  }, [rowsNaCompetencia, situacaoFiltro, textoBuscaTabela])

  useEffect(() => {
    setSelected(new Set())
  }, [situacaoFiltro, compYear, compMonth, textoBuscaTabela])

  const totals = useMemo(() => totalsFromRows(rowsNaCompetencia), [rowsNaCompetencia])

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAll = () => {
    if (selected.size === displayRows.length) setSelected(new Set())
    else setSelected(new Set(displayRows.map((r) => r.id)))
  }

  const baixarDocumentoNfse = async (row: Row, tipo: 'xml' | 'danfse', previewTab: Window | null = null) => {
    setDocDownloadError(null)
    if (!empresaSelecionada) {
      setDocDownloadError('Selecione uma empresa.')
      try {
        previewTab?.close()
      } catch {
        /* noop */
      }
      return
    }
    const chNorm = normalizaChaveNfseParaApi(row.chaveAcesso?.trim() ?? '')
    if (!chNorm) {
      const d = (row.chaveAcesso ?? '').replace(/\D/g, '').length
      setDocDownloadError(
        d === 0
          ? 'Sem chave de acesso nesta linha. Atualize com «Buscar NFS-e».'
          : `Chave com ${d} dígitos. A NFS-e nacional costuma ter 50 dígitos (44 em NF-e). São aceitos de 44 a 55 dígitos. Atualize a lista ou confira no portal.`,
      )
      try {
        previewTab?.close()
      } catch {
        /* noop */
      }
      return
    }
    const token = getInfosimplesToken()
    if (!token) {
      setDocDownloadError('Configure o token da API InfoSimples (.env ou Integrações → Busca NFSe nacional).')
      try {
        previewTab?.close()
      } catch {
        /* noop */
      }
      return
    }
    setDocDownloadRowId(row.id)
    try {
      const bases = collectNfseDetalhesLoginBodies(empresaSelecionada, token)
      if (bases.length === 0) {
        setDocDownloadError(
          'Cadastre a senha do portal NFS-e na empresa ou informe CPF/CNPJ + senha completos em Integrações → Busca NFSe nacional.',
        )
        try {
          previewTab?.close()
        } catch {
          /* noop */
        }
        return
      }
      let res: Awaited<ReturnType<typeof postNfseDetalhes>> | null = null
      let fezSegundaTentativaLogin = false
      for (let i = 0; i < bases.length; i++) {
        res = await postNfseDetalhes({ ...bases[i], chave: chNorm })
        if (res.code === 200) break
        const podeTentarOutroLogin =
          i + 1 < bases.length && res.code >= 600 && res.code <= 699
        if (!podeTentarOutroLogin) break
        fezSegundaTentativaLogin = true
      }
      if (!res || res.code !== 200) {
        const detail =
          [res?.code_message, ...(res?.errors ?? [])].filter(Boolean).join(' — ') ||
          'Sem mensagem detalhada da API.'
        const base = `Código ${res?.code ?? '—'}. ${detail}`
        let extra = ''
        if ((res?.code ?? 0) >= 600 && (res?.code ?? 0) <= 799) {
          extra =
            ' Falha de negócio no portal (sessão, chave ou perfil). Com dois logins distintos (Integração e empresa), o app repete a consulta automaticamente nos códigos 600–699. Confira se ambos batem com o portal; teste «Detalhes por chave» na Integração. Consulta pública: https://www.nfse.gov.br/consultapublica'
          if (fezSegundaTentativaLogin) {
            extra += ' A segunda tentativa (outro cadastro) também não obteve sucesso.'
          }
        } else if (/inesperado/i.test(detail)) {
          extra =
            ' Serviço do portal ou da InfoSimples pode estar indisponível. Tente novamente; confirme login em Integrações → Busca NFSe nacional.'
        }
        setDocDownloadError(base + extra)
        try {
          previewTab?.close()
        } catch {
          /* noop */
        }
        return
      }
      const item = res.data?.[0]
      if (!item) {
        const errs = res.errors?.filter(Boolean).join(' — ')
        setDocDownloadError(
          errs || 'A API respondeu sem o bloco da nota (data vazio). Tente «Buscar NFS-e» de novo ou teste em Integrações → Detalhes por chave.',
        )
        try {
          previewTab?.close()
        } catch {
          /* noop */
        }
        return
      }
      let url = tipo === 'xml' ? item.xml_url : item.danfse_url
      if (!url && tipo === 'danfse' && item.site_receipt) {
        url = item.site_receipt
      }
      if (!url) {
        setDocDownloadError(
          tipo === 'xml'
            ? 'A API não retornou link para o XML. Verifique se a nota existe no portal com o mesmo login.'
            : 'A API não retornou link para o DANFS-e. Notas muito recentes ou canceladas podem não ter PDF disponível.',
        )
        try {
          previewTab?.close()
        } catch {
          /* noop */
        }
        return
      }
      if (previewTab && !previewTab.closed) {
        try {
          previewTab.opener = null
          previewTab.location.href = url
        } catch {
          try {
            previewTab.close()
          } catch {
            /* noop */
          }
          window.open(url, '_blank', 'noopener,noreferrer')
        }
      } else {
        const w = window.open(url, '_blank', 'noopener,noreferrer')
        if (!w) {
          setDocDownloadError(
            'O navegador bloqueou a nova aba. Permita pop-ups para este site ou tente novamente após clicar em Baixar.',
          )
        }
      }
    } catch (e) {
      setDocDownloadError(e instanceof Error ? e.message : 'Falha ao consultar detalhes da NFS-e.')
      try {
        previewTab?.close()
      } catch {
        /* noop */
      }
    } finally {
      setDocDownloadRowId(null)
    }
  }

  const buscarNfsePortal = async () => {
    setBuscaError(null)
    setBuscaInfo(null)
    if (!empresaSelecionada) {
      setBuscaError('Selecione uma empresa.')
      return
    }
    const senha = empresaSelecionada.portalNfseSenha?.trim()
    if (!senha) {
      setBuscaError('Cadastre a senha do portal NFS-e na empresa (Cadastros → Empresas → editar).')
      return
    }
    const token = getInfosimplesToken()
    if (!token) {
      setBuscaError(
        'Informe o token da API InfoSimples no .env (VITE_INFOSIMPLES_TOKEN) ou salve em Integrações → Busca NFSe nacional.',
      )
      return
    }

    let body: Record<string, string>
    try {
      body = buildPortalLoginBody(empresaSelecionada, token)
    } catch (e) {
      setBuscaError(e instanceof Error ? e.message : 'Credenciais incompletas.')
      return
    }

    setBuscaLoading(true)
    try {
      const { notas, pagesFetched } = await fetchAllNfseEmitidasPages(body)
      const mapped = notas.map((n, i) => emitidaToRow(n, i))
      setAllRows(mapped)
      const snap = pickDefaultCompetenciaFromRows(mapped)
      if (snap) {
        setCompYear(snap.year)
        setCompMonth(snap.month)
      }
      setSituacaoFiltro('todas')
      saveNfseListCache(empresaSelecionada.id, mapped)
      setFonteDados('portal')
      setSelected(new Set())
      setBuscaInfo(
        mapped.length === 0
          ? 'Nenhuma NFS-e retornada para este perfil (verifique credenciais e período no portal).'
          : `${mapped.length} nota(s) em ${pagesFetched} página(s). A competência (mês/ano) filtra a tabela; a API não aceita filtro por competência — todas as páginas são buscadas e depois filtramos aqui.`,
      )
    } catch (e) {
      setBuscaError(e instanceof Error ? e.message : 'Falha ao buscar no portal.')
    } finally {
      setBuscaLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      {!tokenInfosimples ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-base text-amber-950">
          Para habilitar a busca no portal, defina o token da API InfoSimples no arquivo{' '}
          <code className="rounded bg-white/80 px-1">.env</code> (<code className="rounded bg-white/80 px-1">VITE_INFOSIMPLES_TOKEN</code>)
          ou salve-o em{' '}
          <Link to="/busca-nfse-nacional" className="font-semibold text-ca-primary underline">
            Integrações → Busca NFSe nacional
          </Link>{' '}
          (botão <strong>Salvar configurações</strong>).
        </p>
      ) : null}

      <div className="rounded-md border border-ca-border bg-surface-muted p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:max-w-md">
            <label htmlFor="nfse-empresa" className="text-sm font-semibold text-slate-800">
              Empresa
            </label>
            <div className="relative">
              <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                id="nfse-empresa"
                value={empresaId}
                onChange={(e) => {
                  setEmpresaId(e.target.value)
                  setBuscaError(null)
                }}
                className="w-full appearance-none rounded-md border border-ca-border bg-white py-2.5 pl-10 pr-8 text-base text-slate-900 outline-none focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
              >
                <option value="">Selecione a empresa</option>
                {empresas.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.razaoSocial} — {formatCnpjInput(e.cnpjDigits)}
                    {e.situacao === 'inativa' ? ' (inativa)' : ''}
                  </option>
                ))}
              </select>
            </div>
            {empresaSelecionada && !empresaSelecionada.portalNfseSenha?.trim() ? (
              <p className="text-sm text-amber-800">
                Esta empresa ainda não tem senha do portal NFS-e cadastrada. Acesse{' '}
                <strong>Cadastros → Empresas → Editar</strong> para informar a senha (e CPF do login, se aplicável).
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={buscarNfsePortal}
            disabled={!podeBuscarPortal || !empresaId}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-ca-primary px-5 text-base font-semibold text-white shadow-sm hover:bg-ca-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {buscaLoading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Search className="h-5 w-5" aria-hidden />}
            Buscar NFS-e
          </button>
        </div>
        {buscaError ? (
          <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-800" role="alert">
            {buscaError}
          </p>
        ) : null}
        {buscaInfo ? (
          <p className="mt-3 text-sm font-medium text-emerald-800" role="status">
            {buscaInfo}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="inline-flex h-11 items-center rounded-md bg-emerald-600 px-5 text-base font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          Nova NFS-e
        </button>
        <button
          type="button"
          className="inline-flex h-11 items-center rounded-md border border-ca-border bg-white px-4 text-base font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <Upload className="mr-1.5 h-4 w-4" aria-hidden />
          Exportar
        </button>
        <button
          type="button"
          className="inline-flex h-11 items-center rounded-md border border-ca-border bg-white px-4 text-base font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <Printer className="mr-1.5 h-4 w-4" aria-hidden />
          Imprimir
        </button>
        <button
          type="button"
          className="inline-flex h-11 items-center gap-1 rounded-md border border-ca-border bg-white px-4 text-base font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          Mais ações
          <ChevronsDown className="h-4 w-4 opacity-60" aria-hidden />
        </button>
      </div>

      <div className="rounded-md border border-ca-border bg-surface-muted p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-md border border-ca-border bg-white shadow-sm">
              <button
                type="button"
                className="px-2 py-2 text-slate-500 hover:bg-slate-50"
                aria-label="Mês anterior"
                onClick={() => {
                  const { year, month } = addCalendarMonths(compYear, compMonth, -1)
                  setCompYear(year)
                  setCompMonth(month)
                }}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="relative flex min-h-[2.75rem] min-w-[11rem] shrink-0 items-center justify-center gap-2 border-x border-ca-border px-3 py-1.5 sm:min-w-[12.5rem]">
                <Calendar className="pointer-events-none h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                <span className="pointer-events-none min-w-0 truncate px-1 text-center text-base font-semibold text-slate-800">
                  {formatCompetenciaTitulo(compMonth, compYear)}
                </span>
                <input
                  id="nfse-competencia-mes"
                  type="month"
                  value={`${compYear}-${String(compMonth).padStart(2, '0')}`}
                  title="Alterar competência"
                  onChange={(e) => {
                    const v = e.target.value
                    if (!v) return
                    const [y, m] = v.split('-').map((x) => parseInt(x, 10))
                    if (Number.isFinite(y) && Number.isFinite(m) && m >= 1 && m <= 12) {
                      setCompYear(y)
                      setCompMonth(m)
                    }
                  }}
                  className="absolute inset-0 z-10 cursor-pointer opacity-0"
                  aria-label="Competência (mês e ano)"
                />
              </div>
              <button
                type="button"
                className="px-2 py-2 text-slate-500 hover:bg-slate-50"
                aria-label="Próximo mês"
                onClick={() => {
                  const { year, month } = addCalendarMonths(compYear, compMonth, 1)
                  setCompYear(year)
                  setCompMonth(month)
                }}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              className="rounded-md border border-ca-border bg-white px-4 py-2.5 text-base font-medium text-ca-primary shadow-sm hover:bg-slate-50"
            >
              Mais filtros
            </button>
          </div>
          <label className="relative block w-full min-w-0 lg:max-w-md">
            <span className="sr-only">Pesquisar no período</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={textoBuscaTabela}
              onChange={(e) => setTextoBuscaTabela(e.target.value)}
              placeholder="Pesquisar na competência selecionada"
              className="w-full rounded-md border border-ca-border bg-white py-2.5 pl-10 pr-3 text-base text-slate-800 outline-none ring-ca-primary/0 focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
            />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <SummaryCard
          label="Emitidas"
          value={fmt(totals.emitida)}
          accent="border-emerald-500 text-emerald-800"
          selected={situacaoFiltro === 'emitida'}
          onClick={() => setSituacaoFiltro('emitida')}
        />
        <SummaryCard
          label="Canceladas"
          value={fmt(totals.cancelada)}
          accent="border-slate-400 text-slate-700"
          selected={situacaoFiltro === 'cancelada'}
          onClick={() => setSituacaoFiltro('cancelada')}
        />
        <SummaryCard
          label="Total da competência"
          value={fmt(totals.total)}
          accent="border-ca-rail bg-slate-50 text-ca-rail"
          emphasize
          selected={situacaoFiltro === 'todas'}
          onClick={() => setSituacaoFiltro('todas')}
        />
      </div>
      {allRows.length > 0 ? (
        <p className="text-xs text-slate-500">
          Competência (mês/ano) limita a tabela e os totais aos lançamentos daquele mês. Os três cards filtram por
          situação (emitidas, canceladas ou todas) dentro dessa competência.
        </p>
      ) : null}

      {docDownloadError ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-800" role="alert">
          {docDownloadError}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-md border border-ca-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] border-collapse text-left text-base">
            <thead>
              <tr className="border-b border-ca-border bg-slate-50/90 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="w-10 px-3 py-2.5">
                  <input
                    type="checkbox"
                    className="rounded border-slate-300"
                    checked={displayRows.length > 0 && selected.size === displayRows.length}
                    onChange={toggleAll}
                    aria-label="Selecionar todos"
                  />
                </th>
                <th className="px-3 py-2.5 font-semibold">Data</th>
                <th className="min-w-[140px] px-3 py-2.5 font-semibold">Chave (final)</th>
                <th className="px-3 py-2.5 font-semibold">Número</th>
                <th className="px-3 py-2.5 font-semibold">Competência</th>
                <th className="px-3 py-2.5 font-semibold">Cliente / descrição</th>
                <th className="px-3 py-2.5 font-semibold text-right">Valor</th>
                <th className="px-3 py-2.5 font-semibold">Situação</th>
                <th className="w-24 px-3 py-2.5 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {allRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-14 text-center text-base text-slate-500">
                    Nenhuma NFS-e na lista. Selecione a empresa com senha do portal cadastrada e clique em{' '}
                    <strong>Buscar NFS-e</strong> para carregar as notas emitidas do Portal Nacional.
                  </td>
                </tr>
              ) : rowsNaCompetencia.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-14 text-center text-base text-slate-500">
                    Nenhuma nota com competência <strong>{String(compMonth).padStart(2, '0')}/{compYear}</strong> nesta
                    lista. Use as setas ou o campo de mês para outro período — a busca no portal traz todas as notas
                    disponíveis; aqui mostramos só o mês escolhido.
                  </td>
                </tr>
              ) : displayRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-14 text-center text-base text-slate-500">
                    {textoBuscaTabela.trim() ? (
                      <>Nenhum resultado para «{textoBuscaTabela.trim()}». Limpe a pesquisa ou ajuste os filtros.</>
                    ) : (
                      <>
                        Nenhuma nota neste filtro de situação. Clique em <strong>Total da competência</strong> para ver
                        todas as situações do mês.
                      </>
                    )}
                  </td>
                </tr>
              ) : (
                displayRows.map((row, i) => (
                <tr
                  key={row.id}
                  className={`border-b border-ca-border last:border-0 ${
                    i % 2 === 1 ? 'bg-sky-50/40' : 'bg-white'
                  }`}
                >
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      className="rounded border-slate-300"
                      checked={selected.has(row.id)}
                      onChange={() => toggle(row.id)}
                      aria-label={`Selecionar ${row.numero}`}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">{row.date}</td>
                  <td
                    className="max-w-[160px] truncate px-3 py-2.5 font-mono text-xs text-slate-600"
                    title={row.chaveAcesso ?? ''}
                  >
                    {row.chaveAcesso ? `…${row.chaveAcesso.slice(-16)}` : '—'}
                  </td>
                  <td className="px-3 py-2.5">
                    <button type="button" className="font-medium text-ca-primary hover:underline">
                      {row.numero}
                    </button>
                  </td>
                  <td className="px-3 py-2.5">
                    <button type="button" className="font-medium text-ca-primary hover:underline">
                      {row.venda}
                    </button>
                  </td>
                  <td className="max-w-[220px] truncate px-3 py-2.5 text-slate-800">{row.cliente}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums text-slate-800">
                    {fmt(row.valor)}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-flex max-w-[220px] truncate rounded-full px-2.5 py-1 text-xs font-semibold ${situacaoBadge[row.situacao].className}`}
                      title={row.situacaoTexto ?? situacaoBadge[row.situacao].label}
                    >
                      {row.situacaoTexto ?? situacaoBadge[row.situacao].label}
                    </span>
                  </td>
                  <td className="relative px-3 py-2.5 text-right">
                    <NfseLinhaAcoes
                      row={row}
                      downloadBusy={docDownloadRowId !== null}
                      onDownload={baixarDocumentoNfse}
                    />
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-center text-sm text-slate-500">
        {fonteDados === 'portal'
          ? 'Dados obtidos do Portal de Gestão NFS-e via InfoSimples (lista completa por página). A última busca por empresa fica em cache; a competência e a pesquisa filtram só no navegador.'
          : 'Selecione a empresa, configure o token da API e a senha do portal na empresa, depois clique em Buscar NFS-e.'}
      </p>
    </div>
  )
}

/** Menu em portal evita click-through: o menu nativo details abria com o 1º item sob o cursor e disparava a API sem intenção. */
function NfseLinhaAcoes({
  row,
  downloadBusy,
  onDownload,
}: {
  row: Row
  downloadBusy: boolean
  onDownload: (row: Row, tipo: 'xml' | 'danfse', previewTab: Window | null) => void | Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)

  return (
    <PortalDropdown
      open={open}
      onOpenChange={setOpen}
      triggerRef={btnRef}
      menuId={`nfse-acoes-${row.id}`}
      trigger={
        <button
          ref={btnRef}
          type="button"
          className="inline-flex h-10 items-center gap-1 rounded-md border border-ca-border bg-white px-3 text-sm font-medium text-slate-600 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-controls={`nfse-acoes-${row.id}`}
          disabled={downloadBusy}
          onClick={() => setOpen((o) => !o)}
        >
          Ações
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 opacity-60 transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </button>
      }
      items={[
        {
          label: 'Baixar XML',
          onClick: () => {
            const previewTab = window.open('about:blank', '_blank', 'noopener,noreferrer')
            try {
              if (previewTab) previewTab.opener = null
            } catch {
              /* noop */
            }
            return onDownload(row, 'xml', previewTab)
          },
        },
        {
          label: 'DANFS-e (PDF)',
          onClick: () => {
            const previewTab = window.open('about:blank', '_blank', 'noopener,noreferrer')
            try {
              if (previewTab) previewTab.opener = null
            } catch {
              /* noop */
            }
            return onDownload(row, 'danfse', previewTab)
          },
        },
      ]}
    />
  )
}

function SummaryCard({
  label,
  value,
  accent,
  emphasize,
  selected,
  onClick,
}: {
  label: string
  value: string
  accent: string
  emphasize?: boolean
  selected?: boolean
  onClick?: () => void
}) {
  const selectedOutline = selected ? 'outline outline-2 outline-offset-2 outline-ca-primary' : ''
  const base = `rounded-md border-l-4 bg-white p-3 shadow-sm ring-1 ring-ca-border ${accent} ${
    emphasize ? 'ring-ca-primary/15' : ''
  } ${selectedOutline}`

  const content = (
    <>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums tracking-tight">{value}</p>
    </>
  )

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        className={`${base} w-full text-left transition hover:bg-slate-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ca-primary/50`}
      >
        {content}
      </button>
    )
  }

  return <div className={base}>{content}</div>
}
