/** Resposta resumida da consulta `receita-federal/nfse-detalhes` (InfoSimples API v2). */
export type InfosimplesNfseDetalhesNota = {
  danfse_url?: string
  xml_url?: string
  site_receipt?: string
  detalhes_nota?: Record<string, string | number | null | undefined>
}

export type InfosimplesNfseDetalhesResponse = {
  code: number
  code_message?: string
  errors?: string[]
  header?: {
    api_version?: string
    service?: string
    billable?: boolean
    price?: string
    elapsed_time_in_milliseconds?: number
    requested_at?: string
    parameters?: Record<string, string>
  }
  data_count?: number
  data?: InfosimplesNfseDetalhesNota[]
  site_receipts?: string[]
}
