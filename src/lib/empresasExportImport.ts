import type { EmpresaRow, SituacaoEmpresa } from '../data/empresasSeed'
import { cnpjDigits, formatCnpjInput, isValidCnpj } from './cnpj'

function slugFilePart(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function exportEmpresasExcel(empresas: EmpresaRow[]): Promise<void> {
  const XLSX = await import('xlsx')
  const data = empresas.map((e) => ({
    CNPJ: formatCnpjInput(e.cnpjDigits),
    'Razão social': e.razaoSocial,
    Anexo: 'III',
    'Fator R': e.fatorR ? 'Sim' : 'Não',
    Situação: e.situacao === 'ativa' ? 'Ativa' : 'Inativa',
  }))
  const ws = XLSX.utils.json_to_sheet(data)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Empresas')
  XLSX.writeFile(wb, `cadastro-empresas-${slugFilePart()}.xlsx`)
}

export async function exportEmpresasPdf(empresas: EmpresaRow[]): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  doc.setFontSize(14)
  doc.text('Cadastro de empresas — ERP Apuração', 14, 16)
  doc.setFontSize(9)
  doc.setTextColor(100)
  doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')}`, 14, 22)

  autoTable(doc, {
    startY: 26,
    head: [['CNPJ', 'Razão social', 'Anexo', 'Fator R', 'Situação']],
    body: empresas.map((e) => [
      formatCnpjInput(e.cnpjDigits),
      e.razaoSocial,
      'III',
      e.fatorR ? 'Sim' : 'Não',
      e.situacao === 'ativa' ? 'Ativa' : 'Inativa',
    ]),
    styles: { fontSize: 8, cellPadding: 1.5 },
    headStyles: { fillColor: [26, 58, 95], textColor: 255 },
    alternateRowStyles: { fillColor: [245, 248, 252] },
  })

  doc.save(`cadastro-empresas-${slugFilePart()}.pdf`)
}

export async function downloadEmpresasImportTemplate(): Promise<void> {
  const XLSX = await import('xlsx')
  const data = [
    {
      CNPJ: '11.222.333/0001-81',
      'Razão social': 'Exemplo Serviços LTDA',
      'Fator R': 'Sim',
      Situação: 'Ativa',
    },
  ]
  const ws = XLSX.utils.json_to_sheet(data)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Empresas')
  XLSX.writeFile(wb, `modelo-importacao-empresas-${slugFilePart()}.xlsx`)
}

type Raw = Record<string, unknown>

function pick(r: Raw, keys: string[]): string {
  for (const k of keys) {
    const v = r[k]
    if (v != null && String(v).trim() !== '') return String(v).trim()
  }
  return ''
}

function parseFatorR(s: string): boolean {
  const x = s.toLowerCase().trim()
  if (!x) return true
  return ['sim', 's', '1', 'true', 'verdadeiro', 'yes'].includes(x)
}

function parseSituacao(s: string): SituacaoEmpresa {
  const x = s.toLowerCase().trim()
  if (['inativa', 'inativo', '0', 'não', 'nao', 'n'].includes(x)) return 'inativa'
  return 'ativa'
}

export async function parseEmpresasImportWorkbook(buffer: ArrayBuffer): Promise<{
  added: EmpresaRow[]
  errors: string[]
}> {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(buffer, { type: 'array' })
  const name = wb.SheetNames[0]
  if (!name) return { added: [], errors: ['Planilha sem abas.'] }
  const ws = wb.Sheets[name]
  if (!ws) return { added: [], errors: ['Aba inválida.'] }

  const rows = XLSX.utils.sheet_to_json<Raw>(ws, { defval: '' })
  const added: EmpresaRow[] = []
  const errors: string[] = []

  rows.forEach((r, i) => {
    const line = i + 2
    const cnpjRaw = pick(r, ['CNPJ', 'cnpj', 'Cnpj', 'CNPJ '])
    const razao = pick(r, ['Razão social', 'Razao social', 'razao_social', 'RAZAO SOCIAL', 'Razão Social'])
    const fatorStr = pick(r, ['Fator R', 'FATOR R', 'fator_r', 'Fator r'])
    const sitStr = pick(r, ['Situação', 'Situacao', 'situacao', 'SITUAÇÃO'])

    if (!cnpjRaw && !razao) return

    if (!razao || razao.length < 3) {
      errors.push(`Linha ${line}: razão social obrigatória (mín. 3 caracteres).`)
      return
    }

    const digits = cnpjDigits(cnpjRaw)
    if (digits.length !== 14) {
      errors.push(`Linha ${line}: CNPJ deve ter 14 dígitos (recebido: "${cnpjRaw}").`)
      return
    }
    if (!isValidCnpj(digits)) {
      errors.push(`Linha ${line}: CNPJ inválido ("${cnpjRaw}").`)
      return
    }

    added.push({
      id: crypto.randomUUID(),
      razaoSocial: razao,
      cnpjDigits: digits,
      anexo: 'III',
      fatorR: parseFatorR(fatorStr),
      situacao: parseSituacao(sitStr),
    })
  })

  return { added, errors }
}
