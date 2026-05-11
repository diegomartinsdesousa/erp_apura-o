import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import type { EmpresaRow } from '../data/empresasSeed'
import { getEmpresaById, updateEmpresa } from '../data/empresasStorage'
import { formatCnpjInput } from '../lib/cnpj'
import { cpfDigits, formatCpfInput, isValidCpf } from '../lib/cpfCnpj'

export function EmpresaEditarPage() {
  const { id } = useParams<{ id: string }>()
  /** `undefined` = ainda carregando; `null` = não encontrada */
  const [empresa, setEmpresa] = useState<EmpresaRow | null | undefined>(undefined)
  const [portalSenha, setPortalSenha] = useState('')
  const [portalCpf, setPortalCpf] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!id) return
    const e = getEmpresaById(id)
    setEmpresa(e ?? null)
    if (e) {
      setPortalSenha(e.portalNfseSenha ?? '')
      setPortalCpf(e.portalNfseLoginCpfDigits ? formatCpfInput(e.portalNfseLoginCpfDigits) : '')
    }
  }, [id])

  if (!id) {
    return <Navigate to="/empresas" replace />
  }
  if (empresa === undefined) {
    return (
      <div className="mx-auto max-w-3xl py-12 text-center text-base text-ink-muted">
        Carregando…
      </div>
    )
  }
  if (empresa === null) {
    return <Navigate to="/empresas" replace />
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaved(false)
    const cpfDig = cpfDigits(portalCpf)
    if (cpfDig.length > 0 && cpfDig.length < 11) {
      setError('CPF do portal incompleto ou deixe em branco para usar o CNPJ da empresa.')
      return
    }
    if (cpfDig.length === 11 && !isValidCpf(portalCpf)) {
      setError('CPF do portal inválido.')
      return
    }
    updateEmpresa(id, {
      portalNfseSenha: portalSenha.trim() || undefined,
      portalNfseLoginCpfDigits: cpfDig.length === 11 ? cpfDig : undefined,
    })
    setSaved(true)
    setEmpresa(getEmpresaById(id) ?? empresa)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link
        to="/empresas"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ca-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Voltar para empresas
      </Link>

      <div className="rounded-md border border-ca-border bg-white p-5 shadow-sm sm:p-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-ca-primary">Edição</p>
        <h1 className="mt-1 text-2xl font-semibold text-ink">Editar empresa</h1>
        <dl className="mt-4 grid gap-3 text-base sm:grid-cols-2">
          <div>
            <dt className="text-ink-muted">Razão social</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{empresa.razaoSocial}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">CNPJ</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-slate-900">{formatCnpjInput(empresa.cnpjDigits)}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Simples</dt>
            <dd className="mt-0.5 text-slate-900">
              Anexo {empresa.anexo}
              {empresa.fatorR ? ' — Fator R' : ' — sem Fator R'}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Situação</dt>
            <dd className="mt-0.5 text-slate-900">{empresa.situacao === 'ativa' ? 'Ativa' : 'Inativa'}</dd>
          </div>
        </dl>

        <form onSubmit={onSubmit} className="mt-6 border-t border-ca-border pt-6">
          <h2 className="text-lg font-semibold text-ink">Portal nacional NFS-e</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Credenciais usadas em <strong>Fiscal → NFS-e → Buscar NFS-e</strong>. Login padrão: CNPJ da empresa.
          </p>
          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="edit-portal-cpf" className="block text-sm font-semibold text-slate-800">
                CPF do login no portal (opcional)
              </label>
              <input
                id="edit-portal-cpf"
                type="text"
                inputMode="numeric"
                value={portalCpf}
                onChange={(e) => {
                  setPortalCpf(formatCpfInput(e.target.value))
                  setSaved(false)
                }}
                placeholder="Vazio = usar CNPJ da empresa"
                className="mt-1.5 w-full max-w-xs rounded-md border border-ca-border bg-white px-3 py-2.5 text-base tabular-nums outline-none focus:ring-2 focus:ring-ca-primary/25"
              />
            </div>
            <div>
              <label htmlFor="edit-portal-senha" className="block text-sm font-semibold text-slate-800">
                Senha do portal NFS-e
              </label>
              <input
                id="edit-portal-senha"
                type="password"
                autoComplete="new-password"
                value={portalSenha}
                onChange={(e) => {
                  setPortalSenha(e.target.value)
                  setSaved(false)
                }}
                className="mt-1.5 w-full max-w-md rounded-md border border-ca-border bg-white px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-ca-primary/25"
              />
            </div>
          </div>
          {error ? (
            <p className="mt-3 text-sm font-medium text-red-600" role="alert">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            className="mt-4 inline-flex h-11 items-center rounded-md bg-ca-primary px-5 text-base font-semibold text-white shadow-sm hover:bg-ca-primary-hover"
          >
            Salvar credenciais do portal
          </button>
          {saved ? (
            <p className="mt-3 text-sm font-medium text-emerald-800" role="status">
              Alterações salvas.
            </p>
          ) : null}
        </form>

        <p className="mt-4 rounded-md bg-slate-50 px-3 py-2 text-sm text-ink-muted">
          Demais campos da empresa seguirão no mesmo formulário da tela <strong>Nova empresa</strong> quando a API
          estiver disponível.
        </p>
      </div>
    </div>
  )
}
