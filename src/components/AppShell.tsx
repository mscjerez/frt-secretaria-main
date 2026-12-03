import { NavLink, Navigate, Outlet, useNavigate } from 'react-router';
import { BookOpen, Building2, FileCheck2, History, Link2, LogOut, ScanLine, SlidersHorizontal, Users } from 'lucide-react';
import { useSession } from '../lib/session';
import { Spinner, cx } from './ui';

const NAV = {
  admin: [
    { to: '/admin', label: 'Grupos', icon: Building2, end: true },
    { to: '/admin/usuarios', label: 'Usuarios', icon: Users },
    { to: '/admin/parametros', label: 'Parámetros', icon: SlidersHorizontal },
    { to: '/grupo', label: 'Enlaces', icon: Link2, end: true },
    { to: '/admin/registro', label: 'Registro', icon: History },
    { to: '/grupo/papel', label: 'Papel', icon: ScanLine },
    { to: '/grupo/guia', label: 'Guía', icon: BookOpen },
  ],
  group: [
    { to: '/grupo', label: 'Enlace', icon: Link2, end: true },
    { to: '/grupo/inscripciones', label: 'Inscripciones', icon: FileCheck2 },
    { to: '/grupo/papel', label: 'Papel', icon: ScanLine },
    { to: '/grupo/guia', label: 'Guía', icon: BookOpen },
  ],
};

export function AppShell({ role }: { role?: 'admin' }) {
  const { user, loading, logout } = useSession();
  const navigate = useNavigate();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/entrar" replace />;
  if (role === 'admin' && user.role !== 'admin') return <Navigate to="/grupo" replace />;
  const items = NAV[user.role];

  return (
    <div className="min-h-dvh md:flex">
      <aside className="hidden w-60 shrink-0 flex-col border-e border-line bg-surface p-3 md:flex">
        <div className="mb-4 flex items-center gap-2.5 px-2 py-1">
          <img src="/icon.svg" alt="" className="size-9 rounded-lg" />
          <div className="min-w-0">
            <p className="text-ui font-semibold">Secretaría</p>
            <p className="truncate text-caption text-fg-3">{user.role === 'admin' ? 'Administración' : user.groupName}</p>
          </div>
        </div>
        <nav className="flex flex-col gap-1">
          {items.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              end={i.end}
              className={({ isActive }) =>
                cx('flex h-11 items-center gap-3 rounded-xl px-3 text-ui font-medium', isActive ? 'bg-accent-soft text-accent-fg' : 'text-fg-2 hover:bg-surface-2 hover:text-fg')
              }
            >
              <i.icon aria-hidden className="size-5" />
              {i.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto border-t border-line pt-3">
          <p className="truncate px-3 text-caption text-fg-3">{user.email}</p>
          <button
            type="button"
            onClick={async () => (await logout(), navigate('/entrar'))}
            className="mt-1 flex h-11 w-full items-center gap-3 rounded-xl px-3 text-ui font-medium text-fg-2 hover:bg-surface-2 hover:text-fg"
          >
            <LogOut aria-hidden className="size-5" />
            Salir
          </button>
        </div>
      </aside>

      <header className="pt-safe sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-surface/95 px-4 py-2.5 backdrop-blur md:hidden">
        <img src="/icon.svg" alt="" className="size-8 rounded-lg" />
        <p className="min-w-0 flex-1 truncate text-ui font-semibold">{user.role === 'admin' ? 'Administración' : user.groupName}</p>
        <button
          type="button"
          aria-label="Salir"
          onClick={async () => (await logout(), navigate('/entrar'))}
          className="inline-flex size-11 items-center justify-center rounded-xl text-fg-2 hover:bg-surface-2"
        >
          <LogOut aria-hidden className="size-5" />
        </button>
      </header>

      <main className="mx-auto w-full max-w-5xl min-w-0 flex-1 px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-10">
        <Outlet />
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-surface/95 backdrop-blur md:hidden">
        {items.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            end={i.end}
            className={({ isActive }) =>
              cx('flex h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium', isActive ? 'text-accent-fg' : 'text-fg-3')
            }
          >
            <i.icon aria-hidden className="size-5" />
            {i.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
