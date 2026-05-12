import { useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Header } from './Header'
import { Sidebar } from './Sidebar'

const titles: Record<string, string> = {
  '/': 'Painel',
  '/empresas': 'Empresas',
  '/empresas/nova': 'Nova empresa',
  '/contadores': 'Contadores',
  '/contadores/nova': 'Novo contador',
  '/nfse': 'Notas fiscais de serviço',
  '/apuracao-pgdas': 'Apuração PGDAS',
  '/serpro-das': 'Serpro · DAS',
  '/busca-nfse-nacional': 'Busca NFSe nacional',
  '/pgdas': 'Importar PGDAS',
  '/fator-r': 'Fator R',
  '/transmitir-simples-nacional': 'Transmitir Simples Nacional',
}

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()

  const title = useMemo(() => {
    const p = location.pathname
    if (/^\/empresas\/[^/]+\/editar$/.test(p)) return 'Editar empresa'
    if (p.startsWith('/empresas/')) return titles[p] ?? 'Empresas'
    if (/^\/contadores\/[^/]+\/editar$/.test(p)) return 'Editar contador'
    if (p.startsWith('/contadores/')) return titles[p] ?? 'Contadores'
    return titles[p] ?? 'ERP Apuração'
  }, [location.pathname])

  return (
    <div className="flex min-h-dvh bg-page lg:items-stretch">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header title={title} onMenu={() => setSidebarOpen(true)} />
        <main className="flex-1 overflow-auto print:w-full print:overflow-visible">
          <div className="mx-auto max-w-[1600px] px-3 py-4 print:max-w-none print:px-6 print:py-6 sm:px-4 sm:py-5 lg:px-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
