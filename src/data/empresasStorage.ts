import type { EmpresaRow } from './empresasSeed'
import { empresasSeed } from './empresasSeed'

export const EMPRESAS_STORAGE_KEY = 'erp-apuracao-empresas-v1'
export const EMPRESAS_CHANGED_EVENT = 'erp-apuracao-empresas-changed'

function cloneSeed(): EmpresaRow[] {
  return empresasSeed.map((e) => ({ ...e }))
}

function normalize(e: EmpresaRow): EmpresaRow {
  return {
    ...e,
    anexo: 'III',
    portalNfseSenha: e.portalNfseSenha?.trim() || undefined,
    portalNfseLoginCpfDigits: e.portalNfseLoginCpfDigits?.replace(/\D/g, '').slice(0, 11) || undefined,
  }
}

export function loadEmpresas(): EmpresaRow[] {
  try {
    const raw = localStorage.getItem(EMPRESAS_STORAGE_KEY)
    if (!raw) return cloneSeed()
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return cloneSeed()
    return parsed.map((x) => normalize(x as EmpresaRow))
  } catch {
    return cloneSeed()
  }
}

export function saveEmpresas(list: EmpresaRow[]): void {
  localStorage.setItem(EMPRESAS_STORAGE_KEY, JSON.stringify(list.map(normalize)))
  window.dispatchEvent(new CustomEvent(EMPRESAS_CHANGED_EVENT))
}

export function appendEmpresa(empresa: EmpresaRow): void {
  saveEmpresas([...loadEmpresas(), normalize(empresa)])
}

export function updateEmpresa(id: string, patch: Partial<EmpresaRow>): boolean {
  const list = loadEmpresas()
  const i = list.findIndex((e) => e.id === id)
  if (i === -1) return false
  list[i] = normalize({ ...list[i], ...patch })
  saveEmpresas(list)
  return true
}

export function getEmpresaById(id: string): EmpresaRow | undefined {
  return loadEmpresas().find((e) => e.id === id)
}
