import { cnpjDigits, formatCnpjInput, isValidCnpj } from './cnpj'

export type TipoDocumentoContador = 'cpf' | 'cnpj'

export function cpfDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 11)
}

export function formatCpfInput(digits: string): string {
  const d = cpfDigits(digits)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

export function isValidCpf(value: string): boolean {
  const d = cpfDigits(value)
  if (d.length !== 11) return false
  if (/^(\d)\1{10}$/.test(d)) return false

  let sum = 0
  for (let i = 0; i < 9; i++) sum += Number(d[i]) * (10 - i)
  let rest = (sum * 10) % 11
  if (rest === 10) rest = 0
  if (rest !== Number(d[9])) return false

  sum = 0
  for (let i = 0; i < 10; i++) sum += Number(d[i]) * (11 - i)
  rest = (sum * 10) % 11
  if (rest === 10) rest = 0
  return rest === Number(d[10])
}

export function formatDocumentoContador(raw: string, tipo: TipoDocumentoContador): string {
  return tipo === 'cpf' ? formatCpfInput(raw) : formatCnpjInput(raw)
}

export function documentoDigits(raw: string, tipo: TipoDocumentoContador): string {
  return tipo === 'cpf' ? cpfDigits(raw) : cnpjDigits(raw)
}

export function isValidDocumentoContador(raw: string, tipo: TipoDocumentoContador): boolean {
  return tipo === 'cpf' ? isValidCpf(raw) : isValidCnpj(raw)
}
