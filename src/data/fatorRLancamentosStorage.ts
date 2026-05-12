export const FATOR_R_LANCAMENTOS_STORAGE_KEY = 'erp-apuracao-fator-r-lancamentos-v1'

export const FATOR_R_LANCAMENTOS_CHANGED_EVENT = 'erp-apuracao-fator-r-lancamentos-changed'

export type FatorRLinhaPersistida = {
  folha: number
  cpp: number
  /** Se null, a tela usa o total PGDAS 12m automático. */
  folha12mManual: number | null
  /** Se null, a tela usa RBT12 (NFS-e 12m) automático. */
  rbt12Manual: number | null
  confirmado: boolean
}

type Root = Record<string, FatorRLinhaPersistida>

function chave(empresaId: string, periodo: string): string {
  return `${empresaId}|${periodo}`
}

function readRoot(): Root {
  try {
    const raw = localStorage.getItem(FATOR_R_LANCAMENTOS_STORAGE_KEY)
    if (!raw) return {}
    const j = JSON.parse(raw) as unknown
    if (!j || typeof j !== 'object') return {}
    return j as Root
  } catch {
    return {}
  }
}

function writeRoot(data: Root): void {
  localStorage.setItem(FATOR_R_LANCAMENTOS_STORAGE_KEY, JSON.stringify(data))
}

function dispatch(): void {
  try {
    window.dispatchEvent(new CustomEvent(FATOR_R_LANCAMENTOS_CHANGED_EVENT))
  } catch {
    /* noop */
  }
}

export function loadFatorRLinha(empresaId: string, periodoYYYYMM: string): FatorRLinhaPersistida | null {
  const r = readRoot()[chave(empresaId, periodoYYYYMM)]
  return r ? { ...r } : null
}

export function saveFatorRLinha(empresaId: string, periodoYYYYMM: string, linha: FatorRLinhaPersistida): void {
  const root = readRoot()
  root[chave(empresaId, periodoYYYYMM)] = { ...linha }
  writeRoot(root)
  dispatch()
}

export function saveFatorRTodasEmpresas(
  periodoYYYYMM: string,
  linhas: { empresaId: string; linha: FatorRLinhaPersistida }[],
): void {
  const root = readRoot()
  for (const { empresaId, linha } of linhas) {
    root[chave(empresaId, periodoYYYYMM)] = { ...linha, confirmado: true }
  }
  writeRoot(root)
  dispatch()
}

/** Último dia do mês (1–31). */
export function ultimoDiaDoMes(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}
