# Filamentos

App web para llevar el stock de filamento de impresión 3D (enfocada en Bambu Lab), en español de Chile.
Sin backend ni cuentas: todo vive en el `localStorage` de tu navegador, con respaldo opcional en un repositorio privado tuyo.

## Qué hace

- **Carretes**: cada carrete físico es un registro con color, material, peso inicial y precio por kilo.
  Al imprimir registras los gramos usados, la app los descuenta y guarda el historial.
- **Pesaje**: si pones el carrete en una pesa, anotas los gramos reales y la app corrige el restante
  (queda como un ajuste en el historial). El carrete se marca con un icono de pesa ⚖ que se atenúa
  cuando después registras impresiones y el número vuelve a ser estimado.
- **Impresiones**: el historial completo en una sola lista, con la fecha, el carrete, los gramos y el
  costo de cada impresión. Se puede buscar por nota o color, filtrar por período, material y tipo de
  registro, y ordenar por fecha, gramos o costo; arriba se ve el total gastado y el promedio.
- **Valor del stock**: cuánto dinero tienes en filamento, proporcional a lo que queda en cada carrete.
- **Mis colores**: paleta rápida con solo los colores que tienes, agrupando los carretes repetidos.
- **AMS**: hasta 4 unidades × 4 slots para saber qué carrete está cargado en cada posición.
- **Calculadora**: costo y precio de venta de una impresión (filamento, energía, desgaste, mano de obra,
  margen por fallos), con recargo o margen e IVA opcional.
- **Buscar, filtrar, ordenar y archivar** carretes; los sellados se marcan aparte.
- **Respaldo en la nube** (opcional): sincroniza PC y celular con un repositorio privado de GitHub. Se configura en
  el menú → «Respaldo en la nube», con un token limitado a ese repositorio que queda solo en cada navegador.
- **Backup**: exporta e importa un JSON con todo. También migra backups de la v1.

El catálogo Bambu Lab viene incluido como *referencia* para llenar rápido un carrete nuevo
(color, temperaturas, precio); no es inventario por sí mismo.

## Uso

Abre `index.html` en el navegador o visita la versión publicada en GitHub Pages.
Funciona sin conexión: React va vendorizado en `vendor/` y no hay llamadas a ningún servidor,
salvo a GitHub si activas el respaldo en la nube.

## Desarrollo

No hay npm, ni bundler, ni dependencias que instalar. El único paso extra es compilar el JSX:

```sh
./build.sh          # app.jsx  ->  app.js
```

- Edita **`app.jsx`** (todos los componentes) o `styles.css`, corre `./build.sh` y recarga.
- `app.js` es generado: no lo edites a mano, y commitéalo junto con `app.jsx`.
- `build.sh` tarda menos de un segundo y no necesita instalar nada: usa Babel sobre Node si lo tienes,
  y si no sobre el JavaScriptCore que ya trae macOS. Babel queda cacheado en `.build-cache/` (ignorado por git).
- Para probar, abre `index.html` directo (`file://`) o levanta `python3 -m http.server`.

## Archivos

| Archivo | Qué es |
| --- | --- |
| `index.html` | Shell de la página + catálogo Bambu Lab (`window.FILAMENT_DATA`) |
| `app.jsx` | Código fuente de la app (React + JSX) |
| `app.js` | Compilado de `app.jsx`; es lo que carga el navegador |
| `styles.css` | Estilos, con tokens de tema claro/oscuro |
| `vendor/` | React y ReactDOM (UMD) servidos desde el mismo origen |
| `build.sh` | Compilador JSX → JS |

## Stack

HTML + React 18 (UMD) + CSS vanilla. 100% estático, se publica tal cual en GitHub Pages.
