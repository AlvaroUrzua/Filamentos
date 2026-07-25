#!/bin/sh
# ============================================================
# Filamentos — compila app.jsx (JSX) a app.js (JS plano).
#
# No requiere npm ni instalar nada: usa Babel standalone sobre el
# motor JS que ya está en el sistema (Node si existe; si no, el
# JavaScriptCore que viene con macOS). Babel se descarga una sola
# vez a .build-cache/ (ignorado por git).
#
#   ./build.sh
#
# Hay que correrlo cada vez que se edita app.jsx: index.html carga
# app.js, no app.jsx.
# ============================================================
set -e
cd "$(dirname "$0")"

BABEL_VERSION="7.29.0"
CACHE=".build-cache"
BABEL="$CACHE/babel.min.js"
JSC="/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc"

if [ ! -f "$BABEL" ]; then
  mkdir -p "$CACHE"
  echo "Descargando Babel $BABEL_VERSION (solo la primera vez)…"
  curl -fsSL "https://unpkg.com/@babel/standalone@$BABEL_VERSION/babel.min.js" -o "$BABEL"
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# Driver: lee app.jsx, transforma el JSX y escribe el resultado por stdout.
cat > "$WORK/driver.js" <<'JS'
var SRC = "app.jsx";
var HEADER = "/* GENERADO por ./build.sh desde app.jsx — no editar a mano.\n" +
             "   Edita app.jsx y vuelve a correr ./build.sh. */\n";
var source = typeof readFile === "function"
  ? readFile(SRC)                                   // JavaScriptCore
  : require("fs").readFileSync(SRC, "utf8");        // Node
var out = Babel.transform(source, {
  presets: ["react"], filename: SRC, compact: false, comments: true,
}).code;
if (out.indexOf("React.createElement") === -1) {
  throw new Error("La salida no parece compilada; se aborta para no pisar app.js.");
}
if (typeof print === "function") print(HEADER + out);
else process.stdout.write(HEADER + out + "\n");
JS

if command -v node >/dev/null 2>&1; then
  node -e '
    global.Babel = require("./'"$CACHE"'/babel.min.js");
    require(process.argv[1]);
  ' "$WORK/driver.js" > "$WORK/app.js"
elif [ -x "$JSC" ]; then
  # JavaScriptCore no trae console ni timers, y Babel los espera.
  cat > "$WORK/shim.js" <<'JS'
globalThis.console = {
  log: print, debug: function () {}, info: function () {},
  warn: function () {}, error: function () {}, trace: function () {},
};
globalThis.setTimeout = function (f) { return f(); };
globalThis.clearTimeout = function () {};
JS
  "$JSC" "$WORK/shim.js" "$BABEL" "$WORK/driver.js" > "$WORK/app.js"
else
  echo "No encontré Node ni JavaScriptCore para compilar el JSX." >&2
  exit 1
fi

if ! grep -q "React.createElement" "$WORK/app.js"; then
  echo "El compilador no produjo salida válida; app.js queda intacto." >&2
  exit 1
fi

mv "$WORK/app.js" app.js
echo "app.js escrito ($(( $(wc -c < app.js) / 1024 )) KB)"
