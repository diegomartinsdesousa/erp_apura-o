export type ContadorRow = {
  id: string
  nome: string
  documentoDigits: string
  tipoDoc: 'cpf' | 'cnpj'
  temCertificado: boolean
}

export const contadoresSeed: ContadorRow[] = [
  {
    id: '1',
    nome: 'Maria Contadora Silva',
    documentoDigits: '39053344705',
    tipoDoc: 'cpf',
    temCertificado: true,
  },
  {
    id: '2',
    nome: 'Escritório Contábil Beta LTDA',
    documentoDigits: '19131243000006',
    tipoDoc: 'cnpj',
    temCertificado: false,
  },
]
