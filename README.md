# Cierre Mes

Aplicación frontend en Angular 18 para la gestión de finanzas personales.

## Versión del software

- **Versión actual:** `1.0.0`
- **Dónde se consulta:** campo `version` en `package.json` (sincronizado con `package-lock.json`).
- Pendiente: mostrar la versión en la aplicación.

## Instalación

```bash
npm ci
```

## Configuración al arrancar

La configuración se lee en tiempo de ejecución al iniciar la aplicación (`APP_INITIALIZER`), nunca en tiempo de compilación:

- En despliegue por contenedor, `config.json` se genera al arrancar a partir de variables de entorno (por ejemplo, la URL base del backend).
- Una misma imagen sirve para `dev`, `stg` y `prod`.
- No incluyas valores de entorno, claves ni secretos en el repositorio ni en la imagen.

## Ejecución y compilación

- Desarrollo local: `npm start` (sirve en `http://localhost:4200/`).
- Compilación de producción: `npm run build` (genera los artefactos en `dist/`).

## Pruebas y verificación

- Pruebas unitarias (Karma / ChromeHeadless):
  ```bash
  npx ng test --watch=false --browsers=ChromeHeadless
  ```
- Lint:
  ```bash
  npx eslint .
  ```
- Verificación de tipos:
  ```bash
  npx tsc --noEmit -p tsconfig.app.json
  ```
