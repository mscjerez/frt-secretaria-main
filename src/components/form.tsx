import { useId, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cx } from './ui';

/** Etiqueta con marca de obligatorio / opcional. */
export function Label({ children, required, optional }: { children: ReactNode; required?: boolean; optional?: boolean }) {
  return (
    <>
      {children}
      {required && (
        <span aria-hidden className="ms-0.5 text-no-fg">
          *
        </span>
      )}
      {optional && <span className="ms-1.5 text-caption font-normal text-fg-3">(opcional)</span>}
    </>
  );
}

/** Elección entre opciones grandes (fáciles de pulsar en móvil). */
export function ChoiceGroup<T extends string>({
  id,
  label,
  value,
  onChange,
  options,
  error,
  hint,
  columns = 2,
}: {
  id?: string;
  label: ReactNode;
  value: T | '';
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; description?: ReactNode; highlight?: boolean }[];
  error?: string | null;
  hint?: ReactNode;
  columns?: 1 | 2 | 3 | 4;
}) {
  const auto = useId();
  const name = id ?? auto;
  const cols = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' }[columns];
  return (
    <fieldset id={id} className="flex flex-col gap-1.5" aria-invalid={error ? true : undefined}>
      <legend className="mb-1.5 text-ui font-medium">{label}</legend>
      <div className={cx('grid gap-2', cols)}>
        {options.map((o) => {
          const checked = value === o.value;
          return (
            <label
              key={o.value}
              className={cx(
                'press relative flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
                checked ? 'border-accent bg-accent-soft' : error ? 'border-no bg-surface' : 'border-line-strong/50 bg-surface hover:bg-surface-2',
              )}
            >
              <input type="radio" name={name} value={o.value} checked={checked} onChange={() => onChange(o.value)} className="sr-only" />
              <span
                aria-hidden
                className={cx(
                  'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2',
                  checked ? 'border-accent bg-accent text-on-accent' : 'border-line-strong',
                )}
              >
                {checked && <span className="size-2 rounded-full bg-white" />}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-ui font-medium">{o.label}</span>
                {o.description && <span className="text-caption text-fg-2">{o.description}</span>}
              </span>
              {o.highlight && !checked && (
                <span className="absolute end-2 top-2 rounded-full bg-yes-soft px-2 text-caption font-medium text-yes-fg">Por edad</span>
              )}
            </label>
          );
        })}
      </div>
      {hint && !error && <p className="text-caption text-fg-3">{hint}</p>}
      {error && <p className="text-caption font-medium text-no-fg">{error}</p>}
    </fieldset>
  );
}

/** Casilla con texto largo (declaraciones y autorizaciones). */
export function CheckCard({
  id,
  checked,
  onChange,
  children,
  error,
  required,
}: {
  id?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  error?: string | null;
  required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        id={id}
        className={cx(
          'flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
          checked ? 'border-accent bg-accent-soft' : error ? 'border-no bg-surface' : 'border-line-strong/50 bg-surface hover:bg-surface-2',
        )}
      >
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" aria-required={required} />
        <span
          aria-hidden
          className={cx(
            'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border-2',
            checked ? 'border-accent bg-accent text-on-accent' : 'border-line-strong',
          )}
        >
          {checked && <Check className="size-3.5" strokeWidth={3} />}
        </span>
        <span className="text-ui">{children}</span>
      </label>
      {error && <p className="text-caption font-medium text-no-fg">{error}</p>}
    </div>
  );
}

/** Bloque de texto legal plegable. */
export function LegalText({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className="group rounded-xl bg-surface-2 px-3.5 py-2.5 text-ui">
      <summary className="cursor-pointer list-none font-medium text-accent-fg [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">{summary}</span>
        <span className="hidden group-open:inline">Ocultar texto</span>
      </summary>
      <div className="mt-2 flex max-h-80 flex-col gap-2 overflow-y-auto text-caption leading-relaxed text-fg-2">{children}</div>
    </details>
  );
}

export function Section({ title, description, children, aside }: { title: ReactNode; description?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-2xl bg-surface p-4 shadow-card sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-title font-semibold">{title}</h2>
          {description && <p className="mt-1 text-ui text-fg-2">{description}</p>}
        </div>
        {aside}
      </div>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

export const Grid = ({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) => (
  <div className={cx('grid gap-4', cols === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3')}>{children}</div>
);
