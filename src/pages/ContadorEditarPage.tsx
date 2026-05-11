import { ArrowLeft } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { contadoresSeed } from '../data/contadoresSeed'
import { formatCnpjInput } from '../lib/cnpj'
import { formatCpfInput } from '../lib/cpfCnpj'

function docFmt(tipo: 'cpf' | 'cnpj', digits: string): string {
  return tipo === 'cpf' ? formatCpfInput(digits) : formatCnpjInput(digits)
}

export function ContadorEditarPage() {
  const { id } = useParams<{ id: string }>()
  const contador = id ? contadoresSeed.find((c) => c.id === id) : undefined

  if (!id || !contador) {
    return <Navigate to="/contadores" replace />
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link
        to="/contadores"
        className="inline-flex items-center gap-2 text-base font-medium text-ca-primary hover:underline"
      >
        <ArrowLeft className="h-5 w-5" aria-hidden />
        Voltar para contadores
      </Link>

      <div className="rounded-md border border-ca-border bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-ca-primary">Edição</p>
        <h1 className="mt-1 text-2xl font-semibold text-ink">Editar contador</h1>
        <dl className="mt-6 grid gap-5 text-base sm:grid-cols-2">
          <div>
            <dt className="text-base text-ink-muted">Nome</dt>
            <dd className="mt-1 font-semibold text-slate-900">{contador.nome}</dd>
          </div>
          <div>
            <dt className="text-base text-ink-muted">CPF / CNPJ</dt>
            <dd className="mt-1 font-semibold tabular-nums text-slate-900">
              {docFmt(contador.tipoDoc, contador.documentoDigits)}
            </dd>
          </div>
          <div>
            <dt className="text-base text-ink-muted">Tipo</dt>
            <dd className="mt-1 text-slate-900">{contador.tipoDoc === 'cpf' ? 'CPF' : 'CNPJ'}</dd>
          </div>
          <div>
            <dt className="text-base text-ink-muted">Certificado A1</dt>
            <dd className="mt-1 text-slate-900">
              {contador.temCertificado ? 'Cadastrado' : 'Não informado'}
            </dd>
          </div>
        </dl>
        <p className="mt-6 rounded-md bg-slate-50 px-4 py-3 text-base leading-relaxed text-ink-muted">
          O mesmo formulário da tela <strong>Novo contador</strong> será reutilizado aqui com os dados carregados
          quando a API estiver disponível.
        </p>
      </div>
    </div>
  )
}
