import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, matchPath, useLocation, useNavigate } from 'react-router';
import { BookOpen, Building2, FileCheck2, History, Link2, LogOut, Menu, ScanLine, SlidersHorizontal, Tent, Users, type LucideIcon } from 'lucide-react';
import { useSession } from '../lib/session';
import { Dialog, Spinner, cx } from './ui';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /** En móvil va en la barra de abajo; el resto, en «Más». Solo cuenta si hay más de MAX_BARRA apartados. */
  barra?: boolean;
}

/** Apartados que caben en la barra de abajo del móvil sin que se pisen las etiquetas. */
const MAX_BARRA = 5;

const NAV: Record<'admin' | 'group' | 'gestor' | 'animacion', NavItem[]> = {
  admin: [
    { to: '/admin', label: 'Grupos', icon: Building2, end: true, barra: true },
    { to: '/admin/usuarios', label: 'Usuarios', icon: Users },
    { to: '/admin/parametros', label: 'Parámetros', icon: SlidersHorizontal },
    { to: '/grupo', label: 'Enlaces', icon: Link2, end: true, barra: true },
    { to: '/gestor', label: 'Campamentos', icon: Tent, barra: true },
    { to: '/admin/registro', label: 'Registro', icon: History },
    { to: '/grupo/papel', label: 'Papel', icon: ScanLine, barra: true },
    { to: '/grupo/guia', label: 'Guía', icon: BookOpen },
  ],
  group: [
    { to: '/grupo', label: 'Enlace', icon: Link2, end: true },
    { to: '/grupo/inscripciones', label: 'Inscripciones', icon: FileCheck2 },
    { to: '/grupo/papel', label: 'Papel', icon: ScanLine },
    { to: '/grupo/campamentos', label: 'Campamentos', icon: Tent },
    { to: '/grupo/guia', label: 'Guía', icon: BookOpen },
  ],
  gestor: [{ to: '/gestor', label: 'Campamentos', icon: Tent, end: true }],
  animacion: [{ to: '/gestor', label: 'Campamentos', icon: Tent, end: true }],
};

const ETIQUETA = { admin: 'Administración', gestor: 'Secretaría', animacion: 'Animación pedagógica' } as const;

/**
 * Sin `role`: zona de los grupos (también la usa administración). `gestor`: gestión y administración.
 */
export function AppShell({ role }: { role?: 'admin' | 'gestor' }) {
  const { user, loading, logout } = useSession();
  const navigate = useNavigate();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/entrar" replace />;
  const revisor = user.role === 'gestor' || user.role === 'animacion';
  if (role === 'admin' && user.role !== 'admin') return <Navigate to={revisor ? '/gestor' : '/grupo'} replace />;
  if (role === 'gestor' && user.role === 'group') return <Navigate to="/grupo" replace />;
  if (!role && revisor) return <Navigate to="/gestor" replace />;
  const etiqueta = user.role === 'group' ? user.groupName : ETIQUETA[user.role];
  const items = NAV[user.role];

  return (
    <div className="min-h-dvh md:flex">
      <aside className="hidden w-60 shrink-0 flex-col border-e border-line bg-surface p-3 md:flex">
        <div className="mb-4 flex items-center gap-2.5 px-2 py-1">
          <img src="/logo.svg" alt="Scouts Católicos Asidonia-Jerez" width={36} height={36} className="size-9" />
          <div className="min-w-0">
            <p className="text-ui font-semibold">Secretaría</p>
            <p className="truncate text-caption text-fg-3">{etiqueta}</p>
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
        <img src="/logo.svg" alt="Scouts Católicos Asidonia-Jerez" width={32} height={32} className="size-8" />
        <p className="min-w-0 flex-1 truncate text-ui font-semibold">{etiqueta}</p>
        <button
          type="button"
          aria-label="Salir"
          onClick={async () => (await logout(), navigate('/entrar'))}
          className="inline-flex size-11 items-center justify-center rounded-xl text-fg-2 hover:bg-surface-2"
        >
          <LogOut aria-hidden className="size-5" />
        </button>
      </header>

      <main className={cx('mx-auto w-full max-w-5xl min-w-0 flex-1 px-4 pt-5 md:px-8 md:pt-8 md:pb-10', items.length > 1 ? 'pb-28' : 'pb-10')}>
        <Outlet />
      </main>

      {/* Con un solo apartado (gestores) no hace falta barra. */}
      {items.length > 1 && <BarraMovil items={items} />}
    </div>
  );
}

/** Barra de abajo en móvil: hasta MAX_BARRA apartados; si hay más, los secundarios van en «Más». */
function BarraMovil({ items }: { items: NavItem[] }) {
  const { pathname } = useLocation();
  const [abierto, setAbierto] = useState(false);
  const partir = items.length > MAX_BARRA;
  const barra = partir ? items.filter((i) => i.barra) : items;
  const resto = partir ? items.filter((i) => !i.barra) : [];
  const enResto = resto.some((i) => matchPath({ path: i.to, end: i.end ?? false }, pathname));

  // Al navegar desde la hoja, se cierra.
  useEffect(() => setAbierto(false), [pathname]);

  const tab = (activo: boolean) =>
    cx(
      'group flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] leading-none font-medium tracking-[-0.02em]',
      activo ? 'text-accent-fg' : 'text-fg-3 hover:text-fg-2',
    );
  const pastilla = (activo: boolean) =>
    cx('flex h-7 w-14 items-center justify-center rounded-full transition-[background-color] duration-150', activo ? 'bg-accent-soft' : 'group-active:bg-surface-2');

  return (
    <>
      <nav aria-label="Apartados" className="pb-safe fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-surface/95 backdrop-blur md:hidden">
        {barra.map((i) => (
          <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => tab(isActive)}>
            {({ isActive }) => (
              <>
                <span className={pastilla(isActive)}>
                  <i.icon aria-hidden className="size-5" />
                </span>
                <span className="max-w-full truncate">{i.label}</span>
              </>
            )}
          </NavLink>
        ))}
        {partir && (
          <button type="button" className={tab(enResto || abierto)} aria-haspopup="dialog" aria-expanded={abierto} onClick={() => setAbierto(true)}>
            <span className={pastilla(enResto || abierto)}>
              <Menu aria-hidden className="size-5" />
            </span>
            <span>Más</span>
          </button>
        )}
      </nav>
      {partir && (
        <Dialog open={abierto} onClose={() => setAbierto(false)} title="Más apartados">
          <ul className="flex flex-col gap-1">
            {resto.map((i) => (
              <li key={i.to}>
                <NavLink
                  to={i.to}
                  end={i.end}
                  className={({ isActive }) =>
                    cx('flex h-12 items-center gap-3 rounded-xl px-3 text-body font-medium', isActive ? 'bg-accent-soft text-accent-fg' : 'text-fg-2 hover:bg-surface-2 hover:text-fg')
                  }
                >
                  <i.icon aria-hidden className="size-5" />
                  {i.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}
