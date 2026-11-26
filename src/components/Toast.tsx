import { useEffect, useRef, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';

interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'error';
}

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(message: string, tone: ToastItem['tone'] = 'info') {
  // El mismo aviso repetido no se apila: se reinicia el existente.
  const id = nextId++;
  items = [...items.filter((t) => t.message !== message).slice(-2), { id, message, tone }];
  emit();
  setTimeout(() => dismiss(id), tone === 'info' ? 4500 : 7000);
}

function dismiss(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => items);
  const ref = useRef<HTMLDivElement>(null);

  // Los diálogos modales van en la capa superior: con popover el aviso queda encima.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.showPopover !== 'function') return;
    try {
      if (el.matches(':popover-open')) {
        if (!list.length) return;
        el.hidePopover();
      }
      el.showPopover();
    } catch {
      /* sin soporte: capa fija normal */
    }
  }, [list]);

  return (
    <div
      ref={ref}
      popover="manual"
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-auto bottom-[calc(88px+env(safe-area-inset-bottom))] z-50 m-0 flex h-auto w-full max-w-none flex-col items-center gap-2 overflow-visible border-0 bg-transparent p-0 px-4 md:bottom-6"
    >
      {list.map((t) => (
        <div
          key={t.id}
          className={
            'pointer-events-auto flex w-full max-w-md animate-[fade-up_250ms_cubic-bezier(0.2,0,0,1)] items-center gap-2 rounded-2xl py-2 ps-4 pe-2 text-ui shadow-raised motion-reduce:animate-none ' +
            (t.tone === 'error' ? 'bg-no text-on-accent' : 'bg-fg text-canvas')
          }
        >
          <p className="flex-1 py-1">{t.message}</p>
          <button
            type="button"
            aria-label="Cerrar aviso"
            onClick={() => dismiss(t.id)}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl opacity-80 hover:opacity-100"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
