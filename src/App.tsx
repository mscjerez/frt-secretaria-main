import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { Spinner } from './components/ui';
import { useSession } from './lib/session';
import LoginPage, { homeFor } from './pages/LoginPage';

const RegistrationPage = lazy(() => import('./pages/family/RegistrationPage'));
const SignLinkPage = lazy(() => import('./pages/family/SignLinkPage'));
const PasswordPage = lazy(() => import('./pages/PasswordPage'));
const VerifyPage = lazy(() => import('./pages/VerifyPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const GroupLinkPage = lazy(() => import('./pages/group/GroupLinkPage'));
const SubmissionsPage = lazy(() => import('./pages/group/SubmissionsPage'));
const GuidePage = lazy(() => import('./pages/group/GuidePage'));
const PaperPage = lazy(() => import('./pages/group/PaperPage'));
const CampamentosPage = lazy(() => import('./pages/group/CampamentosPage'));
const GestorPage = lazy(() => import('./pages/gestor/GestorPage'));
const CampamentoFirmaPage = lazy(() => import('./pages/gestor/CampamentoFirmaPage'));
const ResponsableFirmaPage = lazy(() => import('./pages/gestor/ResponsableFirmaPage'));
const GroupsPage = lazy(() => import('./pages/admin/GroupsPage'));
const UsersPage = lazy(() => import('./pages/admin/UsersPage'));
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage'));
const LogPage = lazy(() => import('./pages/admin/LogPage'));

function Home() {
  const { user, loading } = useSession();
  if (loading) return <Spinner />;
  return <Navigate to={user ? homeFor(user.role) : '/entrar'} replace />;
}

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/i/:token" element={<RegistrationPage />} />
        <Route path="/firmar/:token" element={<SignLinkPage />} />
        <Route path="/campamento/:token" element={<CampamentoFirmaPage />} />
        <Route path="/firma-campamento/:token" element={<ResponsableFirmaPage />} />
        <Route path="/entrar" element={<LoginPage />} />
        <Route path="/clave/:token" element={<PasswordPage />} />
        <Route path="/verificar" element={<VerifyPage />} />
        <Route path="/privacidad" element={<PrivacyPage />} />
        <Route element={<AppShell />}>
          <Route path="/grupo" element={<GroupLinkPage />} />
          <Route path="/grupo/inscripciones" element={<SubmissionsPage />} />
          <Route path="/grupo/guia" element={<GuidePage />} />
          <Route path="/grupo/papel" element={<PaperPage />} />
          <Route path="/grupo/campamentos" element={<CampamentosPage />} />
        </Route>
        <Route element={<AppShell role="gestor" />}>
          <Route path="/gestor" element={<GestorPage />} />
          <Route path="/gestor/:cid" element={<GestorPage />} />
        </Route>
        <Route element={<AppShell role="admin" />}>
          <Route path="/admin" element={<GroupsPage />} />
          <Route path="/admin/usuarios" element={<UsersPage />} />
          <Route path="/admin/parametros" element={<SettingsPage />} />
          <Route path="/admin/registro" element={<LogPage />} />
        </Route>
        <Route path="*" element={<Home />} />
      </Routes>
    </Suspense>
  );
}
