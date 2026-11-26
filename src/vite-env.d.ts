/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Origen de la API (p. ej. https://api.mscjerez.es). Vacío: misma web o proxy de Vite. */
  readonly VITE_API_URL?: string;
  /** Ruta base de la web (p. ej. /frt-secretaria-main/ en GitHub Pages sin dominio propio). */
  readonly VITE_BASE_PATH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
