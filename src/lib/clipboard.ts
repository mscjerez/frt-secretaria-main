/**
 * Copia texto al portapapeles.
 *
 * `navigator.clipboard` solo existe en contextos seguros (HTTPS o localhost). En la
 * Raspberry Pi se entra por http://IP, así que hace falta la alternativa clásica con
 * un <textarea> y `execCommand('copy')`. Ese textarea se inserta dentro del diálogo
 * abierto: con `showModal()` el resto de la página es inerte y no se puede seleccionar.
 */
export async function copyText(text: string, anchor?: Element | null): Promise<boolean> {
  // 1) Copia síncrona dentro del mismo gesto: funciona por HTTP y no pide permisos.
  if (legacyCopy(text, anchor)) return true;
  // 2) API moderna, con tiempo límite: algunos navegadores dejan la promesa esperando
  //    un permiso que nunca llega y el botón parecería no hacer nada.
  if (window.isSecureContext && navigator.clipboard?.writeText) {
    try {
      return await Promise.race([
        navigator.clipboard.writeText(text).then(() => true),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1500)),
      ]);
    } catch {
      return false;
    }
  }
  return false;
}

function legacyCopy(text: string, anchor?: Element | null): boolean {
  const host = anchor?.closest('dialog[open]') ?? document.querySelector('dialog[open]') ?? document.body;
  const previous = document.activeElement as HTMLElement | null;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('aria-hidden', 'true');
  // 16px para que iOS no haga zoom al enfocarlo; fuera de la vista pero seleccionable.
  ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0;';
  host.appendChild(ta);
  ta.focus({ preventScroll: true });
  ta.select();
  ta.setSelectionRange(0, text.length); // iOS ignora select()
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  previous?.focus({ preventScroll: true });
  return ok;
}
