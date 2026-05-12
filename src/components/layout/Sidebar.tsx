import type { LucideIcon } from 'lucide-react'
import {
  Building2,
  ChevronLeft,
  Home,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'

/** v2: corrige flex (shrink-0 impedia w-0) — chave nova zera estado antigo preso */
const SUBNAV_STORAGE_KEY = 'erp-apuracao-sidebar-subnav-v2'

function readSubNavExpanded(): boolean {
  try {
    return localStorage.getItem(SUBNAV_STORAGE_KEY) !== '0'
  } catch {
    return true
  }
}

type SubItem = { to: string; label: string }

type Section = {
  id: string
  label: string
  icon: LucideIcon
  items: SubItem[]
}

const sections: Section[] = [
  {
    id: 'home',
    label: 'Início',
    icon: Home,
    items: [{ to: '/', label: 'Painel' }],
  },
  {
    id: 'cadastros',
    label: 'Cadastros',
    icon: Building2,
    items: [
      { to: '/empresas', label: 'Empresas' },
      { to: '/contadores', label: 'Contadores' },
    ],
  },
  {
    id: 'fiscal',
    label: 'Fiscal',
    icon: Layers,
    items: [
      { to: '/nfse', label: 'Notas fiscais de serviço' },
      { to: '/apuracao-pgdas', label: 'Apuração PGDAS' },
      { to: '/pgdas', label: 'Importar PGDAS' },
      { to: '/fator-r', label: 'Fator R' },
      { to: '/transmitir-simples-nacional', label: 'Transmitir Simples Nacional' },
    ],
  },
  {
    id: 'integracoes',
    label: 'Integrações',
    icon: Send,
    items: [
      { to: '/serpro-das', label: 'Serpro · DAS' },
      { to: '/busca-nfse-nacional', label: 'Busca NFSe nacional' },
    ],
  },
]

function sectionIdForPath(pathname: string): string {
  if (pathname === '/') return 'home'
  if (pathname.startsWith('/empresas') || pathname.startsWith('/contadores')) return 'cadastros'
  if (
    pathname.startsWith('/nfse') ||
    pathname.startsWith('/apuracao-pgdas') ||
    pathname.startsWith('/pgdas') ||
    pathname.startsWith('/fator-r') ||
    pathname.startsWith('/transmitir-simples-nacional')
  )
    return 'fiscal'
  if (pathname.startsWith('/serpro-das') || pathname.startsWith('/busca-nfse-nacional')) return 'integracoes'
  return 'home'
}

type Props = {
  open: boolean
  onClose: () => void
}

export function Sidebar({ open, onClose }: Props) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const activeSectionId = sectionIdForPath(pathname)
  const [subNavExpanded, setSubNavExpanded] = useState(() => readSubNavExpanded())

  const current = useMemo(
    () => sections.find((s) => s.id === activeSectionId) ?? sections[0],
    [activeSectionId],
  )

  const toggleSubNav = () => {
    setSubNavExpanded((prev) => {
      const next = !prev
      try {
        localStorage.setItem(SUBNAV_STORAGE_KEY, next ? '1' : '0')
      } catch {
        /* ignore */
      }
      return next
    })
  }

  return (
    <>
      <div
        role="presentation"
        className={`print:hidden fixed inset-0 z-40 bg-slate-900/40 transition-opacity lg:hidden ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden
      />

      <div
        className={`print:hidden fixed inset-y-0 left-0 z-50 flex min-h-dvh min-w-0 shadow-2xl transition-transform duration-300 ease-out lg:static lg:min-h-0 lg:translate-x-0 lg:self-stretch lg:shadow-none ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div
          className="group/rail flex min-h-0 w-[208px] shrink-0 flex-col overflow-x-hidden bg-ca-rail transition-[width] duration-200 ease-out lg:w-[52px] lg:hover:w-[208px] lg:min-h-dvh"
          aria-label="Menu principal"
        >
          <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-2 max-lg:justify-start lg:justify-center lg:group-hover/rail:justify-start lg:px-2">
            <span className="text-xs font-bold leading-none tracking-tight text-white">EA</span>
            <span className="ml-2 truncate text-xs font-semibold uppercase tracking-wide text-slate-400 transition-opacity duration-200 max-lg:opacity-100 lg:max-w-0 lg:overflow-hidden lg:opacity-0 lg:group-hover/rail:max-w-[140px] lg:group-hover/rail:opacity-100">
              Apuração
            </span>
          </div>
          <nav className="flex flex-1 flex-col gap-0.5 p-1.5" aria-label="Módulos">
            {sections.map((sec) => {
              const Icon = sec.icon
              const isActive = sec.id === activeSectionId
              const first = sec.items[0]
              return (
                <button
                  key={sec.id}
                  type="button"
                  aria-label={sec.label}
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => {
                    if (first) navigate(first.to)
                    onClose()
                  }}
                  className={`flex h-11 w-full items-center gap-2.5 rounded-lg px-2 transition-colors max-lg:justify-start lg:justify-center lg:group-hover/rail:justify-start ${
                    isActive
                      ? 'bg-white/15 text-white'
                      : 'text-slate-400 hover:bg-ca-rail-hover hover:text-white'
                  }`}
                >
                  <Icon className="h-[22px] w-[22px] shrink-0" strokeWidth={1.75} aria-hidden />
                  <span
                    aria-hidden
                    className="truncate text-left text-sm font-medium text-slate-200 transition-[max-width,opacity,margin] duration-200 max-lg:max-w-[160px] max-lg:opacity-100 lg:ml-0 lg:max-w-0 lg:opacity-0 lg:overflow-hidden lg:group-hover/rail:max-w-[160px] lg:group-hover/rail:opacity-100"
                  >
                    {sec.label}
                  </span>
                </button>
              )
            })}
          </nav>
          <div className="border-t border-white/10 p-1.5">
            <button
              type="button"
              aria-expanded={subNavExpanded}
              aria-controls="sidebar-subnav"
              aria-label={subNavExpanded ? 'Recolher painel de menus' : 'Exibir painel de menus'}
              onClick={toggleSubNav}
              className={`flex h-11 w-full items-center gap-2.5 rounded-lg px-2 transition-colors max-lg:justify-start lg:justify-center lg:group-hover/rail:justify-start ${
                subNavExpanded
                  ? 'bg-white/10 text-white'
                  : 'text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              {subNavExpanded ? (
                <PanelLeftClose className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden />
              ) : (
                <PanelLeftOpen className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden />
              )}
              <span
                aria-hidden
                className="truncate text-left text-sm font-medium text-slate-300 transition-[max-width,opacity] duration-200 max-lg:max-w-[140px] max-lg:opacity-100 lg:max-w-0 lg:opacity-0 lg:overflow-hidden lg:group-hover/rail:max-w-[140px] lg:group-hover/rail:opacity-100"
              >
                {subNavExpanded ? 'Recolher painel' : 'Painel menus'}
              </span>
            </button>
          </div>
        </div>

        <aside
          id="sidebar-subnav"
          aria-hidden={!subNavExpanded}
          className={`flex min-h-0 min-w-0 flex-col overflow-hidden border-ca-border bg-ca-subnav transition-[width,opacity,border-color] duration-300 ease-out lg:min-h-dvh ${
            subNavExpanded
              ? 'w-[232px] min-w-[232px] shrink-0 border-r border-ca-border opacity-100'
              : 'w-0 max-w-0 shrink border-0 opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex h-full min-h-0 w-[232px] min-w-[232px] flex-col">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-ca-border/80 px-3">
              <span className="truncate text-sm font-semibold uppercase tracking-wide text-slate-600">
                {current.label}
              </span>
              <button
                type="button"
                className="rounded-md p-1.5 text-slate-500 hover:bg-black/5 lg:hidden"
                onClick={onClose}
                aria-label="Fechar menu"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            </div>
            <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2" aria-label="Submenu">
              {current.items.map(({ to, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={onClose}
                  className={({ isActive }) =>
                    [
                      'block rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-ca-subnav-active text-ca-primary shadow-sm ring-1 ring-ca-primary/20'
                        : 'text-slate-700 hover:bg-white/60',
                    ].join(' ')
                  }
                >
                  {label}
                </NavLink>
              ))}
            </nav>
            <div className="shrink-0 border-t border-ca-border/80 p-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Configurações
              </p>
              <p className="mt-1 text-sm leading-snug text-slate-500">Certificados e APIs em desenvolvimento.</p>
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}
