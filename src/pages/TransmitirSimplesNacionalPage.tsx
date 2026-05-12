import {
  Calculator,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileArchive,
  FileDown,
  FileText,
  RefreshCw,
  Send,
  User,
} from 'lucide-react'
import type { ReactNode } from 'react'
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
  sumNfseEmitidasUltimosMeses,
} from '../data/nfseEmitidasCache'
import { periodoPgdasKey } from '../data/pgdasImportStorage'
import {
  loadTransmitirLinha,
  saveTransmitirLinha,
  saveTransmitirVarias,
  TRANSMITIR_SIMPLES_CHANGED_EVENT,
  type TransmitirDeclaracaoStatus,
  type TransmitirLinhaPersistida,
} from '../data/transmitirSimplesStorage'
import { cnpjDigits, formatCnpjInput } from '../lib/cnpj'

const fmt = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtPct = (n: number) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'

function linhaDefault(): TransmitirLinhaPersistida {
  return {
    status: 'pendente',
    prontoCalculo: false,
    valorDas: 0,
    percentual: 0,
  }
}

function mergeLinha(p: TransmitirLinhaPersistida | null): TransmitirLinhaPersistida {
  return { ...linhaDefault(), ...p }
}

/** Simulação local do DAS (substituir por motor fiscal / integração). */
function simularDas(receitaComp: number): { valor: number; percentual: number } {
  if (receitaComp <= 0) return { valor: 0, percentual: 0 }
  const aliq = 0.06
  return { valor: Math.round(receitaComp * aliq * 100) / 100, percentual: aliq * 100 }
}

export function TransmitirSimplesNacionalPage() {
  const [empresas, setEmpresas] = useState<EmpresaRow[]>(() => loadEmpresas())
  const [compMonth, setCompMonth] = useState(() => new Date().getMonth() + 1)
  const [compYear, setCompYear] = useState(() => new Date().getFullYear())
  const [tick, setTick] = useState(0)
  const [filtroEmpresa, setFiltroEmpresa] = useState('')
  const [filtroCnpj, setFiltroCnpj] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<'todas' | 'ativas' | 'inativas'>('todas')
  const [filtroStatus, setFiltroStatus] = useState<
    'todas' | 'pendente' | 'prontas' | 'enviada' | 'erro'
  >('todas')
  const [selecionados, setSelecionados] = useState<Set<string>>(() => new Set())

  const periodo = useMemo(() => periodoPgdasKey(compYear, compMonth), [compYear, compMonth])
  const tituloComp = useMemo(() => formatCompetenciaTitulo(compMonth, compYear), [compMonth, compYear])

  const reloadEmpresas = useCallback(() => setEmpresas(loadEmpresas()), [])

  useEffect(() => {
    const bump = () => setTick((t) => t + 1)
    window.addEventListener(EMPRESAS_CHANGED_EVENT, reloadEmpresas)
    window.addEventListener(NFSE_EMITIDAS_CACHE_CHANGED_EVENT, bump)
    window.addEventListener(TRANSMITIR_SIMPLES_CHANGED_EVENT, bump)
    return () => {
      window.removeEventListener(EMPRESAS_CHANGED_EVENT, reloadEmpresas)
      window.removeEventListener(NFSE_EMITIDAS_CACHE_CHANGED_EVENT, bump)
      window.removeEventListener(TRANSMITIR_SIMPLES_CHANGED_EVENT, bump)
    }
  }, [reloadEmpresas])

  const linhasBase = useMemo(() => {
    const ativas = empresas.filter((e) => {
      if (filtroTipo === 'ativas') return e.situacao === 'ativa'
      if (filtroTipo === 'inativas') return e.situacao === 'inativa'
      return true
    })
    const qE = filtroEmpresa.trim().toLowerCase()
    const qC = cnpjDigits(filtroCnpj)
    return ativas.filter((e) => {
      if (qE && !e.razaoSocial.toLowerCase().includes(qE)) return false
      if (qC && !e.cnpjDigits.includes(qC)) return false
      const lin = mergeLinha(loadTransmitirLinha(e.id, periodo))
      if (filtroStatus === 'pendente' && (lin.prontoCalculo || lin.status !== 'pendente')) return false
      if (filtroStatus === 'prontas' && (!lin.prontoCalculo || lin.status === 'enviada')) return false
      if (filtroStatus === 'enviada' && lin.status !== 'enviada') return false
      if (filtroStatus === 'erro' && lin.status !== 'erro') return false
      return true
    })
  }, [empresas, filtroEmpresa, filtroCnpj, filtroTipo, filtroStatus, periodo, tick])

  const todasAtivas = useMemo(() => empresas.filter((e) => e.situacao === 'ativa'), [empresas])

  const metricas = useMemo(() => {
    let okProntas = 0
    let enviadas = 0
    let pendentes = 0
    let erros = 0
    for (const e of todasAtivas) {
      const lin = mergeLinha(loadTransmitirLinha(e.id, periodo))
      if (lin.status === 'erro') erros += 1
      else if (lin.status === 'enviada') enviadas += 1
      else if (lin.prontoCalculo) okProntas += 1
      else pendentes += 1
    }
    const total = todasAtivas.length || 1
    return {
      totalEmpresas: todasAtivas.length,
      ok: okProntas,
      enviadas,
      pendentes,
      erros,
      pctOk: (okProntas / total) * 100,
      pctEnv: (enviadas / total) * 100,
      pctPen: (pendentes / total) * 100,
      pctErr: (erros / total) * 100,
    }
  }, [todasAtivas, periodo, tick])

  const trocarCompetencia = () => {
    setSelecionados(new Set())
    setTick((t) => t + 1)
  }

  const selecionarTodos = () => {
    setSelecionados(new Set(linhasBase.map((e) => e.id)))
  }

  const limparSelecao = () => setSelecionados(new Set())

  const calcularDas = () => {
    const out: { empresaId: string; linha: TransmitirLinhaPersistida }[] = []
    for (const e of todasAtivas) {
      const cache = loadNfseListCache(e.id)
      const receita = sumNfseEmitidasNaCompetencia(cache, compYear, compMonth)
      const prev = mergeLinha(loadTransmitirLinha(e.id, periodo))
      const sim = simularDas(receita)
      out.push({
        empresaId: e.id,
        linha: {
          ...prev,
          prontoCalculo: true,
          status: prev.status === 'enviada' ? 'enviada' : 'pendente',
          valorDas: sim.valor,
          percentual: sim.percentual,
        },
      })
    }
    saveTransmitirVarias(periodo, out)
    setTick((t) => t + 1)
  }

  const enviarLote = () => {
    if (selecionados.size === 0) {
      window.alert('Selecione ao menos uma empresa na tabela.')
      return
    }
    const out: { empresaId: string; linha: TransmitirLinhaPersistida }[] = []
    for (const id of selecionados) {
      const prev = mergeLinha(loadTransmitirLinha(id, periodo))
      out.push({
        empresaId: id,
        linha: {
          ...prev,
          status: 'enviada',
          prontoCalculo: true,
        },
      })
    }
    saveTransmitirVarias(periodo, out)
    setSelecionados(new Set())
    setTick((t) => t + 1)
    window.alert(
      `Lote simulado: ${out.length} declaração(ões) marcada(s) como enviada(s). Integração real com PGDAS-D virá em etapa seguinte.`,
    )
  }

  const emitirDasLote = () => {
    window.alert('Emissão de DAS em lote será integrada ao motor de arrecadação / Serpro em versão futura.')
  }

  const zipDas = () => {
    window.alert('Download ZIP dos DAS será habilitado após emissão em lote.')
  }

  const toggleSel = (id: string) => {
    setSelecionados((prev) => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  const toggleAllVisiveis = () => {
    const ids = linhasBase.map((e) => e.id)
    const allOn = ids.every((id) => selecionados.has(id))
    if (allOn) {
      setSelecionados((prev) => {
        const n = new Set(prev)
        for (const id of ids) n.delete(id)
        return n
      })
    } else {
      setSelecionados((prev) => {
        const n = new Set(prev)
        for (const id of ids) n.add(id)
        return n
      })
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-ca-border pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Transmitir • Simples Nacional</h1>
          <p className="mt-1 text-sm text-slate-600">PGDAS-D • Automação</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-ca-border bg-surface-muted px-3 py-1.5 text-sm font-semibold text-slate-800">
            <Calendar className="h-4 w-4 text-ca-primary" aria-hidden />
            Competência {periodo}
          </span>
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-ca-border bg-white text-slate-500">
            <User className="h-5 w-5" aria-hidden />
          </span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard label="Empresas" valor={String(metricas.totalEmpresas)} sub="Base do período" />
        <KpiCard
          label="OK"
          valor={String(metricas.ok)}
          sub={`${metricas.pctOk.toFixed(1)}% com DAS calculado`}
          accent="emerald"
        />
        <KpiCard
          label="Enviadas"
          valor={String(metricas.enviadas)}
          sub={`${metricas.pctEnv.toFixed(1)}% transmitidas`}
          accent="sky"
        />
        <KpiCard
          label="Pendentes"
          valor={String(metricas.pendentes)}
          sub={`${metricas.pctPen.toFixed(1)}% aguardando`}
          accent="amber"
        />
        <KpiCard
          label="Erros"
          valor={String(metricas.erros)}
          sub={`${metricas.pctErr.toFixed(1)}% falhas`}
          accent="red"
        />
      </div>

      <div className="rounded-xl border border-ca-border bg-white p-4 shadow-sm">
        <div className="flex h-4 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full bg-emerald-500 transition-all" style={{ width: `${metricas.pctOk}%` }} />
          <div className="h-full bg-sky-500 transition-all" style={{ width: `${metricas.pctEnv}%` }} />
          <div className="h-full bg-amber-500 transition-all" style={{ width: `${metricas.pctPen}%` }} />
          <div className="h-full bg-red-500 transition-all" style={{ width: `${metricas.pctErr}%` }} />
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Legenda: verde OK · azul enviadas · laranja pendentes · vermelho erros
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-ca-border bg-white p-4 shadow-sm lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="h-5 w-5 text-ca-primary" aria-hidden />
          <span className="text-sm font-semibold text-slate-800">{tituloComp}</span>
          <div className="flex rounded-lg border border-ca-border bg-surface-muted p-0.5">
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
            className="rounded-md border border-ca-border px-2 py-1.5 text-sm"
            value={`${compYear}-${String(compMonth).padStart(2, '0')}`}
            onChange={(e) => {
              const [y, m] = e.target.value.split('-').map((x) => parseInt(x, 10))
              if (Number.isFinite(y) && Number.isFinite(m)) {
                setCompYear(y)
                setCompMonth(m)
              }
            }}
          />
          <button
            type="button"
            onClick={trocarCompetencia}
            className="rounded-lg border border-ca-border bg-white px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
          >
            Trocar competência
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <ToolbarBtn onClick={selecionarTodos}>Selecionar todos</ToolbarBtn>
          <ToolbarBtn onClick={limparSelecao}>Limpar seleção</ToolbarBtn>
          <ToolbarBtn onClick={calcularDas}>
            <Calculator className="h-4 w-4" aria-hidden />
            Calcular DAS
          </ToolbarBtn>
          <button
            type="button"
            onClick={enviarLote}
            className="inline-flex items-center gap-2 rounded-lg bg-ca-primary px-4 py-2 text-sm font-bold uppercase tracking-wide text-white shadow hover:bg-ca-primary-hover"
          >
            <Send className="h-4 w-4" aria-hidden />
            Enviar lote
          </button>
          <ToolbarBtn onClick={emitirDasLote}>Emitir DAS lote</ToolbarBtn>
          <ToolbarBtn onClick={zipDas}>
            <FileArchive className="h-4 w-4" aria-hidden />
            ZIP DAS
          </ToolbarBtn>
        </div>
      </div>

      <div className="rounded-xl border border-ca-border bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Filtros</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-semibold text-slate-600">
            Empresa
            <input
              value={filtroEmpresa}
              onChange={(e) => setFiltroEmpresa(e.target.value)}
              placeholder="Filtrar por Empresa"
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
            Tipo
            <select
              value={filtroTipo}
              onChange={(e) => setFiltroTipo(e.target.value as typeof filtroTipo)}
              className="mt-1 w-full rounded-md border border-ca-border px-3 py-2 text-sm"
            >
              <option value="todas">Todas</option>
              <option value="ativas">Somente ativas</option>
              <option value="inativas">Somente inativas</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            Status declaração
            <select
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value as typeof filtroStatus)}
              className="mt-1 w-full rounded-md border border-ca-border px-3 py-2 text-sm"
            >
              <option value="todas">Todas</option>
              <option value="pendente">Pendente (sem DAS)</option>
              <option value="prontas">Prontas (DAS calculado)</option>
              <option value="enviada">Enviada</option>
              <option value="erro">Erro</option>
            </select>
          </label>
        </div>
      </div>

      <p className="rounded-lg border border-sky-100 bg-sky-50/90 px-4 py-3 text-sm text-slate-700">
        Receita e RBT12 vêm do cache de{' '}
        <Link to="/nfse" className="font-semibold text-ca-primary underline">
          NFS-e
        </Link>
        . «Calcular DAS» aplica apenas uma <strong>simulação local</strong> (6% sobre a receita da competência) até
        ligarmos ao motor PGDAS-D / Serpro.
      </p>

      <section className="overflow-hidden rounded-xl border border-ca-border bg-white shadow-sm">
        <div className="flex flex-col gap-2 border-b border-ca-border bg-surface-muted/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Empresas com lançamento em {periodo}
          </h2>
          <p className="text-sm text-slate-600">
            <span className="font-semibold">{linhasBase.length}</span> empresas ·{' '}
            <span className="text-emerald-700">{metricas.ok} com DAS</span> ·{' '}
            <span className="text-sky-700">{metricas.enviadas} enviadas</span>
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead>
              <tr className="border-b border-ca-border bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <th className="w-10 px-2 py-2">
                  <input
                    type="checkbox"
                    aria-label="Selecionar todos visíveis"
                    checked={
                      linhasBase.length > 0 && linhasBase.every((e) => selecionados.has(e.id))
                    }
                    onChange={toggleAllVisiveis}
                    className="rounded border-ca-border"
                  />
                </th>
                <th className="px-3 py-2">Empresa</th>
                <th className="px-3 py-2">CNPJ</th>
                <th className="px-3 py-2 text-right">Receita</th>
                <th className="px-3 py-2 text-right">RBT12</th>
                <th className="px-3 py-2 text-right">R$ DAS</th>
                <th className="px-3 py-2 text-right">%</th>
                <th className="px-3 py-2 text-center">OK</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-center">Ações</th>
              </tr>
            </thead>
            <tbody>
              {linhasBase.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-600">
                    Nenhuma empresa com os filtros atuais.
                  </td>
                </tr>
              ) : (
                linhasBase.map((e) => {
                  const cache = loadNfseListCache(e.id)
                  const receita = sumNfseEmitidasNaCompetencia(cache, compYear, compMonth)
                  const rbt12 = sumNfseEmitidasUltimosMeses(cache, compYear, compMonth, 12)
                  const lin = mergeLinha(loadTransmitirLinha(e.id, periodo))
                  const okCol = lin.prontoCalculo
                  return (
                    <tr key={e.id} className="border-b border-ca-border/80 hover:bg-slate-50/60">
                      <td className="px-2 py-2">
                        <input
                          type="checkbox"
                          checked={selecionados.has(e.id)}
                          onChange={() => toggleSel(e.id)}
                          className="rounded border-ca-border"
                          aria-label={`Selecionar ${e.razaoSocial}`}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-semibold text-slate-900">{e.razaoSocial}</div>
                        <div className="text-xs text-slate-500">
                          ID {e.id} · regime simples{e.situacao === 'inativa' ? ' · inativa' : ''}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-slate-700">
                        {formatCnpjInput(e.cnpjDigits)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-medium">{fmt(receita)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmt(rbt12)}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold text-slate-900">
                        {fmt(lin.valorDas)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmtPct(lin.percentual)}</td>
                      <td className="px-3 py-2 text-center text-lg">
                        {okCol ? <span className="text-emerald-600">✓</span> : '—'}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={lin.status} />
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="flex flex-wrap justify-center gap-0.5">
                          <IconAct
                            label="Transmitir"
                            onClick={() => {
                              saveTransmitirLinha(e.id, periodo, {
                                ...lin,
                                status: 'enviada',
                                prontoCalculo: true,
                              })
                              setTick((t) => t + 1)
                            }}
                          >
                            <Send className="h-4 w-4" />
                          </IconAct>
                          <IconAct
                            label="Recalcular"
                            onClick={() => {
                              const s = simularDas(receita)
                              saveTransmitirLinha(e.id, periodo, {
                                ...lin,
                                prontoCalculo: true,
                                valorDas: s.valor,
                                percentual: s.percentual,
                                status: lin.status === 'enviada' ? 'enviada' : 'pendente',
                              })
                              setTick((t) => t + 1)
                            }}
                          >
                            <RefreshCw className="h-4 w-4" />
                          </IconAct>
                          <IconAct label="Documento" onClick={() => window.alert('Documento em desenvolvimento.')}>
                            <FileText className="h-4 w-4" />
                          </IconAct>
                          <IconAct label="Visualizar" onClick={() => window.alert('Pré-visualização em desenvolvimento.')}>
                            <Eye className="h-4 w-4" />
                          </IconAct>
                          <IconAct label="Download" onClick={() => window.alert('Download em desenvolvimento.')}>
                            <Download className="h-4 w-4" />
                          </IconAct>
                          <IconAct label="Recibo" onClick={() => window.alert('Recibo em desenvolvimento.')}>
                            <FileDown className="h-4 w-4" />
                          </IconAct>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function KpiCard({
  label,
  valor,
  sub,
  accent,
}: {
  label: string
  valor: string
  sub: string
  accent?: 'emerald' | 'sky' | 'amber' | 'red'
}) {
  const ring =
    accent === 'emerald'
      ? 'ring-emerald-200'
      : accent === 'sky'
        ? 'ring-sky-200'
        : accent === 'amber'
          ? 'ring-amber-200'
          : accent === 'red'
            ? 'ring-red-200'
            : 'ring-ca-border/60'
  return (
    <div className={`rounded-xl border border-ca-border bg-white p-4 shadow-sm ring-1 ${ring}`}>
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{valor}</p>
      <p className="mt-1 text-xs text-slate-500">{sub}</p>
    </div>
  )
}

function ToolbarBtn({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-lg border border-ca-border bg-white px-3 py-2 text-xs font-bold uppercase tracking-wide text-slate-800 shadow-sm hover:bg-slate-50"
    >
      {children}
    </button>
  )
}

function StatusBadge({ status }: { status: TransmitirDeclaracaoStatus }) {
  const map: Record<TransmitirDeclaracaoStatus, { label: string; className: string }> = {
    pendente: { label: 'pendente', className: 'bg-amber-100 text-amber-900 ring-amber-200' },
    ok: { label: 'ok', className: 'bg-emerald-100 text-emerald-900 ring-emerald-200' },
    enviada: { label: 'enviada', className: 'bg-sky-100 text-sky-900 ring-sky-200' },
    erro: { label: 'erro', className: 'bg-red-100 text-red-900 ring-red-200' },
  }
  const x = map[status]
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${x.className}`}>
      {x.label}
    </span>
  )
}

function IconAct({
  children,
  label,
  onClick,
}: {
  children: ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="rounded-md border border-ca-border bg-white p-1.5 text-slate-600 shadow-sm hover:bg-slate-50 hover:text-ca-primary"
    >
      {children}
    </button>
  )
}
