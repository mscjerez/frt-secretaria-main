import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, ZoomIn, ZoomOut } from 'lucide-react';
import { cx, IconButton } from './ui';
import { isStaleAssetError, loadPdfjs } from '../lib/pdfjs';

/** Visor de PDF con pdf.js (funciona igual en iOS, Android y escritorio). */
export function PdfViewer({ data, className }: { data: Uint8Array; className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'stale'>('loading');
  const [pages, setPages] = useState(0);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | null = null;
    const container = containerRef.current;
    if (!container) return;
    container.replaceChildren();
    setState('loading');

    (async () => {
      try {
        const pdfjs = await loadPdfjs();
        // pdf.js se queda con el buffer: se le pasa una copia.
        const loading = pdfjs.getDocument({ data: data.slice() });
        task = loading;
        const pdf = await loading.promise;
        if (cancelled) return;
        setPages(pdf.numPages);
        setState('ready');
        const avail = (container.parentElement?.clientWidth || window.innerWidth) - 16;
        const width = Math.min(avail, 900) * zoom;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const observer = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              const canvas = entry.target as HTMLCanvasElement;
              observer.unobserve(canvas);
              pdf.getPage(Number(canvas.dataset.page)).then((page) => {
                if (cancelled) return;
                const base = page.getViewport({ scale: 1 });
                const viewport = page.getViewport({ scale: (width / base.width) * dpr });
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const ctx = canvas.getContext('2d');
                if (ctx) page.render({ canvasContext: ctx, viewport, canvas });
              });
            }
          },
          { root: null, rootMargin: '600px 0px' },
        );

        for (let n = 1; n <= pdf.numPages; n++) {
          const page = await pdf.getPage(n);
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          const canvas = document.createElement('canvas');
          canvas.dataset.page = String(n);
          canvas.setAttribute('aria-label', `Página ${n} de ${pdf.numPages}`);
          canvas.setAttribute('role', 'img');
          canvas.style.width = `${width}px`;
          canvas.style.height = `${(width / base.width) * base.height}px`;
          canvas.className = 'mx-auto block rounded-sm bg-white shadow-card';
          container.appendChild(canvas);
          observer.observe(canvas);
        }
      } catch (e) {
        if (!cancelled) setState(isStaleAssetError(e) ? 'stale' : 'error');
      }
    })();

    return () => {
      cancelled = true;
      task?.destroy().catch(() => {});
    };
  }, [data, zoom]);

  return (
    <div className={cx('relative', className)}>
      {state === 'loading' && (
        <div role="status" className="flex items-center justify-center gap-2 py-16 text-ui text-fg-3">
          <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
          Preparando el documento…
        </div>
      )}
      {state === 'error' && (
        <p role="alert" className="m-4 rounded-xl bg-no-soft p-4 text-ui text-no-fg">
          No se ha podido mostrar el PDF aquí. Usa «Descargar» para abrirlo en tu dispositivo.
        </p>
      )}
      {state === 'stale' && (
        <p role="alert" className="m-4 rounded-xl bg-warn-soft p-4 text-ui text-warn-fg">
          La web se ha actualizado mientras rellenabas el formulario y no se puede mostrar el documento aquí. Puedes abrirlo con «Descargar», o recargar la
          página: tus datos se conservan, pero tendrás que verificar el correo y firmar de nuevo.
        </p>
      )}
      <div ref={containerRef} className={cx('flex flex-col gap-3 overflow-x-auto px-2 py-3', state !== 'ready' && 'hidden')} />
      {state === 'ready' && (
        <div className="pointer-events-none sticky bottom-24 flex justify-center md:bottom-4">
          <div className="pointer-events-auto flex items-center gap-1 rounded-2xl bg-surface p-1 shadow-raised">
            <IconButton label="Alejar" disabled={zoom <= 0.6} onClick={() => setZoom((z) => Math.max(0.6, z - 0.25))}>
              <ZoomOut aria-hidden className="size-5" />
            </IconButton>
            <span className="tabular w-24 text-center text-caption text-fg-2">
              {Math.round(zoom * 100)} % · {pages} pág.
            </span>
            <IconButton label="Acercar" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
              <ZoomIn aria-hidden className="size-5" />
            </IconButton>
          </div>
        </div>
      )}
    </div>
  );
}
