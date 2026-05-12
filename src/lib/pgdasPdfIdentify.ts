import * as pdfjsLib from 'pdfjs-dist'
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { EmpresaRow } from '../data/empresasSeed'
import { cnpjDigits, formatCnpjInput, isValidCnpj } from './cnpj'

let workerSrcConfigured = false

function ensurePdfWorker(): void {
  if (workerSrcConfigured) return
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker
  workerSrcConfigured = true
}

/** Extrai texto das primeiras páginas (PGDAS costuma trazer CNPJ na capa). */
export async function extractPdfTextPrimeirasPaginas(
  data: ArrayBuffer,
  maxPages = 10,
): Promise<string> {
  ensurePdfWorker()
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(data) }).promise
  const n = Math.min(pdf.numPages, maxPages)
  const chunks: string[] = []
  for (let p = 1; p <= n; p++) {
    const page = await pdf.getPage(p)
    const content = await page.getTextContent()
    const line = content.items
      .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
      .join(' ')
    chunks.push(line)
  }
  return chunks.join('\n')
}

/** Todos os CNPJs válidos (14 dígitos) encontrados no texto. */
export function findValidCnpjsInText(text: string): string[] {
  const uniq = new Set<string>()
  const masked = text.matchAll(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/g)
  for (const m of masked) {
    const d = cnpjDigits(m[0])
    if (d.length === 14 && isValidCnpj(d)) uniq.add(d)
  }
  for (const m of text.matchAll(/\d+/g)) {
    const run = m[0]
    if (run.length < 14) continue
    for (let s = 0; s <= run.length - 14; s++) {
      const sub = run.slice(s, s + 14)
      if (isValidCnpj(sub)) uniq.add(sub)
    }
  }
  return [...uniq]
}

function firstIndexOfCnpjInText(text: string, digits: string): number {
  const masked = formatCnpjInput(digits)
  const positions: number[] = []
  let from = 0
  while (from < text.length) {
    const i = text.indexOf(digits, from)
    if (i < 0) break
    positions.push(i)
    from = i + 1
  }
  from = 0
  while (from < text.length) {
    const i = text.indexOf(masked, from)
    if (i < 0) break
    positions.push(i)
    from = i + 1
  }
  return positions.length ? Math.min(...positions) : Number.MAX_SAFE_INTEGER
}

/** Prioriza CNPJ cadastrado que aparece mais cedo no PDF (normalmente o declarante). */
export function matchEmpresaPeloPdf(
  text: string,
  empresas: EmpresaRow[],
): {
  cnpjDetectado: string
  empresa: EmpresaRow | null
  cnpjsNoArquivo: string[]
  multiplosCadastrados: boolean
} {
  const cnpjsNoArquivo = findValidCnpjsInText(text)
  const cadastro = new Map(empresas.map((e) => [e.cnpjDigits, e]))
  const noCadastro = cnpjsNoArquivo.filter((c) => cadastro.has(c))
  if (noCadastro.length === 0) {
    const primeiro = cnpjsNoArquivo.sort(
      (a, b) => firstIndexOfCnpjInText(text, a) - firstIndexOfCnpjInText(text, b),
    )[0]
    return {
      cnpjDetectado: primeiro ?? '',
      empresa: primeiro ? cadastro.get(primeiro) ?? null : null,
      cnpjsNoArquivo,
      multiplosCadastrados: false,
    }
  }
  const ordenados = [...noCadastro].sort(
    (a, b) => firstIndexOfCnpjInText(text, a) - firstIndexOfCnpjInText(text, b),
  )
  const escolhido = ordenados[0]!
  return {
    cnpjDetectado: escolhido,
    empresa: cadastro.get(escolhido) ?? null,
    cnpjsNoArquivo,
    multiplosCadastrados: ordenados.length > 1,
  }
}
