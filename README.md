# frt-secretaria-main · Inscripciones MSC Jerez

Web de la plataforma de inscripciones de la Delegación Diocesana del MSC de Jerez: formulario de las familias (móvil, tablet y ordenador), firma, revisión del PDF y paneles de grupos y administración. Habla con la API [ms-secretaria-api](https://github.com/mscjerez/ms-secretaria-api).

React 19 + Vite + Tailwind 4. El PDF se previsualiza con pdf.js.

## Despliegue en GitHub Pages

Cada push a `main` compila y publica la web con [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml). La primera vez:

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. **Settings → Secrets and variables → Actions → Variables → New repository variable:** `VITE_API_URL` con la dirección de la API: en producción `https://api.mscjerez.es/v1/scr` (el gateway la pasa a `/api` de la API). Sin ella el despliegue se para con un error que lo explica.
3. (Recomendado) **Settings → Pages → Custom domain:** por ejemplo `secretaria.mscjerez.es`, con un CNAME en el DNS hacia `mscjerez.github.io`, y marca *Enforce HTTPS*.
4. En la API, `PUBLIC_URL` debe ser la URL de esta web (es la que va en los enlaces, QR y correos) y `CORS_ORIGINS` su origen.

**Dominio propio o `github.io`.** La sesión de grupos y administración es una cookie de la API. Con dominio propio para las dos (`secretaria.mscjerez.es` y `api.mscjerez.es`) es una cookie del mismo sitio y funciona en todos los navegadores. En `mscjerez.github.io/frt-secretaria-main` sería una cookie de terceros, y Safari la bloquea, así que no se podría entrar desde iPhone ni Mac. El formulario de las familias funciona en los dos casos.

El workflow ya adapta la ruta base: `/` con dominio propio, `/frt-secretaria-main/` sin él. También copia `index.html` a `404.html` para que los enlaces directos (`/i/<token>`, `/entrar`, `/clave/…`) carguen la web.

Como Pages no permite cabeceras propias, la política de seguridad de contenidos (CSP) va en una etiqueta `<meta>` que se genera al compilar y solo permite conectar con la propia web y con `VITE_API_URL`.

## Docker (alternativa a Pages)

```bash
docker build --build-arg VITE_API_URL=https://api.mscjerez.es/v1/scr -t frt-secretaria-main .
docker run -d -p 8081:8080 frt-secretaria-main
```

nginx (sin privilegios) sirve la web con caché larga para `/assets/` y vuelve a `index.html` en las rutas de la aplicación. El `docker-compose.yml` de la API puede levantar las dos juntas: `docker compose --profile web up -d --build`.

## Desarrollo

Arranca la API (`npm run dev` en `ms-secretaria-api`, puerto 8090) y luego:

```bash
npm install
npm run dev        # http://localhost:5173 — Vite redirige /api a http://localhost:8090
```

En desarrollo, los códigos de verificación salen en la consola de la API. `npm run build` compila con comprobación de tipos.

Variables (ver `.env.example`): `VITE_API_URL` (dirección de la API, con ruta si va detrás del gateway; vacío en desarrollo), `VITE_BASE_PATH` (ruta base) y `VITE_DEV_API_PROXY` (dónde está la API local).

## Estructura

```
shared/validation.ts   tipos y validaciones comunes (copia idéntica en ms-secretaria-api)
src/
  pages/family/        asistente de inscripción, firma y revisión
  pages/group/         enlace, QR e inscripciones del grupo
  pages/admin/         grupos, usuarios, parámetros y registro
  components/          UI, visor de PDF y panel de firma
  lib/                 cliente de la API, sesión y carga de pdf.js
```

`shared/validation.ts` está duplicado en los dos repositorios para que las reglas (DNI/NIE, NSS, edades y ramas…) sean las mismas en la web y en la API. Si lo cambias, cámbialo en ambos; `sha256sum shared/validation.ts` debe coincidir.
