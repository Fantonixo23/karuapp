import { useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useStore } from './store/useStore'
import Inicio from './pages/Inicio'
import Funcionarios from './pages/Funcionarios'
import Carta from './pages/Carta'
import Autoservicio from './pages/Autoservicio'
import NuevaVenta from './pages/NuevaVenta'
import Cocina from './pages/Cocina'
import Barra from './pages/Barra'
import Reservas from './pages/Reservas'
import Caja from './pages/Caja'
import Delivery from './pages/Delivery'
import Informes from './pages/Informes'
import Productos from './pages/Productos'
import Inventario from './pages/Inventario'
import Configuracion from './pages/Configuracion'
import MetodosPago from './pages/MetodosPago'
import Login from './pages/Login'
import AdminLogin from './admin/AdminLogin'
import AdminDashboard from './admin/AdminDashboard'
import AdminRestauranteDetalle from './admin/AdminRestauranteDetalle'
import AdminUsuarios from './admin/AdminUsuarios'
import RequireRole from './admin/RequireRole'
import { Config, Mesero, ParaLlevar } from './pages/Placeholders'
import { FullscreenProvider } from './hooks/useFullscreen.jsx'
import { useMediaQuery } from './hooks/useMediaQuery'
import { MOBILE_HIDDEN_MODULES, LOGIN_HABILITADO } from './constants'
import LicenseBanner from './components/LicenseBanner'
import AuthGuard from './components/AuthGuard'

function MobileGuard({ children }) {
  const isMobile = useStore((s) => s.isMobile)
  if (isMobile) return <Navigate to="/app/inicio" replace />
  return children
}

function LoginDisabled() {
  const user = useStore((s) => s.user)
  if (user) return <Navigate to="/app/inicio" replace />
  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      backgroundColor: '#1e1e1e', fontFamily: "'Inter', 'Roboto', sans-serif",
    }}>
      <div style={{
        width: '100%', maxWidth: '400px', padding: '40px 32px', textAlign: 'center',
        background: 'var(--k-surface)', borderRadius: '14px',
        border: '1px solid var(--k-border)',
        boxShadow: 'var(--k-shadow-sm)',
      }}>
        <img src="/logo.png" alt="KaruApp" style={{ width: '56px', height: '56px', borderRadius: '14px', marginBottom: '12px' }} />
        <h1 style={{ color: 'var(--k-text)', fontSize: '20px', margin: '0 0 12px' }}>Acceso temporalmente deshabilitado</h1>
        <p style={{ color: 'var(--k-text-secondary)', fontSize: '13px', margin: 0, lineHeight: 1.7 }}>
          El ingreso y la creación de cuentas están pausados temporalmente. Intentá de nuevo más tarde.
        </p>
      </div>
    </div>
  )
}

export default function App() {
  useMediaQuery()
  const initAuth = useStore((s) => s.initAuth)
  const loading = useStore((s) => s.loading)

  useEffect(() => {
    initAuth()
  }, [])

  if (loading) {
    return (
      <div style={{
        height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--k-surface)', color: 'var(--k-text)', fontFamily: 'system-ui, sans-serif',
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{
            width: '40px', height: '40px', border: '3px solid rgba(229,57,53,0.2)',
            borderTopColor: 'var(--k-primary)', borderRadius: '50%',
            animation: 'spin 0.8s linear infinite', margin: '0 auto 16px',
          }} />
          <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
          <div style={{ fontSize: '14px', opacity: 0.7 }}>Cargando...</div>
        </div>
      </div>
    )
  }

  return (
    <FullscreenProvider>
      <Routes>
        <Route path="/login" element={LOGIN_HABILITADO ? <Login /> : <LoginDisabled />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<RequireRole rol="superadmin"><AdminDashboard /></RequireRole>} />
        <Route path="/admin/restaurantes/:id" element={<RequireRole rol="superadmin"><AdminRestauranteDetalle /></RequireRole>} />
        <Route path="/app/admin" element={<RequireRole rol="superadmin"><AdminUsuarios /></RequireRole>} />
        <Route path="/app/*" element={
          <AuthGuard>
            <LicenseBanner />
            <Routes>
              <Route path="inicio" element={<Inicio />} />
              <Route path="mesas" element={<NuevaVenta />} />
              <Route path="reservas" element={<Reservas />} />
              <Route path="cocina" element={<Cocina />} />
              <Route path="barra" element={<Barra />} />
              <Route path="caja" element={<MobileGuard><Caja /></MobileGuard>} />
              <Route path="delivery" element={<Delivery />} />
              <Route path="informes" element={<MobileGuard><Informes /></MobileGuard>} />
              <Route path="productos" element={<Productos />} />
              <Route path="inventario" element={<Inventario />} />
              <Route path="carta" element={<Carta />} />
              <Route path="autoservicio" element={<Autoservicio />} />
              <Route path="configuracion" element={<MobileGuard><Configuracion /></MobileGuard>} />
              <Route path="metodos-pago" element={<RequireRole rol="administrador"><MobileGuard><MetodosPago /></MobileGuard></RequireRole>} />
              <Route path="funcionarios" element={<Funcionarios />} />
              <Route path="config" element={<Config />} />
              <Route path="mesero" element={<Mesero />} />
              <Route path="para-llevar" element={<ParaLlevar />} />
            </Routes>
          </AuthGuard>
        } />
        <Route path="*" element={<Navigate to="/app/inicio" replace />} />
      </Routes>
    </FullscreenProvider>
  )
}
