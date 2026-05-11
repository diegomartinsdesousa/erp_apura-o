/** Mantém apenas dígitos. */
export function cnpjDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 14)
}

/** Máscara 00.000.000/0000-00 */
export function formatCnpjInput(digits: string): string {
  const d = cnpjDigits(digits)
  if (d.length <= 2) return d
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}

function checksumDigit(base: string, weights: number[]): number {
  let sum = 0
  for (let i = 0; i < base.length; i++) {
    sum += Number(base[i]) * weights[i]!
  }
  const rest = sum % 11
  return rest < 2 ? 0 : 11 - rest
}

/** Valida dígitos verificadores (14 posições). */
export function isValidCnpj(value: string): boolean {
  const d = cnpjDigits(value)
  if (d.length !== 14) return false
  if (/^(\d)\1{13}$/.test(d)) return false

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]

  const dv1 = checksumDigit(d.slice(0, 12), w1)
  if (dv1 !== Number(d[12])) return false

  const dv2 = checksumDigit(d.slice(0, 13), w2)
  return dv2 === Number(d[13])
}
