import { Bell, ChevronDown, HelpCircle, Menu, Plus, Search } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

type Props = {
  title: string
  onMenu: () => void
}

function novoRegistroPath(pathname: string): string {
  if (pathname.startsWith('/contadores')) return '/contadores/nova'
  if (pathname.startsWith('/empresas')) return '/empresas/nova'
  return '/empresas/nova'
}

export function Header({ title, onMenu }: Props) {
  const { pathname } = useLocation()

  return (
    <header className="print:hidden sticky top-0 z-30 border-b border-ca-border bg-surface">
      <div className="flex h-16 items-center justify-between gap-3 px-3 sm:px-4 lg:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-ca-border bg-white text-slate-600 hover:bg-slate-50 lg:hidden"
            onClick={onMenu}
            aria-label="Abrir menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="hidden min-w-0 items-baseline gap-2 sm:flex">
            <span className="shrink-0 text-base font-semibold text-ca-primary">ERP Apuração</span>
            <span className="text-slate-300">|</span>
            <span className="truncate text-base font-medium text-slate-500">Pro</span>
          </div>

          <h1 className="min-w-0 truncate text-lg font-semibold text-ink sm:ml-2">{title}</h1>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            className="hidden h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 sm:inline-flex"
            aria-label="Buscar"
          >
            <Search className="h-[18px] w-[18px]" strokeWidth={2} />
          </button>

          <Link
            to={novoRegistroPath(pathname)}
            className="inline-flex h-11 items-center gap-1.5 rounded-md bg-ca-primary px-4 text-base font-semibold text-white shadow-sm hover:bg-ca-primary-hover"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden />
            <span className="hidden sm:inline">Novo registro</span>
          </Link>

          <button
            type="button"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
            aria-label="Notificações"
          >
            <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-ca-primary ring-2 ring-white" />
          </button>

          <button
            type="button"
            className="hidden h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 md:inline-flex"
            aria-label="Ajuda"
          >
            <HelpCircle className="h-[18px] w-[18px]" strokeWidth={2} />
          </button>

          <button
            type="button"
            className="ml-1 flex max-w-[140px] items-center gap-1 rounded-md border border-ca-border bg-slate-50 py-1 pl-2 pr-1.5 text-left hover:bg-slate-100 sm:max-w-[200px]"
          >
            <span className="truncate text-sm font-semibold uppercase text-slate-700">
              Escritório modelo
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
          </button>
        </div>
      </div>
    </header>
  )
}
