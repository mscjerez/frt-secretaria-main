/**
 * Fotos de documentos en el navegador: se leen con su orientación EXIF, se giran si hace falta y se
 * convierten a JPEG reducido. Así el servidor recibe siempre JPEG (pdf-lib no lee HEIC ni WebP) y la
 * subida cabe en el límite del gateway.
 */

export type Giro = 0 | 90 | 180 | 270;

export async function leerImagen(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(
      `No se puede leer «${file.name}». Usa una foto JPG o PNG. En iPhone: Ajustes › Cámara › Formatos › «Más compatible», o haz la foto desde esta página.`,
    );
  }
}

/** JPEG de la imagen girada, con el lado mayor como mucho `maxLado` píxeles. */
export function aJpeg(img: ImageBitmap, giro: Giro, maxLado: number, calidad: number): Promise<Blob> {
  const s = Math.min(1, maxLado / Math.max(img.width, img.height));
  const w = Math.round(img.width * s);
  const h = Math.round(img.height * s);
  const girada = giro === 90 || giro === 270;
  const canvas = document.createElement('canvas');
  canvas.width = girada ? h : w;
  canvas.height = girada ? w : h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((giro * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se ha podido preparar la foto.'))), 'image/jpeg', calidad));
}

/** Niveles de compresión, de mejor a peor calidad: se baja hasta que todo cabe. */
const NIVELES: [number, number][] = [
  [2200, 0.85],
  [1900, 0.8],
  [1650, 0.75],
  [1450, 0.7],
  [1250, 0.65],
  [1100, 0.6],
];

/** Convierte todas las fotos para que juntas no pasen de `maxBytes`. */
export async function comprimirTodas(fotos: { img: ImageBitmap; giro: Giro }[], maxBytes: number, maxFoto: number): Promise<Blob[]> {
  let i = 0;
  while (i < NIVELES.length) {
    const [lado, calidad] = NIVELES[i];
    const blobs = await Promise.all(fotos.map((f) => aJpeg(f.img, f.giro, lado, calidad)));
    const total = blobs.reduce((n, b) => n + b.size, 0);
    const mayor = Math.max(...blobs.map((b) => b.size));
    if (total <= maxBytes && mayor <= maxFoto) return blobs;
    // Se salta los niveles que seguro no caben (el tamaño crece con los píxeles): menos esperas.
    const exceso = Math.max(total / maxBytes, mayor / maxFoto);
    i++;
    while (i < NIVELES.length - 1 && exceso * (NIVELES[i][0] / lado) ** 2 * (NIVELES[i][1] / calidad) > 1.15) i++;
  }
  throw new Error('Las fotos ocupan demasiado incluso reducidas. Quita algún anexo e inténtalo de nuevo.');
}
