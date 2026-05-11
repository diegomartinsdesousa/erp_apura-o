export type SituacaoEmpresa = 'ativa' | 'inativa'

export type EmpresaRow = {
  id: string
  razaoSocial: string
  cnpjDigits: string
  anexo: 'III'
  fatorR: boolean
  situacao: SituacaoEmpresa
  /** Senha do perfil no Portal Nacional de Gestão NFS-e (InfoSimples usa com login CPF ou CNPJ). */
  portalNfseSenha?: string
  /** Se informado, a consulta usa `login_cpf` no portal; caso contrário, `login_cnpj` = CNPJ da empresa. */
  portalNfseLoginCpfDigits?: string
}

export const empresasSeed: EmpresaRow[] = [
  {
    id: '1',
    razaoSocial: 'Alpha Serviços Digitais LTDA',
    cnpjDigits: '11222333000181',
    anexo: 'III',
    fatorR: true,
    situacao: 'ativa',
  },
  {
    id: '2',
    razaoSocial: 'Beta Consultoria ME',
    cnpjDigits: '19131243000006',
    anexo: 'III',
    fatorR: false,
    situacao: 'ativa',
  },
  {
    id: '3',
    razaoSocial: 'Gamma Engenharia SA',
    cnpjDigits: '55443322000016',
    anexo: 'III',
    fatorR: true,
    situacao: 'inativa',
  },
]
