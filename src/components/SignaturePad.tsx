import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import SignaturePadLib from 'signature_pad';
import { Eraser } from 'lucide-react';
import { Button, cx } from './ui';

export interface SignaturePadHandle {
  isEmpty: () => boolean;
  /** PNG recortado y con fondo transparente, como data URL. */
  toPng: () => string | null;
  clear: () => void;
}

const INK = '#14246f';

/**
 * Recuadro de firma manuscrita (dedo, lápiz o ratón).
 * No se guardan los datos biométricos del trazo (velocidad, presión): solo la imagen.
 */
export const SignaturePad = forwardRef<SignaturePadHandle, { onChange?: (empty: boolean) => void; disabled?: boolean; error?: string | null }>(
  function SignaturePad({ onChange, disabled, error }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const padRef = useRef<SignaturePadLib | null>(null);
    const [empty, setEmpty] = useState(true);

    useEffect(() => {
      const canvas = canvasRef.current!;
      const pad = new SignaturePadLib(canvas, { penColor: INK, minWidth: 0.8, maxWidth: 2.6, throttle: 8, velocityFilterWeight: 0.6 });
      padRef.current = pad;
      const update = () => {
        const e = pad.isEmpty();
        setEmpty(e);
        onChange?.(e);
      };
      pad.addEventListener('endStroke', update);

      // Ajusta la resolución al tamaño real (y al devicePixelRatio) conservando el trazo.
      const resize = () => {
        const data = pad.toData();
        const ratio = Math.max(window.devicePixelRatio || 1, 1);
        const rect = canvas.getBoundingClientRect();
        canvas.width = rect.width * ratio;
        canvas.height = rect.height * ratio;
        canvas.getContext('2d')!.scale(ratio, ratio);
        pad.clear();
        if (data.length) pad.fromData(data);
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(canvas);
      return () => {
        ro.disconnect();
        pad.removeEventListener('endStroke', update);
        pad.off();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      const pad = padRef.current;
      if (!pad) return;
      if (disabled) pad.off();
      else pad.on();
    }, [disabled]);

    useImperativeHandle(ref, () => ({
      isEmpty: () => padRef.current?.isEmpty() ?? true,
      clear: () => {
        padRef.current?.clear();
        setEmpty(true);
        onChange?.(true);
      },
      toPng: () => {
        const pad = padRef.current;
        const canvas = canvasRef.current;
        if (!pad || !canvas || pad.isEmpty()) return null;
        return trimToPng(canvas);
      },
    }));

    return (
      <div className="flex flex-col gap-2">
        <div
          className={cx(
            'relative overflow-hidden rounded-2xl border-2 border-dashed bg-white',
            error ? 'border-no' : 'border-line-strong/60',
            disabled && 'opacity-50',
          )}
        >
          <canvas
            ref={canvasRef}
            aria-label="Recuadro para firmar. Firma con el dedo, un lápiz o el ratón."
            role="img"
            className="block h-48 w-full touch-none sm:h-56"
            style={{ touchAction: 'none' }}
          />
          {empty && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-ui text-stone-400">
              Firma aquí con el dedo o el ratón
            </span>
          )}
          <span aria-hidden className="pointer-events-none absolute inset-x-6 bottom-10 border-b border-stone-300" />
        </div>
        <div className="flex items-center justify-between gap-2">
          {error ? <p className="text-caption font-medium text-no-fg">{error}</p> : <span className="text-caption text-fg-3">Solo firmas una vez: la firma se estampa en todas las páginas.</span>}
          <Button size="sm" variant="ghost" icon={<Eraser aria-hidden className="size-4" />} disabled={empty || disabled} onClick={() => {
            padRef.current?.clear();
            setEmpty(true);
            onChange?.(true);
          }}>
            Borrar
          </Button>
        </div>
      </div>
    );
  },
);

/** Recorta el trazo con un pequeño margen y lo reduce a un tamaño razonable. */
function trimToPng(canvas: HTMLCanvasElement): string {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const px = ctx.getImageData(0, 0, width, height).data;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (px[(y * width + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return canvas.toDataURL('image/png');
  const pad = Math.round(Math.max(width, height) * 0.02);
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  // Mínimos que exige el servidor (firmas muy cortas, p. ej. iniciales).
  const minW = 120, minH = 40;
  const out = document.createElement('canvas');
  const scale = Math.min(1, 1200 / w);
  out.width = Math.max(minW, Math.round(w * scale));
  out.height = Math.max(minH, Math.round(h * scale));
  const octx = out.getContext('2d')!;
  const dw = w * scale, dh = h * scale;
  octx.drawImage(canvas, minX, minY, w, h, (out.width - dw) / 2, (out.height - dh) / 2, dw, dh);
  return out.toDataURL('image/png');
}
