import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import { ContadorEditarPage } from './pages/ContadorEditarPage'
import { ContadorNovaPage } from './pages/ContadorNovaPage'
import { ContadoresPage } from './pages/ContadoresPage'
import { DashboardPage } from './pages/DashboardPage'
import { EmpresaEditarPage } from './pages/EmpresaEditarPage'
import { EmpresaNovaPage } from './pages/EmpresaNovaPage'
import { EmpresasPage } from './pages/EmpresasPage'
import { FatorRPage } from './pages/FatorRPage'
import { NfsePage } from './pages/NfsePage'
import { PgdasPage } from './pages/PgdasPage'
import { BuscaNfseNacionalPage } from './pages/BuscaNfseNacionalPage'
import { SerproDasPage } from './pages/SerproDasPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="empresas" element={<EmpresasPage />} />
          <Route path="empresas/nova" element={<EmpresaNovaPage />} />
          <Route path="empresas/:id/editar" element={<EmpresaEditarPage />} />
          <Route path="contadores" element={<ContadoresPage />} />
          <Route path="contadores/nova" element={<ContadorNovaPage />} />
          <Route path="contadores/:id/editar" element={<ContadorEditarPage />} />
          <Route path="nfse" element={<NfsePage />} />
          <Route path="serpro-das" element={<SerproDasPage />} />
          <Route path="busca-nfse-nacional" element={<BuscaNfseNacionalPage />} />
          <Route path="pgdas" element={<PgdasPage />} />
          <Route path="fator-r" element={<FatorRPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
