import { ArrowLeft, Building2, Info } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { appendEmpresa } from '../data/empresasStorage'
import { cnpjDigits, formatCnpjInput, isValidCnpj } from '../lib/cnpj'
import { cpfDigits, formatCpfInput, isValidCpf } from '../lib/cpfCnpj'

type FormState = {
  cnpj: string
  razaoSocial: string
  anexoIII: boolean
  fatorR: boolean
  portalNfseSenha: string
  portalNfseCpfLogin: string
}

const initialForm: FormState = {
  cnpj: '',
  razaoSocial: '',
  anexoIII: true,
  fatorR: true,
  portalNfseSenha: '',
  portalNfseCpfLogin: '',
}

export function EmpresaNovaPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState<FormState>(initialForm)
  const [errors, setErrors] = useState<{
    cnpj?: string
    razaoSocial?: string
    portalCpf?: string
  }>({})

  const set =
    (key: keyof FormState) =>
    (value: string | boolean) => {
      setForm((f) => ({ ...f, [key]: value }))
      setErrors((e) => ({ ...e, [key]: undefined }))
    }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errors = {}
    const digits = cnpjDigits(form.cnpj)
    if (digits.length !== 14) next.cnpj = 'Informe o CNPJ completo (14 dígitos).'
    else if (!isValidCnpj(form.cnpj)) next.cnpj = 'CNPJ inválido (dígitos verificadores).'

    const rs = form.razaoSocial.trim()
    if (rs.length < 3) next.razaoSocial = 'Informe a razão social (mínimo 3 caracteres).'

    const cpfDig = cpfDigits(form.portalNfseCpfLogin)
    if (cpfDig.length > 0 && cpfDig.length < 11) next.portalCpf = 'CPF do portal incompleto (11 dígitos) ou deixe em branco para usar o CNPJ.'
    if (cpfDig.length === 11 && !isValidCpf(form.portalNfseCpfLogin)) next.portalCpf = 'CPF do portal inválido.'

    setErrors(next)
    if (Object.keys(next).length > 0) return

    const id =
      typeof globalThis.crypto !== 'undefined' && 'randomUUID' in globalThis.crypto
        ? globalThis.crypto.randomUUID()
        : `emp-${Date.now()}`
    appendEmpresa({
      id,
      razaoSocial: rs,
      cnpjDigits: digits,
      anexo: 'III',
      fatorR: form.fatorR,
      situacao: 'ativa',
      portalNfseSenha: form.portalNfseSenha.trim() || undefined,
      portalNfseLoginCpfDigits: cpfDig.length === 11 ? cpfDig : undefined,
    })
    navigate('/empresas')
  }

  const onClear = () => {
    setForm(initialForm)
    setErrors({})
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

      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-ca-primary">Cadastro</p>
        <h1 className="mt-0.5 flex items-center gap-2 text-2xl font-semibold text-ink">
          <Building2 className="h-6 w-6 text-ca-primary" aria-hidden />
          Nova empresa
        </h1>
        <p className="mt-1 text-base text-ink-muted">
          Prestadores de serviço no Simples Nacional: <strong>Anexo III</strong> e apuração com <strong>Fator R</strong>.
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        className="rounded-md border border-ca-border bg-white p-5 shadow-sm sm:p-6"
        noValidate
      >
        <div className="space-y-5">
          <div>
            <label htmlFor="emp-cnpj" className="block text-sm font-semibold text-slate-800">
              CNPJ
            </label>
            <input
              id="emp-cnpj"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="00.000.000/0000-00"
              value={form.cnpj}
              onChange={(e) => set('cnpj')(formatCnpjInput(e.target.value))}
              className={`mt-1.5 w-full max-w-sm rounded-md border bg-white px-3 py-2.5 text-base tabular-nums text-slate-900 outline-none ring-ca-primary/0 transition focus:ring-2 focus:ring-ca-primary/25 ${
                errors.cnpj ? 'border-red-400 focus:border-red-500' : 'border-ca-border focus:border-ca-primary/50'
              }`}
              aria-invalid={!!errors.cnpj}
              aria-describedby={errors.cnpj ? 'emp-cnpj-err' : undefined}
            />
            {errors.cnpj ? (
              <p id="emp-cnpj-err" className="mt-1 text-xs font-medium text-red-600" role="alert">
                {errors.cnpj}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="emp-razao" className="block text-sm font-semibold text-slate-800">
              Razão social
            </label>
            <input
              id="emp-razao"
              type="text"
              autoComplete="organization"
              placeholder="Nome empresarial conforme Receita Federal"
              value={form.razaoSocial}
              onChange={(e) => set('razaoSocial')(e.target.value)}
              className={`mt-1.5 w-full rounded-md border bg-white px-3 py-2.5 text-base text-slate-900 outline-none ring-ca-primary/0 transition focus:ring-2 focus:ring-ca-primary/25 ${
                errors.razaoSocial ? 'border-red-400 focus:border-red-500' : 'border-ca-border focus:border-ca-primary/50'
              }`}
              aria-invalid={!!errors.razaoSocial}
              aria-describedby={errors.razaoSocial ? 'emp-razao-err' : undefined}
            />
            {errors.razaoSocial ? (
              <p id="emp-razao-err" className="mt-1 text-xs font-medium text-red-600" role="alert">
                {errors.razaoSocial}
              </p>
            ) : null}
          </div>

          <div className="rounded-md border border-sky-200/80 bg-sky-50/60 p-4">
            <div className="flex gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden />
              <div className="min-w-0 text-base text-slate-700">
                <p className="font-semibold text-slate-800">Apuração no Simples (escopo atual)</p>
                <p className="mt-1 leading-relaxed">
                  Nesta fase o sistema considera apenas <strong>empresas de serviço</strong>, com tributação pelo{' '}
                  <strong>Anexo III</strong> da Lei Complementar nº 123/2006. Outros anexos poderão ser incluídos
                  depois.
                </p>
              </div>
            </div>
          </div>

          <fieldset className="space-y-3 border-0 p-0">
            <legend className="text-sm font-semibold text-slate-800">Anexos e regras</legend>

            <label className="flex cursor-not-allowed items-start gap-3 rounded-md border border-ca-border bg-slate-50 p-3 opacity-90">
              <input
                type="checkbox"
                checked={form.anexoIII}
                disabled
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-ca-primary"
              />
              <span>
                <span className="font-medium text-slate-900">Anexo III</span>
                <span className="mt-0.5 block text-xs text-ink-muted">
                  Prestadores de serviços — fixo neste momento.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-md border border-ca-border bg-white p-3 hover:bg-slate-50/80">
              <input
                type="checkbox"
                checked={form.fatorR}
                onChange={(e) => set('fatorR')(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-ca-primary focus:ring-ca-primary/30"
              />
              <span>
                <span className="font-medium text-slate-900">Fator R</span>
                <span className="mt-0.5 block text-xs text-ink-muted">
                  Marque se a empresa apura o sublimite de contribuição previdenciária (folha de salários × receita
                  bruta de serviços) para permanecer no Anexo III.
                </span>
              </span>
            </label>
          </fieldset>

          <div className="rounded-md border border-ca-border bg-white p-4">
            <p className="text-sm font-semibold text-slate-800">Portal nacional NFS-e (Gestão)</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Usado na tela <strong>Fiscal → NFS-e</strong> para buscar notas emitidas com um único botão. O login padrão
              no portal é o <strong>CNPJ</strong> cadastrado acima; preencha o CPF abaixo apenas se o perfil do portal
              for por CPF (ex.: MEI).
            </p>
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="emp-portal-cpf" className="block text-sm font-semibold text-slate-800">
                  CPF do login no portal (opcional)
                </label>
                <input
                  id="emp-portal-cpf"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="Deixe em branco para usar o CNPJ da empresa"
                  value={form.portalNfseCpfLogin}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, portalNfseCpfLogin: formatCpfInput(e.target.value) }))
                    setErrors((er) => ({ ...er, portalCpf: undefined }))
                  }}
                  className={`mt-1.5 w-full max-w-xs rounded-md border bg-white px-3 py-2.5 text-base tabular-nums outline-none ring-ca-primary/0 transition focus:ring-2 focus:ring-ca-primary/25 ${
                    errors.portalCpf ? 'border-red-400' : 'border-ca-border focus:border-ca-primary/50'
                  }`}
                  aria-invalid={!!errors.portalCpf}
                />
                {errors.portalCpf ? (
                  <p className="mt-1 text-xs font-medium text-red-600" role="alert">
                    {errors.portalCpf}
                  </p>
                ) : null}
              </div>
              <div>
                <label htmlFor="emp-portal-senha" className="block text-sm font-semibold text-slate-800">
                  Senha do portal NFS-e
                </label>
                <input
                  id="emp-portal-senha"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Opcional no cadastro; necessária para buscar notas na tela NFS-e"
                  value={form.portalNfseSenha}
                  onChange={(e) => setForm((f) => ({ ...f, portalNfseSenha: e.target.value }))}
                  className="mt-1.5 w-full max-w-md rounded-md border border-ca-border bg-white px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-ca-primary/25"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-ca-border pt-5">
          <button
            type="submit"
            className="inline-flex h-11 items-center rounded-md bg-ca-primary px-5 text-base font-semibold text-white shadow-sm hover:bg-ca-primary-hover"
          >
            Salvar empresa
          </button>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex h-11 items-center rounded-md border border-ca-border bg-white px-5 text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            Limpar
          </button>
        </div>

      </form>
    </div>
  )
}
