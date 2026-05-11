export const BUSCA_NFSE_CONFIG_STORAGE_KEY = 'erp-apuracao-busca-nfse-config-v1'

export const BUSCA_NFSE_CONFIG_CHANGED_EVENT = 'erp-apuracao-busca-nfse-config-changed'

export type BuscaNfseConfigPersisted = {
  token?: string
  cryptoKey?: string
  timeoutSec?: string
  pagina?: string
  consultaTipo?: 'emitidas' | 'detalhes'
  authMode?: 'login' | 'cert'
  loginCnpj?: string
  loginCpf?: string
  loginSenha?: string
  chave?: string
}

export function loadBuscaNfseConfig(): BuscaNfseConfigPersisted {
  try {
    const raw = localStorage.getItem(BUSCA_NFSE_CONFIG_STORAGE_KEY)
    if (!raw) return {}
    const j = JSON.parse(raw) as unknown
    if (!j || typeof j !== 'object') return {}
    return j as BuscaNfseConfigPersisted
  } catch {
    return {}
  }
}

export function saveBuscaNfseConfig(config: BuscaNfseConfigPersisted): void {
  localStorage.setItem(BUSCA_NFSE_CONFIG_STORAGE_KEY, JSON.stringify(config))
  window.dispatchEvent(new CustomEvent(BUSCA_NFSE_CONFIG_CHANGED_EVENT))
}

/** Token InfoSimples: variável de ambiente ou valor salvo na tela Integrações → Busca NFSe nacional. */
export function getInfosimplesToken(): string {
  const env = (import.meta.env.VITE_INFOSIMPLES_TOKEN as string | undefined)?.trim() ?? ''
  if (env) return env
  return loadBuscaNfseConfig().token?.trim() ?? ''
}

/** Timeout (segundos) para consultas NFS-e: Integrações ou 300. */
export function getInfosimplesNfseTimeoutSec(): string {
  const t = loadBuscaNfseConfig().timeoutSec?.replace(/\D/g, '').trim() ?? ''
  const n = parseInt(t, 10)
  if (Number.isFinite(n) && n >= 30 && n <= 3600) return String(n)
  return '300'
}
