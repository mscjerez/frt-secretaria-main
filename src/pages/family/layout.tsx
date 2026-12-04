import type { ReactNode } from 'react';
import { cx } from '../../components/ui';

/** Marco común de los formularios públicos de inscripción. */
export function Shell({ children, groupName, title = 'Inscripción scout' }: { children: ReactNode; groupName?: string; title?: string }) {
  return (
    <div className="min-h-dvh pb-28">
      <header className="pt-safe border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <img src="/logo.svg" alt="Scouts Católicos Asidonia-Jerez" width={36} height={36} className="size-9" />
          <div className="min-w-0">
            <p className="truncate text-ui font-semibold">{title}</p>
            <p className="truncate text-caption text-fg-3">{groupName ?? 'Movimiento Scout Católico · Jerez'}</p>
          </div>
        </div>
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-5">{children}</main>
    </div>
  );
}

export function Progress({ steps, current }: { steps: { label: string }[]; current: number }) {
  return (
    <nav aria-label="Progreso" className="flex flex-col gap-2">
      <p className="text-caption text-fg-3">
        Paso {current + 1} de {steps.length} · <span className="font-medium text-fg">{steps[current].label}</span>
      </p>
      <ol
        className="grid gap-1.5"
        style={{
          gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))`,
        }}
      >
        {steps.map((s, i) => (
          <li key={s.label} aria-current={i === current ? 'step' : undefined} className={cx('h-1.5 rounded-full', i <= current ? 'bg-accent' : 'bg-surface-3')}>
            <span className="sr-only">{s.label}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}
