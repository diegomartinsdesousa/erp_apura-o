export const TRANSMITIR_SIMPLES_STORAGE_KEY = 'erp-apuracao-transmitir-simples-v1'

export const TRANSMITIR_SIMPLES_CHANGED_EVENT = 'erp-apuracao-transmitir-simples-changed'

export type TransmitirDeclaracaoStatus = 'pendente' | 'ok' | 'enviada' | 'erro'

export type TransmitirLinhaPersistida = {
  status: TransmitirDeclaracaoStatus
  /** Após «Calcular DAS» (simulação local). */
  prontoCalculo: boolean
  valorDas: number
  percentual: number
  erroMsg?: string
}

type Root = Record<string, TransmitirLinhaPersistida>

function chave(empresaId: string, periodo: string): string {
  return `${empresaId}|${periodo}`
}

function readRoot(): Root {
  try {
    const raw = localStorage.getItem(TRANSMITIR_SIMPLES_STORAGE_KEY)
    if (!raw) return {}
    const j = JSON.parse(raw) as unknown
    if (!j || typeof j !== 'object') return {}
    return j as Root
  } catch {
    return {}
  }
}

function writeRoot(data: Root): void {
  localStorage.setItem(TRANSMITIR_SIMPLES_STORAGE_KEY, JSON.stringify(data))
}

function dispatch(): void {
  try {
    window.dispatchEvent(new CustomEvent(TRANSMITIR_SIMPLES_CHANGED_EVENT))
  } catch {
    /* noop */
  }
}

export function loadTransmitirLinha(
  empresaId: string,
  periodoYYYYMM: string,
): TransmitirLinhaPersistida | null {
  const r = readRoot()[chave(empresaId, periodoYYYYMM)]
  return r ? { ...r } : null
}

export function saveTransmitirLinha(
  empresaId: string,
  periodoYYYYMM: string,
  linha: TransmitirLinhaPersistida,
): void {
  const root = readRoot()
  root[chave(empresaId, periodoYYYYMM)] = { ...linha }
  writeRoot(root)
  dispatch()
}

export function saveTransmitirVarias(
  periodoYYYYMM: string,
  linhas: { empresaId: string; linha: TransmitirLinhaPersistida }[],
): void {
  const root = readRoot()
  for (const { empresaId, linha } of linhas) {
    root[chave(empresaId, periodoYYYYMM)] = { ...linha }
  }
  writeRoot(root)
  dispatch()
}
