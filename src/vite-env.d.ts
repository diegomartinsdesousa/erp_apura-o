/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_INFOSIMPLES_TOKEN?: string
  readonly VITE_INFOSIMPLES_CRYPTO_KEY?: string
  readonly VITE_INFOSIMPLES_API_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
