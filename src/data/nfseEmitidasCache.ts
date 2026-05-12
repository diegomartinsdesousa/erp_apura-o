/** Mesma estrutura persistida por `NfsePage` em localStorage (lista emitidas por empresa). */
export type NfseEmitidaCachedRow = {
  id: string
  date: string
  numero: string
  venda: string
  cliente: string
  valor: number
  situacao: 'emitida' | 'falha' | 'cancelada' | 'aberto' | 'transmissao'
  situacaoTexto?: string
  chaveAcesso?: string
}

const NFSE_LIST_CACHE_PREFIX = 'erp-apuracao-nfse-emitidas-cache-v1'

export const NFSE_EMITIDAS_CACHE_CHANGED_EVENT = 'erp-apuracao-nfse-emitidas-cache-changed'

export function nfseListCacheKey(empresaId: string): string {
  return `${NFSE_LIST_CACHE_PREFIX}:${empresaId}`
}

export function loadNfseListCache(empresaId: string): NfseEmitidaCachedRow[] | null {
  if (!empresaId) return null
  try {
    const raw = localStorage.getItem(nfseListCacheKey(empresaId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as NfseEmitidaCachedRow[]) : null
  } catch {
    return null
  }
}

export function saveNfseListCache(empresaId: string, list: NfseEmitidaCachedRow[]): void {
  localStorage.setItem(nfseListCacheKey(empresaId), JSON.stringify(list))
  try {
    window.dispatchEvent(new CustomEvent(NFSE_EMITIDAS_CACHE_CHANGED_EVENT))
  } catch {
    /* noop */
  }
}

/** Competência típica do portal: MM/AAAA ou M/AAAA (coluna competência da API). */
export function parseCompetenciaMesAno(text: string | undefined): { month: number; year: number } | null {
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

export function rowMatchesCompetencia(
  row: NfseEmitidaCachedRow,
  year: number,
  month: number,
): boolean {
  const p = parseCompetenciaMesAno(row.venda)
  if (!p) return false
  return p.year === year && p.month === month
}

export function pickDefaultCompetenciaFromRows(
  rows: NfseEmitidaCachedRow[],
): { year: number; month: number } | null {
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

/** Soma valores de NFS-e emitidas na competência (usa cache da página NFS-e). */
export function sumNfseEmitidasNaCompetencia(
  rows: NfseEmitidaCachedRow[] | null,
  year: number,
  month: number,
): number {
  if (!rows?.length) return 0
  let s = 0
  for (const r of rows) {
    if (r.situacao !== 'emitida') continue
    if (!rowMatchesCompetencia(r, year, month)) continue
    s += Number.isFinite(r.valor) ? r.valor : 0
  }
  return s
}

/** Soma NFS-e emitidas nos últimos `meses` meses corridos terminando em (endYear, endMonth). */
export function sumNfseEmitidasUltimosMeses(
  rows: NfseEmitidaCachedRow[] | null,
  endYear: number,
  endMonth: number,
  meses: number,
): number {
  let total = 0
  for (let i = 0; i < meses; i++) {
    const { year, month } = addCalendarMonths(endYear, endMonth, -i)
    total += sumNfseEmitidasNaCompetencia(rows, year, month)
  }
  return total
}

export function addCalendarMonths(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const d = new Date(year, month - 1 + delta, 1)
  return { year: d.getFullYear(), month: d.getMonth() + 1 }
}

export function formatCompetenciaTitulo(month: number, year: number): string {
  const raw = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  )
  if (!raw.length) return raw
  const lower = raw.toLocaleLowerCase('pt-BR')
  return lower.charAt(0).toLocaleUpperCase('pt-BR') + lower.slice(1)
}
