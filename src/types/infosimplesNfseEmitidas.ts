/** Linha retornada em `notas_emitidas` (consulta receita-federal/nfse-emitidas). */
export type NfseEmitidaRow = {
  chave_acesso?: string
  competencia?: string
  cpf_cnpj?: string
  data_emissao?: string
  municipio_emissor?: string
  nome?: string
  normalizado_preco_servico?: number
  preco_servico?: string
  situacao?: string
}

export type InfosimplesNfseEmitidasDataBlock = {
  notas_emitidas?: NfseEmitidaRow[]
  total_paginas?: number | string
  total_registros?: number | string
}

export type InfosimplesNfseEmitidasResponse = {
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
  data?: InfosimplesNfseEmitidasDataBlock[]
}
