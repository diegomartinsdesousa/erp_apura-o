import { ArrowUpRight, Building2, FileCheck2, Radio, Send } from 'lucide-react'
import { Link } from 'react-router-dom'

const stats = [
  { label: 'Empresas ativas', value: '—', hint: 'Conecte o backend', icon: Building2 },
  {
    label: 'Competência',
    value: new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
    hint: 'Apuração mensal',
    icon: FileCheck2,
  },
  { label: 'NFS-e (sync)', value: '—', hint: 'Última sincronização', icon: Radio },
  { label: 'DAS (Serpro)', value: '—', hint: 'Transmitidos no mês', icon: Send },
] as const

const shortcuts = [
  { to: '/empresas', title: 'Nova empresa', desc: 'CNPJ, razão social e anexo do Simples.' },
  { to: '/pgdas', title: 'Importar PGDAS', desc: 'Atualize receita bruta e histórico declarado.' },
  { to: '/fator-r', title: 'Lançar folha', desc: 'Mês anterior para cálculo do Fator R.' },
  { to: '/serpro-das', title: 'Transmitir DAS', desc: 'Integração Serpro Integra Contador.' },
] as const

export function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <section className="rounded-md border border-ca-border bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <p className="text-sm font-semibold uppercase tracking-wide text-ca-primary">Simples Nacional</p>
            <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Apuração e transmissão do DAS em um só lugar
            </h2>
            <p className="text-pretty text-base leading-relaxed text-ink-muted">
              Layout inspirado em ERPs como Conta Azul: menu por ícones, submenu em azul claro e
              telas de listagem com filtros, resumo e tabelas. Pronto para conectar API e banco de dados.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/empresas"
              className="inline-flex h-11 items-center gap-1.5 rounded-md bg-ca-primary px-5 text-base font-semibold text-white shadow-sm hover:bg-ca-primary-hover"
            >
              Começar
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              to="/nfse"
              className="inline-flex h-11 items-center rounded-md border border-ca-border bg-white px-5 text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              Ver NFS-e
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, hint, icon: Icon }) => (
          <div key={label} className="rounded-md border border-ca-border bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                <p className="mt-1.5 text-2xl font-bold tabular-nums text-ink">{value}</p>
                <p className="mt-0.5 text-sm text-ink-muted">{hint}</p>
              </div>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-surface-muted text-ca-primary">
                <Icon className="h-[18px] w-[18px]" aria-hidden />
              </span>
            </div>
          </div>
        ))}
      </section>

      <section className="grid gap-3 lg:grid-cols-2">
        {shortcuts.map(({ to, title, desc }) => (
          <Link
            key={to}
            to={to}
            className="group flex items-start justify-between gap-4 rounded-md border border-ca-border bg-white p-4 shadow-sm transition hover:border-ca-primary/40 hover:shadow-md"
          >
            <div>
              <p className="text-lg font-semibold text-ink group-hover:text-ca-primary">{title}</p>
              <p className="mt-1 text-base text-ink-muted">{desc}</p>
            </div>
            <ArrowUpRight
              className="mt-0.5 h-5 w-5 shrink-0 text-slate-400 transition group-hover:text-ca-primary"
              aria-hidden
            />
          </Link>
        ))}
      </section>
    </div>
  )
}
