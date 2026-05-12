import { addCalendarMonths } from './nfseEmitidasCache'
import type { PgdasMesLinha } from '../lib/pgdasPdfParse'

export const PGDAS_LANCAMENTOS_STORAGE_KEY = 'erp-apuracao-pgdas-lancamentos-v1'

export const PGDAS_LANCAMENTOS_CHANGED_EVENT = 'erp-apuracao-pgdas-lancamentos-changed'

/** empresaId → período YYYY-MM → valores */
export type PgdasLancamentosPersistidos = Record<
  string,
  Record<string, { receitaBruta: number; folhaMesAnterior: number }>
>

function readRoot(): PgdasLancamentosPersistidos {
  try {
    const raw = localStorage.getItem(PGDAS_LANCAMENTOS_STORAGE_KEY)
    if (!raw) return {}
    const j = JSON.parse(raw) as unknown
    if (!j || typeof j !== 'object') return {}
    return j as PgdasLancamentosPersistidos
  } catch {
    return {}
  }
}

function writeRoot(data: PgdasLancamentosPersistidos): void {
  localStorage.setItem(PGDAS_LANCAMENTOS_STORAGE_KEY, JSON.stringify(data))
}

/** Período no formato `YYYY-MM` (ex.: competência abril/2026 → `2026-04`). */
export function periodoPgdasKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`
}

/** Valores importados do PDF PGDAS-D para a empresa na competência, se existirem. */
export function loadPgdasLancamentoEmpresaPeriodo(
  empresaId: string,
  periodoYYYYMM: string,
): { receitaBruta: number; folhaMesAnterior: number } | null {
  const root = readRoot()
  const bloco = root[empresaId]
  if (!bloco) return null
  const row = bloco[periodoYYYYMM]
  if (!row) return null
  return { ...row }
}

/** Mescla linhas do PGDAS na empresa; retorna contagens de períodos novos vs já existentes. */
export function salvarPgdasLancamentosEmpresa(
  empresaId: string,
  linhas: PgdasMesLinha[],
): { inseridos: number; atualizados: number } {
  const root = readRoot()
  const atual = { ...(root[empresaId] ?? {}) }
  let inseridos = 0
  let atualizados = 0
  for (const r of linhas) {
    if (atual[r.periodo] !== undefined) atualizados += 1
    else inseridos += 1
    atual[r.periodo] = {
      receitaBruta: r.receitaBruta,
      folhaMesAnterior: r.folhaMesAnterior,
    }
  }
  root[empresaId] = atual
  writeRoot(root)
  try {
    window.dispatchEvent(new CustomEvent(PGDAS_LANCAMENTOS_CHANGED_EVENT))
  } catch {
    /* noop */
  }
  return { inseridos, atualizados }
}

/** Soma `folhaMesAnterior` do PGDAS importado nos últimos 12 meses (inclui o mês final). */
export function sumPgdasFolhaUltimos12Meses(empresaId: string, endYear: number, endMonth: number): number {
  const root = readRoot()
  const bloco = root[empresaId]
  if (!bloco) return 0
  let s = 0
  for (let i = 0; i < 12; i++) {
    const { year, month } = addCalendarMonths(endYear, endMonth, -i)
    const k = periodoPgdasKey(year, month)
    const row = bloco[k]
    if (row) s += row.folhaMesAnterior
  }
  return s
}

/** Soma receita bruta declarada no PGDAS (import) nos últimos 12 meses. */
export function sumPgdasReceitaUltimos12Meses(empresaId: string, endYear: number, endMonth: number): number {
  const root = readRoot()
  const bloco = root[empresaId]
  if (!bloco) return 0
  let s = 0
  for (let i = 0; i < 12; i++) {
    const { year, month } = addCalendarMonths(endYear, endMonth, -i)
    const k = periodoPgdasKey(year, month)
    const row = bloco[k]
    if (row) s += row.receitaBruta
  }
  return s
}

