import {
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { EmpresaRow } from '../data/empresasSeed'
import { EMPRESAS_CHANGED_EVENT, loadEmpresas } from '../data/empresasStorage'
import {
  addCalendarMonths,
  formatCompetenciaTitulo,
  loadNfseListCache,
  NFSE_EMITIDAS_CACHE_CHANGED_EVENT,
  sumNfseEmitidasNaCompetencia,
} from '../data/nfseEmitidasCache'
import {
  loadPgdasLancamentoEmpresaPeriodo,
  periodoPgdasKey,
  PGDAS_LANCAMENTOS_CHANGED_EVENT,
} from '../data/pgdasImportStorage'
import { cnpjDigits, formatCnpjInput } from '../lib/cnpj'

const fmt = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

type Fluxo = { ok: boolean; transmitido: boolean }

function fluxoKey(empresaId: string, periodo: string): string {
  return `${empresaId}|${periodo}`
}

type LinhaEmpresa = {
  empresa: EmpresaRow
  totalReceitaNfse: number
  pgdas: { receitaBruta: number; folhaMesAnterior: number } | null
  temCacheNfse: boolean
}

function montarLinhasEmpresa(empresas: EmpresaRow[], year: number, month: number): LinhaEmpresa[] {
  const periodo = periodoPgdasKey(year, month)
  return empresas.map((empresa) => {
    const cache = loadNfseListCache(empresa.id)
    const totalReceitaNfse = sumNfseEmitidasNaCompetencia(cache, year, month)
    return {
      empresa,
      totalReceitaNfse,
      pgdas: loadPgdasLancamentoEmpresaPeriodo(empresa.id, periodo),
      temCacheNfse: Boolean(cache && cache.length > 0),
    }
  })
}

export function ApuracaoPgdasPage() {
  const [empresas, setEmpresas] = useState<EmpresaRow[]>(() => loadEmpresas())
  const [compMonth, setCompMonth] = useState(() => new Date().getMonth() + 1)
  const [compYear, setCompYear] = useState(() => new Date().getFullYear())
  const [dataTick, setDataTick] = useState(0)
  const [filtroRazao, setFiltroRazao] = useState('')
  const [filtroCnpj, setFiltroCnpj] = useState('')
  const [filtroPerfil, setFiltroPerfil] = useState<'todos' | 'fatorR' | 'semFatorR'>('todos')
  const [filtroOk, setFiltroOk] = useState<'todos' | 'sim' | 'nao'>('todos')
  const [filtroTrans, setFiltroTrans] = useState<'todos' | 'sim' | 'nao'>('todos')
  const [fluxoPorChave, setFluxoPorChave] = useState<Record<string, Fluxo>>({})

  const periodo = useMemo(() => periodoPgdasKey(compYear, compMonth), [compYear, compMonth])
  const tituloComp = useMemo(() => formatCompetenciaTitulo(compMonth, compYear), [compMonth, compYear])

  const reloadEmpresas = useCallback(() => setEmpresas(loadEmpresas()), [])

  useEffect(() => {
    const onEmp = () => reloadEmpresas()
    window.addEventListener(EMPRESAS_CHANGED_EVENT, onEmp)
    const onPgdas = () => setDataTick((t) => t + 1)
    window.addEventListener(PGDAS_LANCAMENTOS_CHANGED_EVENT, onPgdas)
    window.addEventListener(NFSE_EMITIDAS_CACHE_CHANGED_EVENT, onPgdas)
    const onStorage = (e: StorageEvent) => {
      if (e.key?.includes('nfse-emitidas') || e.key?.includes('pgdas-lancamentos')) onPgdas()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(EMPRESAS_CHANGED_EVENT, onEmp)
      window.removeEventListener(PGDAS_LANCAMENTOS_CHANGED_EVENT, onPgdas)
      window.removeEventListener(NFSE_EMITIDAS_CACHE_CHANGED_EVENT, onPgdas)
      window.removeEventListener('storage', onStorage)
    }
  }, [reloadEmpresas])

  const linhasBase = useMemo(
    () => montarLinhasEmpresa(empresas, compYear, compMonth),
    [empresas, compYear, compMonth, dataTick],
  )

  const getFluxo = useCallback(
    (empresaId: string): Fluxo => fluxoPorChave[fluxoKey(empresaId, periodo)] ?? { ok: false, transmitido: false },
    [fluxoPorChave, periodo],
  )

  const setFluxo = useCallback((empresaId: string, patch: Partial<Fluxo>) => {
    const k = fluxoKey(empresaId, periodo)
    setFluxoPorChave((prev) => {
      const cur = prev[k] ?? { ok: false, transmitido: false }
      return { ...prev, [k]: { ...cur, ...patch } }
    })
  }, [periodo])

  const listaFiltrada = useMemo(() => {
    const qR = filtroRazao.trim().toLowerCase()
    const qC = cnpjDigits(filtroCnpj)
    return linhasBase.filter(({ empresa }) => {
      if (empresa.situacao === 'inativa') return false
      if (qR && !empresa.razaoSocial.toLowerCase().includes(qR)) return false
      if (qC && !empresa.cnpjDigits.includes(qC)) return false
      if (filtroPerfil === 'fatorR' && !empresa.fatorR) return false
      if (filtroPerfil === 'semFatorR' && empresa.fatorR) return false
      const f = getFluxo(empresa.id)
      if (filtroOk === 'sim' && !f.ok) return false
      if (filtroOk === 'nao' && f.ok) return false
      if (filtroTrans === 'sim' && !f.transmitido) return false
      if (filtroTrans === 'nao' && f.transmitido) return false
      return true
    })
  }, [linhasBase, filtroRazao, filtroCnpj, filtroPerfil, filtroOk, filtroTrans, getFluxo])

  const totalEmpresas = listaFiltrada.length
  const okCount = listaFiltrada.filter(({ empresa }) => getFluxo(empresa.id).ok).length
  const transCount = listaFiltrada.filter(({ empresa }) => getFluxo(empresa.id).transmitido).length
  const pendCount = Math.max(0, totalEmpresas - okCount)

  const pct = (n: number) => (totalEmpresas ? Math.round((n / totalEmpresas) * 100) : 0)

  const carregarCompetencia = () => {
    setDataTick((t) => t + 1)
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <ResumoCard label="Empresas" valor={String(totalEmpresas)} sub="No período e filtros" />
        <ResumoCard label="OK" valor={String(okCount)} sub="Marcadas como conferidas" accent="emerald" />
        <ResumoCard label="Transmitidas" valor={String(transCount)} sub="PGDAS transmitido" accent="sky" />
        <ResumoCard label="Pendentes" valor={String(pendCount)} sub="Sem OK" accent="amber" />
      </div>

      <div className="rounded-xl border border-ca-border bg-white p-4 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Progresso</p>
        <div className="mt-3 space-y-2">
          <BarraProgresso label="OK" pct={pct(okCount)} cor="bg-emerald-500" />
          <BarraProgresso label="Transmitido" pct={pct(transCount)} cor="bg-sky-500" />
          <BarraProgresso label="Pendente" pct={pct(pendCount)} cor="bg-amber-500" />
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-ca-border bg-white p-4 shadow-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="h-5 w-5 text-ca-primary" aria-hidden />
          <span className="text-sm font-semibold text-slate-800">{tituloComp}</span>
          <div className="flex items-center gap-1 rounded-lg border border-ca-border bg-surface-muted p-0.5">
            <button
              type="button"
              aria-label="Mês anterior"
              className="rounded-md p-1.5 text-slate-600 hover:bg-white"
              onClick={() => {
                const { year, month } = addCalendarMonths(compYear, compMonth, -1)
                setCompYear(year)
                setCompMonth(month)
              }}
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Próximo mês"
              className="rounded-md p-1.5 text-slate-600 hover:bg-white"
              onClick={() => {
                const { year, month } = addCalendarMonths(compYear, compMonth, 1)
                setCompYear(year)
                setCompMonth(month)
              }}
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          <input
            type="month"
            className="rounded-md border border-ca-border px-2 py-1.5 text-sm text-slate-800"
            value={`${compYear}-${String(compMonth).padStart(2, '0')}`}
            onChange={(e) => {
              const v = e.target.value
              const [y, m] = v.split('-').map((x) => parseInt(x, 10))
              if (Number.isFinite(y) && Number.isFinite(m)) {
                setCompYear(y)
                setCompMonth(m)
              }
            }}
          />
        </div>
        <button
          type="button"
          onClick={carregarCompetencia}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-ca-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-ca-primary-hover"
        >
          <RefreshCw className="h-4 w-4" aria-hidden />
          Carregar competência
        </button>
      </div>

      <div className="rounded-xl border border-ca-border bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Filtros</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block text-xs font-semibold text-slate-600">
            Razão social
            <input
              value={filtroRazao}
              onChange={(e) => setFiltroRazao(e.target.value)}
              placeholder="Filtrar por razão social"
              className="mt-1 w-full rounded-md border border-ca-border px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            CNPJ
            <input
              value={filtroCnpj}
              onChange={(e) => setFiltroCnpj(e.target.value)}
              placeholder="Filtrar por CNPJ"
              className="mt-1 w-full rounded-md border border-ca-border px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            Perfil
            <select
              value={filtroPerfil}
              onChange={(e) => setFiltroPerfil(e.target.value as typeof filtroPerfil)}
              className="mt-1 w-full rounded-md border border-ca-border px-3 py-2 text-sm"
            >
              <option value="todos">Todos os perfis</option>
              <option value="fatorR">Fator R</option>
              <option value="semFatorR">Sem Fator R</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            OK
            <select
              value={filtroOk}
              onChange={(e) => setFiltroOk(e.target.value as typeof filtroOk)}
              className="mt-1 w-full rounded-md border border-ca-border px-3 py-2 text-sm"
            >
              <option value="todos">OK: todos</option>
              <option value="sim">OK: sim</option>
              <option value="nao">OK: não</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            Transmitido
            <select
              value={filtroTrans}
              onChange={(e) => setFiltroTrans(e.target.value as typeof filtroTrans)}
              className="mt-1 w-full rounded-md border border-ca-border px-3 py-2 text-sm"
            >
              <option value="todos">Transmitido: todos</option>
              <option value="sim">Transmitido: sim</option>
              <option value="nao">Transmitido: não</option>
            </select>
          </label>
        </div>
      </div>

      <p className="rounded-lg border border-sky-100 bg-sky-50/80 px-4 py-3 text-sm text-slate-700">
        <strong>Origem dos dados:</strong> receita de <strong>NFS-e emitidas</strong> soma o cache de{' '}
        <Link to="/nfse" className="font-semibold text-ca-primary underline">
          Fiscal → NFS-e
        </Link>{' '}
        (use «Buscar NFS-e» por empresa). Empresas com <strong>Fator R</strong> exibem a folha do{' '}
        <strong>PGDAS-D importado</strong> em{' '}
        <Link to="/pgdas" className="font-semibold text-ca-primary underline">
          Importar PGDAS
        </Link>{' '}
        para a competência <strong>{periodo}</strong>.
      </p>

      {listaFiltrada.length === 0 ? (
        <p className="rounded-lg border border-ca-border bg-surface-muted px-4 py-6 text-center text-slate-600">
          Nenhuma empresa ativa com os filtros atuais.
        </p>
      ) : (
        <div className="space-y-4">
          {listaFiltrada.map(({ empresa, totalReceitaNfse, pgdas, temCacheNfse }) => (
            <CartaoEmpresaPgdas
              key={empresa.id}
              empresa={empresa}
              periodo={periodo}
              tituloComp={tituloComp}
              totalReceitaNfse={totalReceitaNfse}
              pgdas={pgdas}
              temCacheNfse={temCacheNfse}
              fluxo={getFluxo(empresa.id)}
              onFluxoChange={(patch) => setFluxo(empresa.id, patch)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function ResumoCard({
  label,
  valor,
  sub,
  accent,
}: {
  label: string
  valor: string
  sub: string
  accent?: 'emerald' | 'sky' | 'amber'
}) {
  const ring =
    accent === 'emerald'
      ? 'ring-emerald-200/80'
      : accent === 'sky'
        ? 'ring-sky-200/80'
        : accent === 'amber'
          ? 'ring-amber-200/80'
          : 'ring-ca-border/60'
  return (
    <div className={`rounded-xl border border-ca-border bg-white p-4 shadow-sm ring-1 ${ring}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-slate-900">{valor}</p>
      <p className="mt-1 text-xs text-slate-500">{sub}</p>
    </div>
  )
}

function BarraProgresso({ label, pct, cor }: { label: string; pct: number; cor: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-slate-600">
        <span>{label}</span>
        <span>{pct}%</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full rounded-full transition-all ${cor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function CartaoEmpresaPgdas({
  empresa,
  periodo,
  tituloComp,
  totalReceitaNfse,
  pgdas,
  temCacheNfse,
  fluxo,
  onFluxoChange,
}: {
  empresa: EmpresaRow
  periodo: string
  tituloComp: string
  totalReceitaNfse: number
  pgdas: { receitaBruta: number; folhaMesAnterior: number } | null
  temCacheNfse: boolean
  fluxo: Fluxo
  onFluxoChange: (patch: Partial<Fluxo>) => void
}) {
  const folha = pgdas?.folhaMesAnterior ?? 0
  const receitaPgdas = pgdas?.receitaBruta ?? 0
  const cpp = 0
  const folhaMaisCpp = folha + cpp
  const saldoPrefeitura = 0
  const diferenca = totalReceitaNfse - receitaPgdas

  const recFatorR = totalReceitaNfse

  return (
    <article className="overflow-hidden rounded-xl border border-ca-border bg-white shadow-sm">
      <div className="flex flex-col gap-4 border-b border-ca-border/80 bg-surface-muted/50 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Building2 className="h-5 w-5 shrink-0 text-ca-primary" aria-hidden />
            <h3 className="text-lg font-bold text-slate-900">{empresa.razaoSocial}</h3>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            CNPJ {formatCnpjInput(empresa.cnpjDigits)} · ID {empresa.id} · Simples Nacional · Anexo {empresa.anexo}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-900">
              {periodo}
            </span>
            <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
              {empresa.fatorR ? '1 perfil (Fator R)' : 'Sem Fator R'}
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:items-end">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700">
              <input
                type="checkbox"
                checked={fluxo.ok}
                onChange={(e) => onFluxoChange({ ok: e.target.checked })}
                className="rounded border-ca-border text-ca-primary"
              />
              <span className="inline-flex items-center gap-1">
                <span className={`h-2 w-2 rounded-full ${fluxo.ok ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                OK
              </span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700">
              <input
                type="checkbox"
                checked={fluxo.transmitido}
                onChange={(e) => onFluxoChange({ transmitido: e.target.checked })}
                className="rounded border-ca-border text-ca-primary"
              />
              <span className="inline-flex items-center gap-1">
                <span
                  className={`h-2 w-2 rounded-full ${fluxo.transmitido ? 'bg-sky-500' : 'bg-slate-300'}`}
                />
                Transmitido
              </span>
            </label>
          </div>
          <button
            type="button"
            className="w-full rounded-lg bg-ca-primary px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-white shadow hover:bg-ca-primary-hover sm:w-auto"
            onClick={() => {
              window.alert('Cálculo do DAS / integração com PGDAS será conectado em etapa seguinte.')
            }}
          >
            Calc DAS
          </button>
        </div>
      </div>

      {!temCacheNfse ? (
        <p className="border-b border-ca-border/80 bg-amber-50/80 px-4 py-2 text-sm text-amber-950">
          Sem cache de NFS-e para esta empresa. Abra{' '}
          <Link to="/nfse" className="font-semibold underline">
            NFS-e
          </Link>{' '}
          e use «Buscar NFS-e».
        </p>
      ) : null}

      {empresa.fatorR ? (
        <div className="p-4">
          <div className="rounded-lg border border-ca-border bg-slate-50/80 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-800">Fator R</span>
              {!pgdas ? (
                <span className="text-xs text-amber-800">
                  Sem lançamento PGDAS importado para {tituloComp}. Importe em{' '}
                  <Link to="/pgdas" className="font-semibold text-ca-primary underline">
                    Importar PGDAS
                  </Link>
                  .
                </span>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <CampoValor label="Total receita" valor={fmt(totalReceitaNfse)} />
              <CampoValor label="Rec. Fator R" valor={fmt(recFatorR)} />
              <CampoValor label="Folha" valor={fmt(folha)} hint="PGDAS-D (folha mês anterior)" />
              <CampoValor label="CPP" valor={fmt(cpp)} hint="Ajuste manual em versão futura" />
              <CampoValor label="Folha + CPP" valor={fmt(folhaMaisCpp)} />
              <CampoValor label="Saldo prefeitura" valor={fmt(saldoPrefeitura)} />
              <CampoValor
                label="Diferença"
                valor={fmt(diferenca)}
                destaque
                hint="NFS-e × receita bruta PGDAS (mesma competência)"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="p-4 text-sm text-slate-600">
          Empresa sem enquadramento em Fator R — apenas totais de NFS-e para a competência:{' '}
          <strong>{fmt(totalReceitaNfse)}</strong>.
        </div>
      )}
    </article>
  )
}

function CampoValor({
  label,
  valor,
  hint,
  destaque,
}: {
  label: string
  valor: string
  hint?: string
  destaque?: boolean
}) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <div
        className={`mt-1 rounded-md border px-3 py-2 text-sm font-semibold tabular-nums text-slate-900 ${
          destaque ? 'border-emerald-300 bg-emerald-50 ring-1 ring-emerald-200' : 'border-ca-border bg-white'
        }`}
      >
        {valor}
      </div>
      {hint ? <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  )
}
