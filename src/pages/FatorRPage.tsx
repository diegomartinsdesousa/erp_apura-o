import {
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Save,
  Search,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { EmpresaRow } from '../data/empresasSeed'
import { EMPRESAS_CHANGED_EVENT, loadEmpresas } from '../data/empresasStorage'
import {
  FATOR_R_LANCAMENTOS_CHANGED_EVENT,
  loadFatorRLinha,
  saveFatorRTodasEmpresas,
  ultimoDiaDoMes,
  type FatorRLinhaPersistida,
} from '../data/fatorRLancamentosStorage'
import {
  addCalendarMonths,
  formatCompetenciaTitulo,
  loadNfseListCache,
  NFSE_EMITIDAS_CACHE_CHANGED_EVENT,
  sumNfseEmitidasUltimosMeses,
} from '../data/nfseEmitidasCache'
import {
  loadPgdasLancamentoEmpresaPeriodo,
  periodoPgdasKey,
  PGDAS_LANCAMENTOS_CHANGED_EVENT,
  sumPgdasFolhaUltimos12Meses,
} from '../data/pgdasImportStorage'
import { cnpjDigits, formatCnpjInput } from '../lib/cnpj'

const fmt = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtPct = (n: number) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'

function formatCompetenciaAtencao(month: number, year: number): string {
  return formatCompetenciaTitulo(month, year).replace(/\s+de\s+/i, '/')
}

function parseBr(s: string): number {
  const t = s.trim().replace(/\./g, '').replace(',', '.')
  const n = parseFloat(t)
  return Number.isFinite(n) ? n : 0
}

function fmtBrInput(n: number): string {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

type Draft = {
  folha: string
  cpp: string
  folha12m: string
  rbt12: string
}

function draftFromPersist(p: FatorRLinhaPersistida | null): Draft {
  if (!p) {
    return {
      folha: fmtBrInput(0),
      cpp: fmtBrInput(0),
      folha12m: '',
      rbt12: '',
    }
  }
  return {
    folha: fmtBrInput(p.folha),
    cpp: fmtBrInput(p.cpp),
    folha12m: p.folha12mManual != null ? fmtBrInput(p.folha12mManual) : '',
    rbt12: p.rbt12Manual != null ? fmtBrInput(p.rbt12Manual) : '',
  }
}

function linhaPreenchida(p: FatorRLinhaPersistida | null, folha: number, cpp: number): boolean {
  if (p?.confirmado) return true
  return Math.abs(folha) > 0.0005 || Math.abs(cpp) > 0.0005
}

export function FatorRPage() {
  const [empresas, setEmpresas] = useState<EmpresaRow[]>(() => loadEmpresas())
  const [compMonth, setCompMonth] = useState(() => new Date().getMonth() + 1)
  const [compYear, setCompYear] = useState(() => new Date().getFullYear())
  const [tick, setTick] = useState(0)
  const [filtroRazao, setFiltroRazao] = useState('')
  const [filtroCnpj, setFiltroCnpj] = useState('')
  const [ocultarPreenchidas, setOcultarPreenchidas] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})

  const periodo = useMemo(() => periodoPgdasKey(compYear, compMonth), [compYear, compMonth])
  const tituloComp = useMemo(() => formatCompetenciaTitulo(compMonth, compYear), [compMonth, compYear])
  const tituloAtencao = useMemo(() => formatCompetenciaAtencao(compMonth, compYear), [compMonth, compYear])

  const empresasFatorR = useMemo(
    () => empresas.filter((e) => e.situacao === 'ativa' && e.fatorR),
    [empresas],
  )

  const reloadEmpresas = useCallback(() => setEmpresas(loadEmpresas()), [])

  useEffect(() => {
    const bump = () => setTick((t) => t + 1)
    window.addEventListener(EMPRESAS_CHANGED_EVENT, reloadEmpresas)
    window.addEventListener(NFSE_EMITIDAS_CACHE_CHANGED_EVENT, bump)
    window.addEventListener(PGDAS_LANCAMENTOS_CHANGED_EVENT, bump)
    window.addEventListener(FATOR_R_LANCAMENTOS_CHANGED_EVENT, bump)
    return () => {
      window.removeEventListener(EMPRESAS_CHANGED_EVENT, reloadEmpresas)
      window.removeEventListener(NFSE_EMITIDAS_CACHE_CHANGED_EVENT, bump)
      window.removeEventListener(PGDAS_LANCAMENTOS_CHANGED_EVENT, bump)
      window.removeEventListener(FATOR_R_LANCAMENTOS_CHANGED_EVENT, bump)
    }
  }, [reloadEmpresas])

  const metricasPorEmpresa = useMemo(() => {
    const map = new Map<
      string,
      {
        autoFolha12m: number
        autoRbt12: number
        persist: FatorRLinhaPersistida | null
      }
    >()
    for (const e of empresasFatorR) {
      const cache = loadNfseListCache(e.id)
      const autoRbt12 = sumNfseEmitidasUltimosMeses(cache, compYear, compMonth, 12)
      const autoFolha12m = sumPgdasFolhaUltimos12Meses(e.id, compYear, compMonth)
      map.set(e.id, {
        autoFolha12m,
        autoRbt12,
        persist: loadFatorRLinha(e.id, periodo),
      })
    }
    return map
  }, [empresasFatorR, compYear, compMonth, periodo, tick])

  const carregarCompetencia = () => {
    const next: Record<string, Draft> = {}
    for (const e of empresasFatorR) {
      const m = metricasPorEmpresa.get(e.id)
      if (!m) continue
      next[e.id] = draftFromPersist(m.persist)
    }
    setDrafts(next)
    setTick((t) => t + 1)
  }

  useEffect(() => {
    carregarCompetencia()
  }, [compYear, compMonth, empresasFatorR.length])

  const updateDraft = (empresaId: string, patch: Partial<Draft>) => {
    setDrafts((prev) => ({
      ...prev,
      [empresaId]: { ...prev[empresaId]!, ...patch },
    }))
  }

  const buscarCppTodos = () => {
    setDrafts((prev) => {
      const next = { ...prev }
      for (const e of empresasFatorR) {
        const pg = loadPgdasLancamentoEmpresaPeriodo(e.id, periodo)
        const d = next[e.id] ?? draftFromPersist(null)
        const cppNovo = pg?.folhaMesAnterior ?? 0
        next[e.id] = { ...d, cpp: fmtBrInput(cppNovo) }
      }
      return next
    })
  }

  const salvarTudo = () => {
    const linhas: { empresaId: string; linha: FatorRLinhaPersistida }[] = []
    for (const e of empresasFatorR) {
      const d = drafts[e.id] ?? draftFromPersist(loadFatorRLinha(e.id, periodo))
      const folha = parseBr(d.folha)
      const cpp = parseBr(d.cpp)
      const f12 = d.folha12m.trim() ? parseBr(d.folha12m) : null
      const r12 = d.rbt12.trim() ? parseBr(d.rbt12) : null
      linhas.push({
        empresaId: e.id,
        linha: {
          folha,
          cpp,
          folha12mManual: f12,
          rbt12Manual: r12,
          confirmado: true,
        },
      })
    }
    saveFatorRTodasEmpresas(periodo, linhas)
    setTick((t) => t + 1)
  }

  const listaBase = useMemo(() => {
    const qR = filtroRazao.trim().toLowerCase()
    const qC = cnpjDigits(filtroCnpj)
    return empresasFatorR.filter((e) => {
      if (qR && !e.razaoSocial.toLowerCase().includes(qR)) return false
      if (qC && !e.cnpjDigits.includes(qC)) return false
      return true
    })
  }, [empresasFatorR, filtroRazao, filtroCnpj])

  const lista = useMemo(() => {
    if (!ocultarPreenchidas) return listaBase
    return listaBase.filter((e) => {
      const m = metricasPorEmpresa.get(e.id)
      if (!m) return true
      const d = drafts[e.id] ?? draftFromPersist(m.persist)
      const folha = parseBr(d.folha)
      const cpp = parseBr(d.cpp)
      return !linhaPreenchida(m.persist, folha, cpp)
    })
  }, [listaBase, ocultarPreenchidas, drafts, metricasPorEmpresa])

  const total = empresasFatorR.length
  const preenchidas = empresasFatorR.filter((e) => {
    const m = metricasPorEmpresa.get(e.id)
    const d = drafts[e.id]
    if (!m || !d) return false
    return linhaPreenchida(m.persist, parseBr(d.folha), parseBr(d.cpp))
  }).length
  const pendentes = Math.max(0, total - preenchidas)
  const pctPre = total ? (preenchidas / total) * 100 : 0
  const pctPen = total ? (pendentes / total) * 100 : 0

  const ult = ultimoDiaDoMes(compYear, compMonth)
  const inicio = `01/${String(compMonth).padStart(2, '0')}/${compYear}`
  const fim = `${String(ult).padStart(2, '0')}/${String(compMonth).padStart(2, '0')}/${compYear}`

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden />
          <p>
            <strong>ATENÇÃO!</strong> Os dados que serão informados aqui são da competência{' '}
            <strong>{tituloAtencao}</strong>.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Resumo label="Empresas" valor={String(total)} sub="Somente Fator R" />
        <Resumo label="Preenchidas" valor={String(preenchidas)} sub={`${pctPre.toFixed(2)}% do total`} accent="emerald" />
        <Resumo label="Pendentes" valor={String(pendentes)} sub={`${pctPen.toFixed(2)}% do total`} accent="amber" />
        <Resumo label="Período" valor={tituloAtencao} sub={`${inicio} a ${fim}`} accent="sky" />
      </div>

      <div className="rounded-xl border border-ca-border bg-white p-4 shadow-sm">
        <p className="text-xs font-semibold uppercase text-slate-500">Progresso</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Barra label="Preenchidas" pct={pctPre} cor="bg-emerald-500" />
          <Barra label="Pendentes" pct={pctPen} cor="bg-amber-500" />
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-ca-border bg-white p-4 shadow-sm lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="h-5 w-5 text-ca-primary" aria-hidden />
          <span className="text-sm font-semibold text-slate-800">{tituloComp}</span>
          <div className="flex items-center gap-0.5 rounded-lg border border-ca-border bg-surface-muted p-0.5">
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
            onClick={carregarCompetencia}
            className="inline-flex items-center gap-2 rounded-lg border border-ca-border bg-white px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" aria-hidden />
            Carregar competência
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={buscarCppTodos}
            className="inline-flex items-center gap-2 rounded-lg border border-ca-border bg-white px-4 py-2 text-sm font-bold uppercase tracking-wide text-slate-800 shadow-sm hover:bg-slate-50"
          >
            <Search className="h-4 w-4" aria-hidden />
            Buscar CPP
          </button>
          <button
            type="button"
            onClick={salvarTudo}
            className="inline-flex items-center gap-2 rounded-lg bg-ca-primary px-4 py-2 text-sm font-bold uppercase tracking-wide text-white shadow-sm hover:bg-ca-primary-hover"
          >
            <Save className="h-4 w-4" aria-hidden />
            Salvar tudo
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-ca-border bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Filtros</h2>
        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
          <label className="block min-w-[200px] flex-1 text-xs font-semibold text-slate-600">
            Razão social
            <input
              value={filtroRazao}
              onChange={(e) => setFiltroRazao(e.target.value)}
              placeholder="Filtrar por razão social"
              className="mt-1 w-full rounded-md border border-ca-border px-3 py-2 text-sm"
            />
          </label>
          <label className="block min-w-[180px] flex-1 text-xs font-semibold text-slate-600">
            CNPJ
            <input
              value={filtroCnpj}
              onChange={(e) => setFiltroCnpj(e.target.value)}
              placeholder="Filtrar por CNPJ"
              className="mt-1 w-full rounded-md border border-ca-border px-3 py-2 text-sm"
            />
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={ocultarPreenchidas}
              onChange={(e) => setOcultarPreenchidas(e.target.checked)}
              className="rounded border-ca-border"
            />
            Ocultar empresas preenchidas
          </label>
          <button
            type="button"
            className="rounded-lg bg-ca-primary px-4 py-2 text-sm font-semibold text-white hover:bg-ca-primary-hover"
            onClick={() => setTick((t) => t + 1)}
          >
            Filtrar
          </button>
        </div>
      </div>

      <p className="rounded-lg border border-sky-100 bg-sky-50/90 px-4 py-3 text-sm text-slate-700">
        <strong>RBT12</strong> usa soma das <strong>NFS-e emitidas</strong> no cache (
        <Link to="/nfse" className="font-semibold text-ca-primary underline">
          NFS-e
        </Link>
        ). <strong>Folha 12M</strong> soma a coluna de folha do <strong>PGDAS importado</strong> (
        <Link to="/pgdas" className="font-semibold text-ca-primary underline">
          Importar PGDAS
        </Link>
        ). <strong>Buscar CPP</strong> copia o valor de folha do PGDAS da competência para a coluna CPP. Campos
        vazios em Folha12M / RBT12 usam os totais automáticos.
      </p>

      <section className="overflow-hidden rounded-xl border border-ca-border bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-ca-border bg-surface-muted/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Lançamento de Folha / CPP</h2>
            <p className="text-sm text-slate-600">Simples Fácil</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={buscarCppTodos}
              className="inline-flex items-center gap-2 rounded-lg border border-ca-border bg-white px-3 py-2 text-xs font-bold uppercase text-slate-800"
            >
              <Search className="h-3.5 w-3.5" aria-hidden />
              Buscar CPP
            </button>
            <button
              type="button"
              onClick={salvarTudo}
              className="inline-flex items-center gap-2 rounded-lg bg-ca-primary px-3 py-2 text-xs font-bold uppercase text-white"
            >
              <Save className="h-3.5 w-3.5" aria-hidden />
              Salvar
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead>
              <tr className="border-b border-ca-border bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <th className="px-3 py-2">Razão social</th>
                <th className="px-3 py-2">CNPJ</th>
                <th className="px-3 py-2 text-right">Folha</th>
                <th className="px-3 py-2 text-right">CPP</th>
                <th className="px-3 py-2 text-right">Folha+CPP</th>
                <th className="px-3 py-2 text-right">Folha12M</th>
                <th className="px-3 py-2 text-right">RBT12</th>
                <th className="px-3 py-2 text-right">% Fator R</th>
              </tr>
            </thead>
            <tbody>
              {lista.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-600">
                    Nenhuma empresa com os filtros atuais.
                  </td>
                </tr>
              ) : (
                lista.map((e) => {
                  const m = metricasPorEmpresa.get(e.id)!
                  const d = drafts[e.id] ?? draftFromPersist(null)
                  const folha = parseBr(d.folha)
                  const cpp = parseBr(d.cpp)
                  const folhaCpp = folha + cpp
                  const f12Auto = m.autoFolha12m
                  const r12Auto = m.autoRbt12
                  const f12 = d.folha12m.trim() ? parseBr(d.folha12m) : f12Auto
                  const r12 = d.rbt12.trim() ? parseBr(d.rbt12) : r12Auto
                  const pct = r12 > 0 ? (f12 / r12) * 100 : null
                  return (
                    <tr key={e.id} className="border-b border-ca-border/80 hover:bg-slate-50/80">
                      <td className="px-3 py-2 align-top">
                        <div className="font-semibold text-slate-900">{e.razaoSocial}</div>
                        <span className="mt-1 inline-block rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-900">
                          Fator R
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 align-top font-mono text-slate-700">
                        {formatCnpjInput(e.cnpjDigits)}
                      </td>
                      <td className="px-2 py-1.5 align-top">
                        <MoneyInput
                          value={d.folha}
                          onChange={(v) => updateDraft(e.id, { folha: v })}
                        />
                      </td>
                      <td className="px-2 py-1.5 align-top">
                        <MoneyInput value={d.cpp} onChange={(v) => updateDraft(e.id, { cpp: v })} />
                      </td>
                      <td className="px-3 py-2 align-top text-right font-semibold tabular-nums text-slate-800">
                        {fmt(folhaCpp)}
                      </td>
                      <td className="px-2 py-1.5 align-top">
                        <div className="text-[10px] text-slate-500">Auto {fmt(f12Auto)}</div>
                        <MoneyInput
                          value={d.folha12m}
                          onChange={(v) => updateDraft(e.id, { folha12m: v })}
                          placeholder="automático"
                        />
                      </td>
                      <td className="px-2 py-1.5 align-top">
                        <div className="text-[10px] text-slate-500">Auto {fmt(r12Auto)}</div>
                        <MoneyInput
                          value={d.rbt12}
                          onChange={(v) => updateDraft(e.id, { rbt12: v })}
                          placeholder="automático"
                        />
                      </td>
                      <td className="px-3 py-2 align-top text-right text-base font-semibold tabular-nums text-slate-900">
                        {pct != null ? fmtPct(pct) : '—'}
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

function Resumo({
  label,
  valor,
  sub,
  accent,
}: {
  label: string
  valor: string
  sub: string
  accent?: 'emerald' | 'amber' | 'sky'
}) {
  const ring =
    accent === 'emerald'
      ? 'ring-emerald-200'
      : accent === 'amber'
        ? 'ring-amber-200'
        : accent === 'sky'
          ? 'ring-sky-200'
          : 'ring-ca-border/60'
  return (
    <div className={`rounded-xl border border-ca-border bg-white p-4 shadow-sm ring-1 ${ring}`}>
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{valor}</p>
      <p className="mt-1 text-xs text-slate-500">{sub}</p>
    </div>
  )
}

function Barra({ label, pct, cor }: { label: string; pct: number; cor: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-slate-600">
        <span>{label}</span>
        <span>{pct.toFixed(2)}%</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full rounded-full ${cor}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  )
}

function MoneyInput({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return (
    <input
      type="text"
      inputMode="decimal"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full min-w-[7rem] rounded-md border border-ca-border bg-slate-50 px-2 py-1.5 text-right text-sm tabular-nums text-slate-900 focus:border-ca-primary/40 focus:outline-none focus:ring-1 focus:ring-ca-primary/30"
    />
  )
}
