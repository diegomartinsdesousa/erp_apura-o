import { encrypt } from 'aes-bridge'
import type { InfosimplesNfseDetalhesResponse } from '../types/infosimplesNfseDetalhes'
import type {
  InfosimplesNfseEmitidasResponse,
  NfseEmitidaRow,
} from '../types/infosimplesNfseEmitidas'

/** Formato exigido pela InfoSimples após `encrypt` (base64 URL-safe sem padding). */
export function toInfosimplesEncryptedParam(ciphertext: string): string {
  return ciphertext.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function encryptPkcs12ForInfosimples(
  certBase64: string,
  cryptoKey: string,
): Promise<string> {
  const enc = await encrypt(certBase64, cryptoKey)
  return toInfosimplesEncryptedParam(enc)
}

export async function encryptSecretForInfosimples(
  plain: string,
  cryptoKey: string,
): Promise<string> {
  const enc = await encrypt(plain, cryptoKey)
  return toInfosimplesEncryptedParam(enc)
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => {
      const res = r.result
      if (typeof res !== 'string') {
        reject(new Error('Falha ao ler o arquivo.'))
        return
      }
      const i = res.indexOf(',')
      resolve(i >= 0 ? res.slice(i + 1) : res)
    }
    r.onerror = () => reject(r.error ?? new Error('Erro ao ler o arquivo.'))
    r.readAsDataURL(file)
  })
}

function infosimplesBase(): string {
  return (import.meta.env.VITE_INFOSIMPLES_API_BASE as string | undefined)?.replace(/\/$/, '') ?? ''
}

/** Caminho relativo após `/api/v2/`, ex.: `consultas/receita-federal/nfse-emitidas` */
export function infosimplesConsultasUrl(servicePath: string): string {
  const base = infosimplesBase()
  const path = `/api/infosimples/${servicePath.replace(/^\//, '')}`
  return `${base}${path}`
}

async function postInfosimplesJson<T>(url: string, body: Record<string, string>): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  let json: unknown
  try {
    json = JSON.parse(text) as T
  } catch {
    throw new Error(
      res.ok
        ? 'Resposta inválida da API (não é JSON).'
        : `HTTP ${res.status}: ${text.slice(0, 200)}`,
    )
  }
  if (!res.ok && typeof json === 'object' && json !== null && !('code' in (json as object))) {
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`)
  }
  return json as T
}

export type NfseConsultaBody = Record<string, string>

export async function postNfseDetalhes(body: NfseConsultaBody): Promise<InfosimplesNfseDetalhesResponse> {
  const url = infosimplesConsultasUrl('consultas/receita-federal/nfse-detalhes')
  return postInfosimplesJson(url, body)
}

/** Lista NFS-e emitidas no portal — não exige chave de acesso; exige `pagina` e login ou certificado. */
export async function postNfseEmitidas(body: NfseConsultaBody): Promise<InfosimplesNfseEmitidasResponse> {
  const url = infosimplesConsultasUrl('consultas/receita-federal/nfse-emitidas')
  return postInfosimplesJson(url, body)
}

export function parseEmitidasResponse(res: InfosimplesNfseEmitidasResponse): {
  notas: NfseEmitidaRow[]
  totalPaginas?: number | string
  totalRegistros?: number | string
} {
  const block = res.data?.[0]
  if (!block) return { notas: [] }
  return {
    notas: block.notas_emitidas ?? [],
    totalPaginas: block.total_paginas,
    totalRegistros: block.total_registros,
  }
}

const MAX_PAGES_EMITIDAS = 40

/** Uma chamada por página até esgotar `total_paginas` (limite de segurança). */
export async function fetchAllNfseEmitidasPages(
  baseBody: Record<string, string>,
): Promise<{ notas: NfseEmitidaRow[]; pagesFetched: number; lastResponse: InfosimplesNfseEmitidasResponse }> {
  const merged: NfseEmitidaRow[] = []
  let last: InfosimplesNfseEmitidasResponse | null = null
  let page = 1
  let pagesOk = 0

  while (page <= MAX_PAGES_EMITIDAS) {
    const res = await postNfseEmitidas({ ...baseBody, pagina: String(page) })
    last = res
    if (res.code !== 200) {
      if (page === 1) {
        const msg = [res.code_message, ...(res.errors ?? [])].filter(Boolean).join(' — ') || `Código ${res.code}`
        throw new Error(msg)
      }
      break
    }
    const { notas, totalPaginas } = parseEmitidasResponse(res)
    merged.push(...notas)
    pagesOk += 1
    const total = typeof totalPaginas === 'string' ? parseInt(totalPaginas, 10) : Number(totalPaginas ?? 1)
    const lastPage = Number.isFinite(total) && total > 0 ? total : page
    if (page >= lastPage) break
    if (notas.length === 0) break
    page += 1
  }

  return {
    notas: merged,
    pagesFetched: pagesOk,
    lastResponse: last ?? { code: 0, data: [] },
  }
}
