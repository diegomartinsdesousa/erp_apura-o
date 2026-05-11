import { ArrowLeft, FileKey2, Info } from 'lucide-react'
import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { formatCnpjInput } from '../lib/cnpj'
import type { TipoDocumentoContador } from '../lib/cpfCnpj'
import {
  documentoDigits,
  formatDocumentoContador,
  formatCpfInput,
  isValidDocumentoContador,
} from '../lib/cpfCnpj'

function exibirDocumento(digits: string, tipo: TipoDocumentoContador): string {
  return tipo === 'cpf' ? formatCpfInput(digits) : formatCnpjInput(digits)
}

export function ContadorNovaPage() {
  const [nome, setNome] = useState('')
  const [tipoDoc, setTipoDoc] = useState<TipoDocumentoContador>('cpf')
  const [documento, setDocumento] = useState('')
  const [certFile, setCertFile] = useState<File | null>(null)
  const [certSenha, setCertSenha] = useState('')
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({})
  const [saved, setSaved] = useState(false)

  const onTipoChange = (t: TipoDocumentoContador) => {
    setTipoDoc(t)
    setDocumento('')
    setErrors((e) => ({ ...e, documento: undefined }))
    setSaved(false)
  }

  const onDocumentoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const v = formatDocumentoContador(e.target.value, tipoDoc)
    setDocumento(v)
    setErrors((er) => ({ ...er, documento: undefined }))
    setSaved(false)
  }

  const onCertChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null
    setCertFile(f)
    setErrors((er) => ({ ...er, certificado: undefined, certSenha: undefined }))
    setSaved(false)
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    const n = nome.trim()
    if (n.length < 3) next.nome = 'Informe o nome (mínimo 3 caracteres).'

    const digits = documentoDigits(documento, tipoDoc)
    const expected = tipoDoc === 'cpf' ? 11 : 14
    if (digits.length !== expected) {
      next.documento =
        tipoDoc === 'cpf' ? 'CPF deve ter 11 dígitos.' : 'CNPJ deve ter 14 dígitos.'
    } else if (!isValidDocumentoContador(documento, tipoDoc)) {
      next.documento = tipoDoc === 'cpf' ? 'CPF inválido.' : 'CNPJ inválido.'
    }

    if (certFile && !certSenha.trim()) {
      next.certSenha = 'Informe a senha do certificado quando enviar o arquivo A1.'
    }
    if (certSenha.trim() && !certFile) {
      next.certificado = 'Selecione o arquivo .pfx ou .p12 do certificado A1.'
    }

    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSaved(true)
  }

  const limpar = () => {
    setNome('')
    setDocumento('')
    setCertFile(null)
    setCertSenha('')
    setErrors({})
    setSaved(false)
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 leading-relaxed">
      <Link
        to="/contadores"
        className="inline-flex items-center gap-2 text-base font-medium text-ca-primary hover:underline"
      >
        <ArrowLeft className="h-5 w-5" aria-hidden />
        Voltar para contadores
      </Link>

      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-ca-primary">Cadastro</p>
        <h1 className="mt-1 text-2xl font-semibold text-ink">Novo contador</h1>
        <p className="mt-2 text-base text-ink-muted">
          Dados do profissional ou PJ do escritório e certificado digital <strong>A1</strong> (.pfx / .p12) para
          integrações com Receita Federal e Serpro.
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        className="rounded-md border border-ca-border bg-white p-6 shadow-sm sm:p-8"
        noValidate
      >
        <div className="space-y-6">
          <div>
            <label htmlFor="cont-nome" className="block text-base font-semibold text-slate-800">
              Nome completo ou razão social
            </label>
            <input
              id="cont-nome"
              type="text"
              autoComplete="name"
              value={nome}
              onChange={(e) => {
                setNome(e.target.value)
                setErrors((er) => ({ ...er, nome: undefined }))
                setSaved(false)
              }}
              placeholder="Nome do contador ou do escritório"
              className={`mt-2 w-full rounded-md border bg-white px-4 py-3 text-base text-slate-900 outline-none focus:ring-2 focus:ring-ca-primary/25 ${
                errors.nome ? 'border-red-400' : 'border-ca-border focus:border-ca-primary/50'
              }`}
              aria-invalid={!!errors.nome}
            />
            {errors.nome ? (
              <p className="mt-1.5 text-sm font-medium text-red-600" role="alert">
                {errors.nome}
              </p>
            ) : null}
          </div>

          <fieldset className="space-y-3 border-0 p-0">
            <legend className="text-base font-semibold text-slate-800">Documento</legend>
            <div className="flex flex-wrap gap-5">
              <label className="inline-flex cursor-pointer items-center gap-2.5 text-base">
                <input
                  type="radio"
                  name="tipo-doc"
                  checked={tipoDoc === 'cpf'}
                  onChange={() => onTipoChange('cpf')}
                  className="text-ca-primary"
                />
                CPF
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2.5 text-base">
                <input
                  type="radio"
                  name="tipo-doc"
                  checked={tipoDoc === 'cnpj'}
                  onChange={() => onTipoChange('cnpj')}
                  className="text-ca-primary"
                />
                CNPJ
              </label>
            </div>
            <input
              id="cont-doc"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder={tipoDoc === 'cpf' ? '000.000.000-00' : '00.000.000/0000-00'}
              value={documento}
              onChange={onDocumentoChange}
              className={`mt-2 w-full max-w-md rounded-md border bg-white px-4 py-3 text-base tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-ca-primary/25 ${
                errors.documento ? 'border-red-400' : 'border-ca-border focus:border-ca-primary/50'
              }`}
              aria-invalid={!!errors.documento}
            />
            {errors.documento ? (
              <p className="mt-1.5 text-sm font-medium text-red-600" role="alert">
                {errors.documento}
              </p>
            ) : null}
          </fieldset>

          <div className="rounded-md border border-sky-200/80 bg-sky-50/60 p-5">
            <div className="flex gap-3">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" aria-hidden />
              <p className="text-base leading-relaxed text-slate-700">
                O certificado <strong>A1</strong> fica no computador/servidor (.pfx ou .p12). Nesta versão o arquivo é
                apenas validado no navegador; o armazenamento seguro (cofre/HSM) será feito na API.
              </p>
            </div>
          </div>

          <div>
            <span className="block text-base font-semibold text-slate-800">Certificado digital A1</span>
            <p className="mt-1 text-sm text-ink-muted">Arquivo .pfx ou .p12 exportado da ICP-Brasil.</p>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="inline-flex cursor-pointer items-center justify-center rounded-md border border-ca-border bg-white px-5 py-3 text-base font-medium text-slate-700 shadow-sm hover:bg-slate-50">
                <FileKey2 className="mr-2 h-5 w-5 text-ca-primary" aria-hidden />
                {certFile ? 'Trocar arquivo' : 'Importar certificado'}
                <input
                  type="file"
                  accept=".pfx,.p12,application/x-pkcs12"
                  className="sr-only"
                  onChange={onCertChange}
                />
              </label>
              {certFile ? (
                <span className="truncate text-base text-slate-600" title={certFile.name}>
                  {certFile.name}
                </span>
              ) : (
                <span className="text-base text-slate-400">Nenhum arquivo selecionado</span>
              )}
            </div>
            {errors.certificado ? (
              <p className="mt-1.5 text-sm font-medium text-red-600" role="alert">
                {errors.certificado}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="cont-cert-pass" className="block text-base font-semibold text-slate-800">
              Senha do certificado
            </label>
            <input
              id="cont-cert-pass"
              type="password"
              autoComplete="new-password"
              value={certSenha}
              onChange={(e) => {
                setCertSenha(e.target.value)
                setErrors((er) => ({ ...er, certSenha: undefined }))
                setSaved(false)
              }}
              placeholder="Senha definida na exportação do A1"
              className={`mt-2 w-full max-w-md rounded-md border bg-white px-4 py-3 text-base text-slate-900 outline-none focus:ring-2 focus:ring-ca-primary/25 ${
                errors.certSenha ? 'border-red-400' : 'border-ca-border focus:border-ca-primary/50'
              }`}
              aria-invalid={!!errors.certSenha}
            />
            {errors.certSenha ? (
              <p className="mt-1.5 text-sm font-medium text-red-600" role="alert">
                {errors.certSenha}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-8 flex flex-wrap gap-3 border-t border-ca-border pt-6">
          <button
            type="submit"
            className="inline-flex h-12 items-center rounded-md bg-ca-primary px-5 text-base font-semibold text-white shadow-sm hover:bg-ca-primary-hover"
          >
            Salvar contador
          </button>
          <button
            type="button"
            onClick={limpar}
            className="inline-flex h-12 items-center rounded-md border border-ca-border bg-white px-5 text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            Limpar
          </button>
        </div>

        {saved ? (
          <p
            className="mt-5 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-base font-medium text-emerald-900"
            role="status"
          >
            Dados validados. Documento: {exibirDocumento(documentoDigits(documento, tipoDoc), tipoDoc)}
            {certFile ? ` · Certificado: ${certFile.name}` : ''}. Persistência na API em etapa seguinte.
          </p>
        ) : null}
      </form>
    </div>
  )
}
