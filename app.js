/* GENERADO por ./build.sh desde app.jsx — no editar a mano.
   Edita app.jsx y vuelve a correr ./build.sh. */
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback
} = React;

/* ============================================================
   Constantes y datos
   ============================================================ */
const SPOOLS_KEY = "filamentos_v2_spools";
const SETTINGS_KEY = "filamentos_v2_settings";
const CALC_KEY = "filamentos_v2_calc";
const SYNC_KEY = "filamentos_v2_sync"; // conexión con la nube; fuera de los backups

const CATALOG = Array.isArray(window.FILAMENT_DATA) ? window.FILAMENT_DATA : [];
const CATALOG_BY_ID = new Map(CATALOG.map(f => [f.id, f]));
// Lo que ofrece el selector: sin las entradas `legacy` (solo existen para resolver backups v1).
const PICKER_CATALOG = CATALOG.filter(f => !f.legacy);
const SLOTS_PER_UNIT = 4;
const UNIT_LABELS = ["A", "B", "C", "D"];

// Un carrete "lleno" de referencia = 1 kg. El % de un carrete se calcula siempre
// contra esto (ej: 500 g = 50%), no contra el peso con que se creó.
const FULL_SPOOL_G = 1000;

// Umbral de "bajo": quedan menos de 150 g, sin importar el tamaño del carrete.
const LOW_G = 150;

// Tipo de entrada "pesaje": ajusta el restante al valor medido en la pesa.
// Las entradas sin `kind` son impresiones (el caso normal).
const WEIGH = "pesaje";

// Clave v2.0 que guardaba el orden por separado; ahora vive dentro de settings.
const LEGACY_SORT_KEY = "filamentos_v2_sort";
const THEME_COLORS = {
  dark: "#0f1512",
  light: "#f4f6f4"
};

// tare: lo que se resta de la lectura de la pesa al pesar un carrete. Cada ítem guarda en
// settings.tare sus gramos (`<key>G`) y si está marcado (`<key>`).
const TARE_ITEMS = [{
  key: "spool",
  label: "Restar carrete",
  g: 211,
  on: true
}, {
  key: "card",
  label: "Restar cartón",
  g: 27,
  on: true
}, {
  key: "bag",
  label: "Restar bolsa (clip + sílica)",
  g: 27,
  on: false
}];
const TARE_DEFAULTS = Object.fromEntries(TARE_ITEMS.flatMap(t => [[t.key + "G", t.g], [t.key, t.on]]));
const SETTINGS_DEFAULTS = {
  theme: "dark",
  amsUnits: 1,
  sort: "rem-desc",
  tare: TARE_DEFAULTS
};
const CALC_DEFAULTS = {
  pricePerKg: 16990,
  grams: 50,
  printHours: 2,
  printMinutes: 30,
  printerWatts: 150,
  kwhCost: 150,
  failureRatePct: 5,
  wearPerHour: 200,
  laborHours: 0,
  laborMinutes: 15,
  laborRate: 8000,
  postProcessing: 0,
  packaging: 500,
  marginPct: 60,
  marginMode: "markup",
  // "markup" = recargo sobre costo, "margin" = margen sobre precio
  ivaPct: 19,
  includeIva: false
};

// Color de acento por familia de material (para las etiquetas)
const MATERIAL_TINT = {
  PLA: "#3fa66a",
  "PLA-CF": "#2f7d52",
  PETG: "#3a8cd4",
  "PETG-HF": "#2f79c0",
  "PETG-CF": "#245e97",
  ABS: "#e0803a",
  "ABS-GF": "#b8622a",
  "ASA": "#c9662a",
  "ASA-CF": "#a8531f",
  TPU: "#b45fd4",
  PA: "#d4933a",
  "PA-CF": "#a86f1f",
  "PAHT-CF": "#8a5a15",
  "PA6-CF": "#9a6518",
  "PA6-GF": "#c08430",
  "PPA-CF": "#a3483f",
  "PPS-CF": "#7d4a6b",
  PC: "#6a6f9a",
  "PET-CF": "#556",
  Support: "#8a8f98"
};
const tintFor = m => MATERIAL_TINT[m] || "#8a8f98";

/* ============================================================
   Helpers
   ============================================================ */
let _uidCounter = 0;
function uid(prefix) {
  _uidCounter += 1;
  return `${prefix || "id"}-${Date.now().toString(36)}-${_uidCounter.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}
function formatCLP(n) {
  const v = Math.round(Number(n) || 0);
  return "$" + v.toLocaleString("es-CL");
}

// Igual que formatCLP pero con el signo delante ("−$456"), no pegado al número
// ("$-456"). Sólo los ajustes por pesaje pueden ser negativos.
function formatCLPSigned(n) {
  const v = Math.round(Number(n) || 0);
  return v < 0 ? "−" + formatCLP(-v) : formatCLP(v);
}

// Acepta números escritos como se escriben en Chile: "16.990" (miles) y "16,99" (decimal),
// además del formato plano "16990" y mezclas como "16.990,50".
function parseNum(str) {
  if (typeof str === "number") return isFinite(str) ? str : NaN;
  if (str == null) return NaN;
  let s = String(str).trim().replace(/\s/g, "").replace(/[^\d.,-]/g, "");
  if (!s) return NaN;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot !== -1 && lastComma !== -1) {
    // El separador que va más a la derecha es el decimal; el otro es de miles.
    const dec = lastDot > lastComma ? "." : ",";
    const thousands = dec === "." ? "," : ".";
    s = s.split(thousands).join("").replace(dec, ".");
  } else if (lastComma !== -1) {
    // En es-CL la coma es decimal, salvo que se repita (ahí es separador de miles).
    s = s.split(",").length > 2 ? s.split(",").join("") : s.replace(",", ".");
  } else if (lastDot !== -1) {
    // "16.990" son miles; "16.99" o "1.5" son decimales.
    if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.split(".").join("");
  }
  const n = parseFloat(s);
  return isFinite(n) ? n : NaN;
}
function roundG(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}
function formatG(n) {
  const v = roundG(n);
  return `${v.toLocaleString("es-CL", {
    maximumFractionDigits: 1
  })} g`;
}
function formatKg(g) {
  const kg = (Number(g) || 0) / 1000;
  return `${kg.toLocaleString("es-CL", {
    maximumFractionDigits: 2
  })} kg`;
}
function weightToGrams(w) {
  if (!w) return 1000;
  const m = String(w).match(/([\d.]+)\s*(kg|g)?/i);
  if (!m) return 1000;
  const n = parseFloat(m[1]);
  if (!isFinite(n)) return 1000;
  return (m[2] || "kg").toLowerCase() === "g" ? n : n * 1000;
}

// El catálogo guarda el precio del CARRETE (hay entradas de 500 g), no el precio por kilo.
// Normalizamos siempre a CLP/kg, que es lo que usa la app.
function catalogPricePerKg(f) {
  if (!f || f.priceCLP == null) return null;
  const g = weightToGrams(f.weight);
  if (!isFinite(g) || g <= 0) return Math.round(f.priceCLP);
  return Math.round(Number(f.priceCLP) * 1000 / g);
}
function todayISO() {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}
function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso.length <= 10 ? iso + "T00:00:00" : iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString("es-CL", {
    day: "2-digit",
    month: "short"
  });
}

// Un carrete: { id, colorName, hex, hex2, material, line, code, brand,
//               initialG, entries:[{id,date,grams,note,kind?,measuredG?}], amsSlot, sealed, archived, pricePerKg, createdAt }
// Una entrada con kind === WEIGH es un pesaje: `grams` es el ajuste (con signo) que
// hace calzar el restante con `measuredG`, los gramos leídos en la pesa.
function spoolUsed(sp) {
  return (sp.entries || []).reduce((s, e) => s + (Number(e.grams) || 0), 0);
}
function spoolRemaining(sp) {
  return Math.max(0, (Number(sp.initialG) || 0) - spoolUsed(sp));
}
function spoolPct(sp) {
  return Math.max(0, Math.min(100, spoolRemaining(sp) / FULL_SPOOL_G * 100));
}
// Valor del filamento restante = precio/kg proporcional a lo que queda (contra 1 kg).
// Null si el carrete no tiene precio cargado.
function spoolValue(sp) {
  const p = Number(sp.pricePerKg);
  if (!isFinite(p) || p <= 0) return null;
  return p * spoolRemaining(sp) / FULL_SPOOL_G;
}
function spoolIsLow(sp) {
  return spoolRemaining(sp) < LOW_G;
}
// Costo en filamento de N gramos usados de este carrete. Null si el carrete no tiene precio.
// Acepta gramos negativos: un pesaje puede devolver filamento que se creía gastado.
function gramsCost(sp, grams) {
  const p = Number(sp && sp.pricePerKg);
  const g = Number(grams);
  if (!isFinite(p) || p <= 0 || !isFinite(g)) return null;
  return p * g / 1000;
}
// Total gastado en el carrete (todos los usos registrados).
function spoolSpent(sp) {
  return gramsCost(sp, spoolUsed(sp));
}
function isWeigh(e) {
  return !!e && e.kind === WEIGH;
}
// Último pesaje del carrete: { date, measuredG, printsSince }, o null si nunca se pesó.
// printsSince = impresiones registradas después de pesar; si es > 0, el restante volvió
// a ser una estimación construida sobre la última medición.
function lastWeighing(sp) {
  const entries = sp && sp.entries || [];
  for (let i = entries.length - 1; i >= 0; i--) {
    if (isWeigh(entries[i])) {
      return {
        date: entries[i].date,
        measuredG: entries[i].measuredG,
        printsSince: entries.length - 1 - i
      };
    }
  }
  return null;
}

// Todas las entradas de todos los carretes, aplanadas para la vista Impresiones.
// Cada fila lleva su carrete y el costo ya calculado: { ...entry, spool, cost }.
function allEntries(spools) {
  const out = [];
  (spools || []).forEach(sp => {
    (sp.entries || []).forEach(e => out.push({
      ...e,
      spool: sp,
      cost: gramsCost(sp, e.grams)
    }));
  });
  return out;
}

// "2026-08-13" -> "Agosto 2026" (encabezado de grupo en el historial).
function monthLabel(iso) {
  const key = String(iso || "").slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(key)) return "Sin fecha";
  const d = new Date(key + "-01T00:00:00");
  if (isNaN(d)) return key;
  const s = d.toLocaleDateString("es-CL", {
    month: "long",
    year: "numeric"
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ============================================================
   Saneado de datos importados
   ============================================================ */
const SLOT_RE = /^[A-D][1-4]$/;
const HEX_RE = /^#[0-9a-f]{6}$/i;
function cleanHex(v, fallback) {
  const s = typeof v === "string" ? v.trim() : "";
  return HEX_RE.test(s) ? s : fallback;
}
// Hex escrito a mano: acepta "3fa66a", "#3FA66A" y la forma corta "#fff".
// Devuelve "#rrggbb", "" si está vacío, o null si no es un color.
function parseHex(v) {
  let s = String(v || "").trim().replace(/^#/, "");
  if (!s) return "";
  if (/^[0-9a-f]{3}$/i.test(s)) s = s.replace(/./g, "$&$&");
  return HEX_RE.test("#" + s) ? "#" + s : null;
}
function cleanStr(v, fallback = "") {
  return typeof v === "string" ? v.trim() : v == null ? fallback : String(v);
}
function cleanPositive(v, fallback) {
  const n = parseNum(v);
  return isFinite(n) && n > 0 ? n : fallback;
}

// Normaliza una lista de carretes venida de un backup: descarta basura, garantiza
// ids únicos, slots AMS válidos y sin repetir, y tipos correctos en cada campo.
function sanitizeSpools(list) {
  if (!Array.isArray(list)) return [];
  const ids = new Set();
  const slots = new Set();
  const out = [];
  list.forEach(raw => {
    if (!raw || typeof raw !== "object") return;
    let id = cleanStr(raw.id);
    if (!id || ids.has(id)) id = uid("spool");
    ids.add(id);
    const entryIds = new Set();
    const entries = (Array.isArray(raw.entries) ? raw.entries : []).filter(e => e && typeof e === "object").map(e => {
      let eid = cleanStr(e.id);
      if (!eid || entryIds.has(eid)) eid = uid("e");
      entryIds.add(eid);
      const grams = parseNum(e.grams);
      const g = isFinite(grams) ? grams : 0;
      const weigh = cleanStr(e.kind) === WEIGH;
      const measured = parseNum(e.measuredG);
      return {
        id: eid,
        date: cleanStr(e.date) || todayISO(),
        // Sólo un pesaje puede descontar gramos negativos (devolver filamento).
        grams: roundG(weigh ? g : Math.max(0, g)),
        note: cleanStr(e.note),
        ...(weigh ? {
          kind: WEIGH,
          measuredG: isFinite(measured) && measured >= 0 ? roundG(measured) : null
        } : {})
      };
    });
    let amsSlot = cleanStr(raw.amsSlot).toUpperCase();
    if (!SLOT_RE.test(amsSlot) || slots.has(amsSlot) || raw.archived) amsSlot = null;else slots.add(amsSlot);
    const price = parseNum(raw.pricePerKg);
    out.push({
      id,
      colorName: cleanStr(raw.colorName) || "Filamento",
      hex: cleanHex(raw.hex, "#888888"),
      hex2: cleanHex(raw.hex2, null),
      material: cleanStr(raw.material) || "PLA",
      line: cleanStr(raw.line),
      code: cleanStr(raw.code) || null,
      brand: cleanStr(raw.brand) || "Bambu Lab",
      initialG: roundG(cleanPositive(raw.initialG, FULL_SPOOL_G)),
      entries,
      amsSlot,
      sealed: !!raw.sealed,
      archived: !!raw.archived,
      pricePerKg: isFinite(price) && price > 0 ? price : null,
      createdAt: cleanStr(raw.createdAt) || new Date().toISOString()
    });
  });
  return out;
}
function useLocal(key, initial) {
  const [val, setVal] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw != null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(initial)) return Array.isArray(parsed) ? parsed : initial;
        if (initial && typeof initial === "object") return {
          ...initial,
          ...parsed
        };
        return parsed;
      }
    } catch (e) {}
    return initial;
  });
  // true si el último guardado falló (almacenamiento lleno o bloqueado): App lo avisa.
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      setFailed(false);
    } catch (e) {
      setFailed(true);
    }
  }, [key, val]);
  return [val, setVal, failed];
}
function sanitizeSettings(s) {
  const src = s && typeof s === "object" ? s : {};
  const units = Math.round(parseNum(src.amsUnits));
  return {
    ...SETTINGS_DEFAULTS,
    ...src,
    theme: src.theme === "light" ? "light" : "dark",
    amsUnits: isFinite(units) ? Math.max(1, Math.min(UNIT_LABELS.length, units)) : SETTINGS_DEFAULTS.amsUnits,
    sort: SORT_OPTIONS.some(o => o.id === src.sort) ? src.sort : SETTINGS_DEFAULTS.sort,
    tare: sanitizeTare(src.tare)
  };
}
function sanitizeTare(t) {
  const src = t && typeof t === "object" ? t : {};
  const grams = (v, def) => {
    const n = parseNum(v);
    return isFinite(n) && n >= 0 && n <= 5000 ? roundG(n) : def;
  };
  return Object.fromEntries(TARE_ITEMS.flatMap(({
    key,
    g,
    on
  }) => [[key + "G", grams(src[key + "G"], g)], [key, typeof src[key] === "boolean" ? src[key] : on]]));
}

/* ============================================================
   Iconos (SVG inline, trazo)
   ============================================================ */
const svg = (children, extra) => props => /*#__PURE__*/React.createElement("svg", _extends({
  viewBox: "0 0 24 24",
  width: "1em",
  height: "1em",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: "1.8",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": "true"
}, extra, props), children);
const Icon = {
  Plus: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M12 5v14M5 12h14"
  }))),
  X: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M6 6l12 12M18 6L6 18"
  }))),
  Spool: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("rect", {
    x: "3",
    y: "4",
    width: "4",
    height: "16",
    rx: "1"
  }), /*#__PURE__*/React.createElement("rect", {
    x: "17",
    y: "4",
    width: "4",
    height: "16",
    rx: "1"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M7 8h10M7 12h10M7 16h10"
  }))),
  Ams: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("rect", {
    x: "3",
    y: "5",
    width: "18",
    height: "14",
    rx: "2"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M9 5v14M15 5v14"
  }))),
  Calc: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("rect", {
    x: "5",
    y: "3",
    width: "14",
    height: "18",
    rx: "2"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M8 7h8M8 11h2M12 11h.01M16 11h.01M8 15h2M12 15h.01M16 15h.01M8 19h8"
  }))),
  Printer: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M6 9V3h12v6"
  }), /*#__PURE__*/React.createElement("rect", {
    x: "4",
    y: "9",
    width: "16",
    height: "8",
    rx: "2"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M8 17h8v4H8z"
  }))),
  Trash: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13"
  }))),
  Edit: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3z"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M13.5 6.5l3 3"
  }))),
  Archive: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("rect", {
    x: "3",
    y: "4",
    width: "18",
    height: "4",
    rx: "1"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"
  }))),
  Lock: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("rect", {
    x: "5",
    y: "11",
    width: "14",
    height: "9",
    rx: "2"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M8 11V8a4 4 0 0 1 8 0v3"
  }))),
  Sun: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "4"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"
  }))),
  Moon: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M21 12.8A8 8 0 1 1 11.2 3a6.5 6.5 0 0 0 9.8 9.8z"
  }))),
  Download: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M12 3v12M8 11l4 4 4-4M4 21h16"
  }))),
  Upload: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M12 21V9M8 13l4-4 4 4M4 3h16"
  }))),
  Cloud: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.2 3.9 3.9 0 0 1 17.5 18z"
  }))),
  Search: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("circle", {
    cx: "11",
    cy: "11",
    r: "7"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M21 21l-4-4"
  }))),
  Menu: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M4 7h16M4 12h16M4 17h16"
  }))),
  Alert: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M12 9v4M12 17h.01M10.3 3.9L2.4 18a1.8 1.8 0 0 0 1.6 2.7h16a1.8 1.8 0 0 0 1.6-2.7L13.7 3.9a1.8 1.8 0 0 0-3.4 0z"
  }))),
  Check: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M20 6L9 17l-5-5"
  }))),
  Scale: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M12 4v16M8 20h8M5 7l7-2 7 2"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M5 7l-3 6.5a3.2 3.2 0 0 0 6 0z"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M19 7l-3 6.5a3.2 3.2 0 0 0 6 0z"
  }))),
  Chevron: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M6 9l6 6 6-6"
  }))),
  Palette: svg(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M12 3a9 9 0 1 0 0 18c1 0 1.7-.8 1.7-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H16a5 5 0 0 0 5-5c0-3.9-4-7-9-7z"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "7.5",
    cy: "10.5",
    r: "1",
    fill: "currentColor",
    stroke: "none"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "12",
    cy: "7.5",
    r: "1",
    fill: "currentColor",
    stroke: "none"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "16.5",
    cy: "10.5",
    r: "1",
    fill: "currentColor",
    stroke: "none"
  })))
};

/* ============================================================
   UI reutilizable
   ============================================================ */
function Swatch({
  hex,
  hex2,
  size = 44,
  remaining = 100,
  title
}) {
  const bg = hex2 ? `linear-gradient(135deg, ${hex} 0 48%, ${hex2} 52% 100%)` : hex;
  const low = remaining < 15;
  return /*#__PURE__*/React.createElement("div", {
    className: "swatch",
    style: {
      width: size,
      height: size
    },
    title: title
  }, /*#__PURE__*/React.createElement("div", {
    className: "swatch-fill",
    style: {
      background: bg
    }
  }), /*#__PURE__*/React.createElement("svg", {
    className: "swatch-ring",
    viewBox: "0 0 36 36",
    style: {
      width: size,
      height: size
    }
  }, /*#__PURE__*/React.createElement("circle", {
    cx: "18",
    cy: "18",
    r: "16.5",
    className: "swatch-ring-bg"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "18",
    cy: "18",
    r: "16.5",
    className: "swatch-ring-fg" + (low ? " is-low" : ""),
    strokeDasharray: `${remaining / 100 * 103.7} 103.7`,
    transform: "rotate(-90 18 18)"
  })));
}
function Bar({
  pct,
  low
}) {
  return /*#__PURE__*/React.createElement("div", {
    className: "bar"
  }, /*#__PURE__*/React.createElement("div", {
    className: "bar-fill" + (low ? " is-low" : ""),
    style: {
      width: `${Math.max(2, pct)}%`
    }
  }));
}
function Field({
  label,
  hint,
  children
}) {
  return /*#__PURE__*/React.createElement("label", {
    className: "field"
  }, /*#__PURE__*/React.createElement("span", {
    className: "field-label"
  }, label), children, hint ? /*#__PURE__*/React.createElement("span", {
    className: "field-hint"
  }, hint) : null);
}
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function Modal({
  title,
  onClose,
  children,
  footer,
  wide
}) {
  const boxRef = useRef(null);
  const titleId = useMemo(() => uid("modal-title"), []);
  // onClose se recrea en cada render del padre; lo guardamos en un ref para que el
  // efecto de montaje corra una sola vez y no robe el foco mientras se escribe.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const box = boxRef.current;
    const prevFocus = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Respeta un autoFocus del contenido; si no hay, enfoca el primer control.
    if (box && !box.contains(document.activeElement)) {
      const first = box.querySelector(FOCUSABLE);
      if (first) first.focus();
    }
    const onKey = e => {
      if (e.key === "Escape") {
        closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !box) return;
      const items = Array.from(box.querySelectorAll(FOCUSABLE)).filter(el => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      if (prevFocus && typeof prevFocus.focus === "function") prevFocus.focus();
    };
  }, []);
  return /*#__PURE__*/React.createElement("div", {
    className: "overlay",
    onClick: onClose
  }, /*#__PURE__*/React.createElement("div", {
    ref: boxRef,
    className: "modal" + (wide ? " modal--wide" : ""),
    onClick: e => e.stopPropagation(),
    role: "dialog",
    "aria-modal": "true",
    "aria-labelledby": titleId
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal-head"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "modal-title",
    id: titleId
  }, title), /*#__PURE__*/React.createElement("button", {
    className: "icon-btn",
    onClick: onClose,
    "aria-label": "Cerrar"
  }, /*#__PURE__*/React.createElement(Icon.X, null))), /*#__PURE__*/React.createElement("div", {
    className: "modal-body"
  }, children), footer ? /*#__PURE__*/React.createElement("div", {
    className: "modal-foot"
  }, footer) : null));
}

/* ============================================================
   Nuevo / editar carrete
   ============================================================ */
function SpoolForm({
  spool,
  onSave,
  onClose
}) {
  const editing = !!spool;
  const [pick, setPick] = useState("");
  const [showList, setShowList] = useState(false);
  const [form, setForm] = useState(() => ({
    colorName: spool?.colorName || "",
    hex: spool?.hex || "#3fa66a",
    hex2: spool?.hex2 || "",
    material: spool?.material || "PLA",
    line: spool?.line || "",
    code: spool?.code || "",
    brand: spool?.brand || "Bambu Lab",
    initialG: spool ? String(spool.initialG) : "1000",
    // Al editar, un carrete sin precio se queda sin precio; el valor por defecto es sólo para los nuevos.
    pricePerKg: spool ? spool.pricePerKg != null ? String(spool.pricePerKg) : "" : "16990",
    sealed: spool ? !!spool.sealed : true
  }));
  const set = (k, v) => setForm(f => ({
    ...f,
    [k]: v
  }));
  const matches = useMemo(() => {
    // Cada palabra debe aparecer (en cualquier orden): "petg basic", "pure blanco", "10101".
    const words = pick.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return PICKER_CATALOG.slice(0, 40);
    return PICKER_CATALOG.filter(f => {
      const hay = (f.name + " " + f.family + " " + f.line + " " + (f.code || "")).toLowerCase();
      return words.every(w => hay.includes(w));
    }).slice(0, 40);
  }, [pick]);
  const applyCatalog = f => {
    setForm(prev => ({
      ...prev,
      colorName: f.name,
      hex: f.color,
      hex2: f.color2 || "",
      material: f.family,
      line: f.line || "",
      code: f.code || "",
      pricePerKg: f.priceCLP != null ? String(catalogPricePerKg(f)) : prev.pricePerKg,
      initialG: prev.initialG === "1000" ? String(weightToGrams(f.weight)) : prev.initialG
    }));
    setPick(f.name);
    setShowList(false);
  };
  const initG = parseNum(form.initialG);
  const hex = parseHex(form.hex);
  const hex2 = parseHex(form.hex2);
  const badHex = hex === null || hex2 === null;
  const valid = form.colorName.trim() && isFinite(initG) && initG > 0 && !badHex;
  const submit = e => {
    e.preventDefault();
    if (!valid) return;
    const price = parseNum(form.pricePerKg);
    const base = {
      colorName: form.colorName.trim(),
      hex: hex || "#888888",
      hex2: hex2 || null,
      material: form.material.trim() || "PLA",
      line: form.line.trim(),
      code: form.code.trim() || null,
      brand: form.brand.trim() || "Bambu Lab",
      initialG: roundG(initG),
      pricePerKg: isFinite(price) ? price : null,
      sealed: !!form.sealed
    };
    if (editing) {
      onSave({
        ...spool,
        ...base
      });
    } else {
      onSave({
        id: uid("spool"),
        ...base,
        entries: [],
        amsSlot: null,
        archived: false,
        createdAt: new Date().toISOString()
      });
    }
    onClose();
  };
  return /*#__PURE__*/React.createElement(Modal, {
    title: editing ? "Editar carrete" : "Nuevo carrete",
    onClose: onClose,
    footer: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("button", {
      type: "button",
      className: "btn btn-ghost",
      onClick: onClose
    }, "Cancelar"), /*#__PURE__*/React.createElement("button", {
      type: "submit",
      form: "spool-form",
      className: "btn btn-primary",
      disabled: !valid
    }, editing ? "Guardar" : "Agregar carrete"))
  }, /*#__PURE__*/React.createElement("form", {
    id: "spool-form",
    onSubmit: submit
  }, !editing && /*#__PURE__*/React.createElement("div", {
    className: "field picker"
  }, /*#__PURE__*/React.createElement("span", {
    className: "field-label"
  }, "Buscar en cat\xE1logo Bambu ", /*#__PURE__*/React.createElement("span", {
    className: "muted"
  }, "(opcional)")), /*#__PURE__*/React.createElement("div", {
    className: "picker-input"
  }, /*#__PURE__*/React.createElement(Icon.Search, {
    className: "picker-icon"
  }), /*#__PURE__*/React.createElement("input", {
    value: pick,
    placeholder: "Ej: Matte Black, PETG, 10101\u2026",
    onChange: e => {
      setPick(e.target.value);
      setShowList(true);
    },
    onFocus: () => setShowList(true)
  })), showList && /*#__PURE__*/React.createElement("div", {
    className: "picker-list"
  }, matches.length === 0 && /*#__PURE__*/React.createElement("div", {
    className: "picker-empty"
  }, "Sin coincidencias \u2014 escr\xEDbelo abajo a mano."), matches.map(f => /*#__PURE__*/React.createElement("button", {
    type: "button",
    key: f.id,
    className: "picker-item",
    onClick: () => applyCatalog(f)
  }, /*#__PURE__*/React.createElement("span", {
    className: "picker-sw",
    style: {
      background: f.color2 ? `linear-gradient(135deg, ${f.color} 0 50%, ${f.color2} 50% 100%)` : f.color
    }
  }), /*#__PURE__*/React.createElement("span", {
    className: "picker-name"
  }, f.name), /*#__PURE__*/React.createElement("span", {
    className: "picker-meta"
  }, f.family, " \xB7 ", f.line, f.code ? ` · ${f.code}` : ""))))), /*#__PURE__*/React.createElement("div", {
    className: "form-grid"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "Color / nombre"
  }, /*#__PURE__*/React.createElement("input", {
    value: form.colorName,
    onChange: e => set("colorName", e.target.value),
    placeholder: "Ej: Matte Black"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Material"
  }, /*#__PURE__*/React.createElement("input", {
    value: form.material,
    onChange: e => set("material", e.target.value),
    placeholder: "PLA, PETG, ABS\u2026",
    list: "mat-list"
  }), /*#__PURE__*/React.createElement("datalist", {
    id: "mat-list"
  }, ["PLA", "PETG", "PETG-HF", "ABS", "ASA", "TPU", "PA", "PC", "PLA-CF", "PETG-CF", "Support"].map(m => /*#__PURE__*/React.createElement("option", {
    key: m,
    value: m
  })))), /*#__PURE__*/React.createElement(Field, {
    label: "Color (hex)"
  }, /*#__PURE__*/React.createElement("div", {
    className: "color-row"
  }, /*#__PURE__*/React.createElement("input", {
    type: "color",
    value: hex || "#888888",
    onChange: e => set("hex", e.target.value)
  }), /*#__PURE__*/React.createElement("input", {
    value: form.hex,
    onChange: e => set("hex", e.target.value),
    className: "mono",
    "aria-invalid": hex === null
  }))), /*#__PURE__*/React.createElement(Field, {
    label: "2\xBA color",
    hint: "solo dual/m\xE1rmol"
  }, /*#__PURE__*/React.createElement("div", {
    className: "color-row"
  }, /*#__PURE__*/React.createElement("input", {
    type: "color",
    value: hex2 || "#888888",
    onChange: e => set("hex2", e.target.value)
  }), /*#__PURE__*/React.createElement("input", {
    value: form.hex2,
    onChange: e => set("hex2", e.target.value),
    className: "mono",
    placeholder: "\u2014",
    "aria-invalid": hex2 === null
  }))), /*#__PURE__*/React.createElement(Field, {
    label: "Peso inicial (g)",
    hint: "carrete Bambu = 1000 g"
  }, /*#__PURE__*/React.createElement("input", {
    value: form.initialG,
    onChange: e => set("initialG", e.target.value),
    inputMode: "decimal",
    className: "mono"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Precio por kg (CLP)",
    hint: "para la calculadora"
  }, /*#__PURE__*/React.createElement("input", {
    value: form.pricePerKg,
    onChange: e => set("pricePerKg", e.target.value),
    inputMode: "numeric",
    className: "mono"
  }))), badHex && /*#__PURE__*/React.createElement("p", {
    className: "warn"
  }, /*#__PURE__*/React.createElement(Icon.Alert, null), " ", hex === null ? "El color" : "El 2º color", " no es un hex v\xE1lido. Usa 6 d\xEDgitos, por ejemplo #3fa66a."), /*#__PURE__*/React.createElement("label", {
    className: "check"
  }, /*#__PURE__*/React.createElement("input", {
    type: "checkbox",
    checked: form.sealed,
    onChange: e => set("sealed", e.target.checked)
  }), /*#__PURE__*/React.createElement("span", null, "Carrete sellado (sin abrir)"))));
}

/* ============================================================
   Registrar impresión (descontar gramos)
   ============================================================ */
function LogPrintModal({
  spool,
  onSave,
  onClose
}) {
  const remaining = spoolRemaining(spool);
  const [grams, setGrams] = useState("");
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  const g = parseNum(grams);
  const over = isFinite(g) && g > remaining;
  const valid = isFinite(g) && g > 0;
  const cost = valid ? gramsCost(spool, g) : null;
  const submit = e => {
    e.preventDefault();
    if (!valid) return;
    const entry = {
      id: uid("e"),
      date,
      grams: roundG(g),
      note: note.trim()
    };
    onSave(spool.id, entry);
    onClose();
  };
  return /*#__PURE__*/React.createElement(Modal, {
    title: "Registrar impresi\xF3n",
    onClose: onClose,
    footer: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("button", {
      type: "button",
      className: "btn btn-ghost",
      onClick: onClose
    }, "Cancelar"), /*#__PURE__*/React.createElement("button", {
      type: "submit",
      form: "log-form",
      className: "btn btn-primary",
      disabled: !valid
    }, "Descontar"))
  }, /*#__PURE__*/React.createElement("div", {
    className: "log-head"
  }, /*#__PURE__*/React.createElement(Swatch, {
    hex: spool.hex,
    hex2: spool.hex2,
    size: 40,
    remaining: spoolPct(spool)
  }), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "log-name"
  }, spool.colorName), /*#__PURE__*/React.createElement("div", {
    className: "muted small"
  }, spool.material, spool.line ? ` · ${spool.line}` : "", " \xB7 quedan ", formatG(remaining)))), /*#__PURE__*/React.createElement("p", {
    className: "tip"
  }, /*#__PURE__*/React.createElement(Icon.Printer, null), " En Bambu Studio, al hacer ", /*#__PURE__*/React.createElement("b", null, "slice"), ", el panel muestra los gramos estimados. An\xF3talos aqu\xED."), /*#__PURE__*/React.createElement("form", {
    id: "log-form",
    onSubmit: submit
  }, /*#__PURE__*/React.createElement("div", {
    className: "form-grid"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "Gramos usados"
  }, /*#__PURE__*/React.createElement("input", {
    autoFocus: true,
    value: grams,
    onChange: e => setGrams(e.target.value),
    inputMode: "decimal",
    className: "mono",
    placeholder: "0"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Fecha"
  }, /*#__PURE__*/React.createElement("input", {
    type: "date",
    value: date,
    onChange: e => setDate(e.target.value)
  }))), /*#__PURE__*/React.createElement(Field, {
    label: "Nota (opcional)"
  }, /*#__PURE__*/React.createElement("input", {
    value: note,
    onChange: e => setNote(e.target.value),
    placeholder: "Ej: soporte para c\xE1mara"
  })), cost != null && /*#__PURE__*/React.createElement("p", {
    className: "cost-preview"
  }, "Costo del filamento: ", /*#__PURE__*/React.createElement("b", {
    className: "mono"
  }, formatCLP(cost)), " ", /*#__PURE__*/React.createElement("span", {
    className: "muted small"
  }, "(", formatG(roundG(g)), " a ", formatCLP(spool.pricePerKg), "/kg)")), over && /*#__PURE__*/React.createElement("p", {
    className: "warn"
  }, /*#__PURE__*/React.createElement(Icon.Alert, null), " Son m\xE1s gramos de los que quedan (", formatG(remaining), "). Se dejar\xE1 el carrete en 0 g."), /*#__PURE__*/React.createElement("div", {
    className: "quick-row"
  }, [5, 10, 25, 50, 100].map(q => /*#__PURE__*/React.createElement("button", {
    type: "button",
    key: q,
    className: "chip",
    onClick: () => setGrams(String(q))
  }, q, " g")))));
}

/* ============================================================
   Pesar carrete (ajustar el restante a lo medido en la pesa)
   ============================================================ */
function WeighModal({
  spool,
  tare,
  setTare,
  onSave,
  onClose
}) {
  const estimated = spoolRemaining(spool);
  const initial = Number(spool.initialG) || FULL_SPOOL_G;
  // Gramos registrados de más (usos por sobre el peso inicial). `estimated` los esconde al
  // recortar en 0, pero el ajuste tiene que devolverlos para que el restante calce con lo medido.
  const excess = roundG(Math.max(0, spoolUsed(spool) - (Number(spool.initialG) || 0)));
  const [grams, setGrams] = useState("");
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  // Los gramos de la tara se editan como texto (para permitir "21," a medio escribir) y se
  // guardan en settings.tare sólo cuando son un número válido, así quedan para la próxima vez.
  const [tareTxt, setTareTxt] = useState(() => Object.fromEntries(TARE_ITEMS.map(({
    key
  }) => [key, String(tare[key + "G"]).replace(".", ",")])));
  const editTare = (key, txt) => {
    setTareTxt(t => ({
      ...t,
      [key]: txt
    }));
    const n = parseNum(txt);
    if (isFinite(n) && n >= 0 && n <= 5000) setTare({
      ...tare,
      [key + "G"]: roundG(n)
    });
  };
  const tareG = roundG(TARE_ITEMS.reduce((sum, {
    key
  }) => sum + (tare[key] ? tare[key + "G"] : 0), 0));
  const reading = parseNum(grams);
  const hasReading = isFinite(reading) && reading >= 0;
  const net = hasReading ? roundG(reading - tareG) : null;
  const underTare = hasReading && net < 0;
  const valid = hasReading && !underTare;
  const measured = valid ? net : null;
  const delta = valid ? roundG(estimated - excess - measured) : null; // gramos a descontar (puede ser negativo)
  const over = valid && measured > initial;
  const cost = valid ? gramsCost(spool, delta) : null;
  const submit = e => {
    e.preventDefault();
    if (!valid) return;
    onSave(spool.id, {
      id: uid("e"),
      date,
      grams: delta,
      note: note.trim(),
      kind: WEIGH,
      measuredG: measured
    });
    onClose();
  };
  return /*#__PURE__*/React.createElement(Modal, {
    title: "Pesar carrete",
    onClose: onClose,
    footer: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("button", {
      type: "button",
      className: "btn btn-ghost",
      onClick: onClose
    }, "Cancelar"), /*#__PURE__*/React.createElement("button", {
      type: "submit",
      form: "weigh-form",
      className: "btn btn-primary",
      disabled: !valid
    }, "Guardar pesaje"))
  }, /*#__PURE__*/React.createElement("div", {
    className: "log-head"
  }, /*#__PURE__*/React.createElement(Swatch, {
    hex: spool.hex,
    hex2: spool.hex2,
    size: 40,
    remaining: spoolPct(spool)
  }), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "log-name"
  }, spool.colorName), /*#__PURE__*/React.createElement("div", {
    className: "muted small"
  }, spool.material, spool.line ? ` · ${spool.line}` : "", " \xB7 estimado ", formatG(estimated)))), /*#__PURE__*/React.createElement("p", {
    className: "tip"
  }, /*#__PURE__*/React.createElement(Icon.Scale, null), " Pon el carrete en la pesa y anota lo que marca. Marca lo que tiene puesto para que se reste y quede s\xF3lo el ", /*#__PURE__*/React.createElement("b", null, "filamento"), "."), /*#__PURE__*/React.createElement("form", {
    id: "weigh-form",
    onSubmit: submit
  }, /*#__PURE__*/React.createElement("div", {
    className: "form-grid"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "Lectura de la pesa (g)"
  }, /*#__PURE__*/React.createElement("input", {
    autoFocus: true,
    value: grams,
    onChange: e => setGrams(e.target.value),
    inputMode: "decimal",
    className: "mono",
    placeholder: "0"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Fecha"
  }, /*#__PURE__*/React.createElement("input", {
    type: "date",
    value: date,
    onChange: e => setDate(e.target.value)
  }))), /*#__PURE__*/React.createElement("div", {
    className: "tare"
  }, TARE_ITEMS.map(({
    key,
    label
  }) => /*#__PURE__*/React.createElement(React.Fragment, {
    key: key
  }, /*#__PURE__*/React.createElement("label", {
    className: "check"
  }, /*#__PURE__*/React.createElement("input", {
    type: "checkbox",
    checked: tare[key],
    onChange: e => setTare({
      ...tare,
      [key]: e.target.checked
    })
  }), label), /*#__PURE__*/React.createElement("span", {
    className: "tare-g"
  }, /*#__PURE__*/React.createElement("input", {
    value: tareTxt[key],
    onChange: e => editTare(key, e.target.value),
    disabled: !tare[key],
    inputMode: "decimal",
    className: "mono",
    "aria-label": `${label}: gramos`
  }), " g")))), /*#__PURE__*/React.createElement(Field, {
    label: "Nota (opcional)"
  }, /*#__PURE__*/React.createElement("input", {
    value: note,
    onChange: e => setNote(e.target.value),
    placeholder: "Ej: pesado con la pesa de cocina"
  })), underTare && /*#__PURE__*/React.createElement("p", {
    className: "warn"
  }, /*#__PURE__*/React.createElement(Icon.Alert, null), " La lectura (", formatG(reading), ") es menor que lo que se resta (", formatG(tareG), "). Revisa la lectura o desmarca lo que no tiene puesto."), valid && /*#__PURE__*/React.createElement("div", {
    className: "weigh-preview"
  }, tareG > 0 && /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "muted"
  }, "Lectura \u2212 tara"), " ", /*#__PURE__*/React.createElement("span", {
    className: "mono muted"
  }, formatG(reading), " \u2212 ", formatG(tareG))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "muted"
  }, "Filamento medido"), " ", /*#__PURE__*/React.createElement("b", {
    className: "mono"
  }, formatG(measured))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "muted"
  }, "Estimado ahora"), " ", /*#__PURE__*/React.createElement("b", {
    className: "mono"
  }, formatG(estimated))), /*#__PURE__*/React.createElement("div", {
    className: "weigh-delta"
  }, /*#__PURE__*/React.createElement("span", {
    className: "muted"
  }, "Ajuste"), " ", /*#__PURE__*/React.createElement("b", {
    className: "mono"
  }, delta === 0 ? "sin cambios" : `${delta > 0 ? "−" : "+"}${formatG(Math.abs(delta))}`), cost != null && delta !== 0 && /*#__PURE__*/React.createElement("span", {
    className: "muted small"
  }, " (", formatCLPSigned(-cost), " en valor)")), excess > 0 && /*#__PURE__*/React.createElement("div", {
    className: "muted small"
  }, "Incluye ", formatG(excess), " que estaban registrados de m\xE1s.")), over && /*#__PURE__*/React.createElement("p", {
    className: "warn"
  }, /*#__PURE__*/React.createElement(Icon.Alert, null), " Mediste m\xE1s que el peso inicial del carrete (", formatG(initial), "). Si el carrete tra\xEDa m\xE1s filamento, corrige el peso inicial en \xABEditar\xBB.")));
}

/* ============================================================
   Tarjeta de carrete
   ============================================================ */
function SpoolCard({
  spool,
  onLog,
  onWeigh,
  onEdit,
  onArchive,
  onDelete,
  onToggleSeal,
  onRemoveEntry
}) {
  const [open, setOpen] = useState(false);
  const rem = spoolRemaining(spool);
  const pct = spoolPct(spool);
  const value = spoolValue(spool);
  const low = spoolIsLow(spool);
  const used = spoolUsed(spool);
  const spent = spoolSpent(spool);
  const entries = (spool.entries || []).slice().reverse();
  const weighed = lastWeighing(spool);
  const anyWeigh = entries.some(isWeigh);
  return /*#__PURE__*/React.createElement("div", {
    className: "card" + (spool.archived ? " card--archived" : "")
  }, /*#__PURE__*/React.createElement("div", {
    className: "card-main"
  }, /*#__PURE__*/React.createElement(Swatch, {
    hex: spool.hex,
    hex2: spool.hex2,
    size: 52,
    remaining: pct,
    title: spool.colorName
  }), /*#__PURE__*/React.createElement("div", {
    className: "card-info"
  }, /*#__PURE__*/React.createElement("div", {
    className: "card-top"
  }, /*#__PURE__*/React.createElement("span", {
    className: "card-name"
  }, spool.colorName), spool.amsSlot && /*#__PURE__*/React.createElement("span", {
    className: "badge badge--ams"
  }, spool.amsSlot), spool.sealed && /*#__PURE__*/React.createElement("span", {
    className: "badge badge--seal"
  }, /*#__PURE__*/React.createElement(Icon.Lock, null), " Sellado"), weighed && /*#__PURE__*/React.createElement("span", {
    className: "badge badge--weigh" + (weighed.printsSince ? " is-stale" : ""),
    title: weighed.printsSince ? `Pesado el ${fmtDate(weighed.date)}; después se registraron ${weighed.printsSince} impresión(es), así que el restante vuelve a ser estimado` : `Pesado en pesa el ${fmtDate(weighed.date)}: cantidad real, no estimada`
  }, /*#__PURE__*/React.createElement(Icon.Scale, null), " Pesado ", fmtDate(weighed.date), weighed.printsSince ? ` +${weighed.printsSince}` : ""), low && !spool.archived && /*#__PURE__*/React.createElement("span", {
    className: "badge badge--low"
  }, /*#__PURE__*/React.createElement(Icon.Alert, null), " Bajo")), /*#__PURE__*/React.createElement("div", {
    className: "card-sub"
  }, /*#__PURE__*/React.createElement("span", {
    className: "tag",
    style: {
      "--tint": tintFor(spool.material)
    }
  }, spool.material), spool.line && /*#__PURE__*/React.createElement("span", {
    className: "muted"
  }, spool.line), spool.brand && spool.brand !== "Bambu Lab" && /*#__PURE__*/React.createElement("span", {
    className: "muted"
  }, "\xB7 ", spool.brand)), /*#__PURE__*/React.createElement(Bar, {
    pct: pct,
    low: low
  }), /*#__PURE__*/React.createElement("div", {
    className: "card-figs"
  }, /*#__PURE__*/React.createElement("b", null, formatG(rem)), /*#__PURE__*/React.createElement("span", {
    className: "muted"
  }, "/ ", formatKg(FULL_SPOOL_G), " \xB7 ", Math.round(pct), "%"), value != null && /*#__PURE__*/React.createElement("span", {
    className: "card-value",
    title: "Valor del filamento restante"
  }, formatCLP(value))))), /*#__PURE__*/React.createElement("div", {
    className: "card-actions"
  }, /*#__PURE__*/React.createElement("button", {
    className: "btn btn-sm btn-primary",
    onClick: () => onLog(spool),
    disabled: spool.archived
  }, /*#__PURE__*/React.createElement(Icon.Printer, null), " Impresi\xF3n"), /*#__PURE__*/React.createElement("button", {
    className: "btn btn-sm btn-ghost",
    onClick: () => onWeigh(spool),
    disabled: spool.archived,
    title: "Ajustar el restante a lo que marca la pesa"
  }, /*#__PURE__*/React.createElement(Icon.Scale, null), " Pesar"), entries.length > 0 && /*#__PURE__*/React.createElement("button", {
    className: "btn btn-sm btn-ghost",
    onClick: () => setOpen(o => !o)
  }, entries.length, " ", anyWeigh ? "registros" : "usos", " ", /*#__PURE__*/React.createElement(Icon.Chevron, {
    style: {
      transform: open ? "rotate(180deg)" : "none"
    }
  })), /*#__PURE__*/React.createElement("div", {
    className: "card-actions-right"
  }, /*#__PURE__*/React.createElement("button", {
    className: "icon-btn",
    title: spool.sealed ? "Marcar abierto" : "Marcar sellado",
    onClick: () => onToggleSeal(spool.id)
  }, /*#__PURE__*/React.createElement(Icon.Lock, null)), /*#__PURE__*/React.createElement("button", {
    className: "icon-btn",
    title: "Editar",
    onClick: () => onEdit(spool)
  }, /*#__PURE__*/React.createElement(Icon.Edit, null)), /*#__PURE__*/React.createElement("button", {
    className: "icon-btn",
    title: spool.archived ? "Restaurar" : "Archivar",
    onClick: () => onArchive(spool.id)
  }, /*#__PURE__*/React.createElement(Icon.Archive, null)), /*#__PURE__*/React.createElement("button", {
    className: "icon-btn icon-btn--danger",
    title: "Eliminar",
    onClick: () => onDelete(spool)
  }, /*#__PURE__*/React.createElement(Icon.Trash, null)))), open && /*#__PURE__*/React.createElement("div", {
    className: "entries"
  }, entries.map(e => {
    const cost = gramsCost(spool, e.grams);
    const weigh = isWeigh(e);
    return /*#__PURE__*/React.createElement("div", {
      key: e.id,
      className: "entry" + (weigh ? " entry--weigh" : "")
    }, /*#__PURE__*/React.createElement("span", {
      className: "entry-date"
    }, fmtDate(e.date)), /*#__PURE__*/React.createElement("span", {
      className: "entry-g mono"
    }, formatG(e.grams)), /*#__PURE__*/React.createElement("span", {
      className: "entry-cost mono",
      title: weigh ? "Ajuste de valor por el pesaje" : "Costo del filamento usado"
    }, cost != null ? formatCLPSigned(cost) : "—"), /*#__PURE__*/React.createElement("span", {
      className: "entry-note muted"
    }, weigh ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Icon.Scale, null), " Pesaje", e.measuredG != null ? `: ${formatG(e.measuredG)}` : "", e.note ? ` · ${e.note}` : "") : e.note || ""), /*#__PURE__*/React.createElement("button", {
      className: "icon-btn icon-btn--sm",
      title: "Quitar",
      onClick: () => onRemoveEntry(spool.id, e.id)
    }, /*#__PURE__*/React.createElement(Icon.X, null)));
  }), /*#__PURE__*/React.createElement("div", {
    className: "entry entry--total"
  }, /*#__PURE__*/React.createElement("span", {
    className: "entry-date"
  }, "Total"), /*#__PURE__*/React.createElement("span", {
    className: "entry-g mono"
  }, formatG(used)), /*#__PURE__*/React.createElement("span", {
    className: "entry-cost mono"
  }, spent != null ? formatCLPSigned(spent) : "—"), /*#__PURE__*/React.createElement("span", null), /*#__PURE__*/React.createElement("span", null))));
}

/* ============================================================
   Vista: Carretes
   ============================================================ */
const SORT_OPTIONS = [{
  id: "rem-desc",
  label: "Más restante"
}, {
  id: "rem-asc",
  label: "Menos restante"
}, {
  id: "material",
  label: "Material"
}, {
  id: "name",
  label: "Nombre (A–Z)"
}, {
  id: "recent",
  label: "Más reciente"
}];
function sortSpools(list, sort) {
  const arr = list.slice();
  switch (sort) {
    case "rem-asc":
      return arr.sort((a, b) => spoolRemaining(a) - spoolRemaining(b));
    case "material":
      return arr.sort((a, b) => (a.material || "").localeCompare(b.material || "", "es") || spoolRemaining(b) - spoolRemaining(a));
    case "name":
      return arr.sort((a, b) => (a.colorName || "").localeCompare(b.colorName || "", "es"));
    case "recent":
      return arr.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    case "rem-desc":
    default:
      return arr.sort((a, b) => spoolRemaining(b) - spoolRemaining(a));
  }
}
function CarretesView({
  spools,
  actions,
  query,
  setQuery,
  sort,
  setSort
}) {
  const [material, setMaterial] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const active = useMemo(() => spools.filter(s => !s.archived), [spools]);
  // La fuente cambia según se vean activos o archivados; el filtro de material
  // se arma sobre esa misma fuente para que nunca ofrezca opciones vacías.
  const source = useMemo(() => showArchived ? spools.filter(s => s.archived) : active, [spools, active, showArchived]);
  const materials = useMemo(() => Array.from(new Set(source.map(s => s.material))).sort(), [source]);
  const totalRemaining = active.reduce((s, x) => s + spoolRemaining(x), 0);
  const totalValue = active.reduce((s, x) => s + (spoolValue(x) || 0), 0);
  const inAms = active.filter(s => s.amsSlot).length;
  const lowCount = active.filter(spoolIsLow).length;
  const toggleArchived = () => {
    setShowArchived(v => !v);
    setMaterial(""); // el material elegido puede no existir en la otra lista
  };
  const visible = useMemo(() => {
    const needle = (query || "").trim().toLowerCase();
    const filtered = source.filter(s => !material || s.material === material).filter(s => !needle || (s.colorName + " " + s.material + " " + s.line).toLowerCase().includes(needle));
    return sortSpools(filtered, sort);
  }, [source, query, material, sort]);
  return /*#__PURE__*/React.createElement("div", {
    className: "view"
  }, /*#__PURE__*/React.createElement("div", {
    className: "stats"
  }, /*#__PURE__*/React.createElement("div", {
    className: "stat"
  }, /*#__PURE__*/React.createElement("span", {
    className: "stat-num"
  }, active.length), /*#__PURE__*/React.createElement("span", {
    className: "stat-label"
  }, "carretes")), /*#__PURE__*/React.createElement("div", {
    className: "stat"
  }, /*#__PURE__*/React.createElement("span", {
    className: "stat-num"
  }, formatKg(totalRemaining)), /*#__PURE__*/React.createElement("span", {
    className: "stat-label"
  }, "restante")), /*#__PURE__*/React.createElement("div", {
    className: "stat"
  }, /*#__PURE__*/React.createElement("span", {
    className: "stat-num"
  }, formatCLP(totalValue)), /*#__PURE__*/React.createElement("span", {
    className: "stat-label"
  }, "en filamento")), /*#__PURE__*/React.createElement("div", {
    className: "stat"
  }, /*#__PURE__*/React.createElement("span", {
    className: "stat-num"
  }, inAms), /*#__PURE__*/React.createElement("span", {
    className: "stat-label"
  }, "en AMS")), /*#__PURE__*/React.createElement("div", {
    className: "stat" + (lowCount ? " stat--warn" : "")
  }, /*#__PURE__*/React.createElement("span", {
    className: "stat-num"
  }, lowCount), /*#__PURE__*/React.createElement("span", {
    className: "stat-label"
  }, "bajos"))), /*#__PURE__*/React.createElement("div", {
    className: "toolbar"
  }, /*#__PURE__*/React.createElement("div", {
    className: "search"
  }, /*#__PURE__*/React.createElement(Icon.Search, null), /*#__PURE__*/React.createElement("input", {
    value: query,
    onChange: e => setQuery(e.target.value),
    placeholder: "Buscar color o material\u2026"
  }), query ? /*#__PURE__*/React.createElement("button", {
    className: "icon-btn icon-btn--sm",
    title: "Limpiar",
    onClick: () => setQuery("")
  }, /*#__PURE__*/React.createElement(Icon.X, null)) : null), /*#__PURE__*/React.createElement("select", {
    value: material,
    onChange: e => setMaterial(e.target.value),
    title: "Filtrar por material"
  }, /*#__PURE__*/React.createElement("option", {
    value: ""
  }, "Todos los materiales"), materials.map(m => /*#__PURE__*/React.createElement("option", {
    key: m,
    value: m
  }, m))), /*#__PURE__*/React.createElement("select", {
    value: sort,
    onChange: e => setSort(e.target.value),
    title: "Ordenar por"
  }, SORT_OPTIONS.map(o => /*#__PURE__*/React.createElement("option", {
    key: o.id,
    value: o.id
  }, "Orden: ", o.label))), /*#__PURE__*/React.createElement("button", {
    className: "btn btn-ghost" + (showArchived ? " is-on" : ""),
    onClick: toggleArchived
  }, /*#__PURE__*/React.createElement(Icon.Archive, null), " ", showArchived ? "Ver activos" : "Archivados")), visible.length === 0 ? /*#__PURE__*/React.createElement("div", {
    className: "empty"
  }, /*#__PURE__*/React.createElement(Icon.Spool, null), /*#__PURE__*/React.createElement("p", null, source.length > 0 ? "Ningún carrete coincide con la búsqueda o el filtro." : showArchived ? "No hay carretes archivados." : "Sin carretes todavía."), source.length > 0 && /*#__PURE__*/React.createElement("button", {
    className: "btn btn-ghost",
    onClick: () => {
      setQuery("");
      setMaterial("");
    }
  }, /*#__PURE__*/React.createElement(Icon.X, null), " Limpiar filtros"), source.length === 0 && !showArchived && /*#__PURE__*/React.createElement("button", {
    className: "btn btn-primary",
    onClick: actions.newSpool
  }, /*#__PURE__*/React.createElement(Icon.Plus, null), " Agregar carrete")) : /*#__PURE__*/React.createElement("div", {
    className: "cards"
  }, visible.map(s => /*#__PURE__*/React.createElement(SpoolCard, {
    key: s.id,
    spool: s,
    onLog: actions.log,
    onWeigh: actions.weigh,
    onEdit: actions.edit,
    onArchive: actions.archive,
    onDelete: actions.remove,
    onToggleSeal: actions.toggleSeal,
    onRemoveEntry: actions.removeEntry
  }))));
}

/* ============================================================
   Vista: Impresiones (historial global de registros)
   ============================================================ */
const PERIOD_OPTIONS = [{
  id: "todo",
  label: "Todo el historial"
}, {
  id: "30d",
  label: "Últimos 30 días"
}, {
  id: "mes",
  label: "Este mes"
}, {
  id: "mes-1",
  label: "Mes pasado"
}, {
  id: "anio",
  label: "Este año"
}];
// Rango [from, to] en ISO para comparar las fechas como texto. null = sin filtro.
function periodRange(period) {
  const today = todayISO();
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const pad = n => String(n).padStart(2, "0");
  switch (period) {
    case "30d":
      {
        const d = new Date(today + "T00:00:00");
        d.setDate(d.getDate() - 29);
        return {
          from: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
          to: today
        };
      }
    case "mes":
      return {
        from: `${year}-${pad(month)}-01`,
        to: `${year}-${pad(month)}-31`
      };
    case "mes-1":
      {
        const y = month === 1 ? year - 1 : year;
        const m = month === 1 ? 12 : month - 1;
        return {
          from: `${y}-${pad(m)}-01`,
          to: `${y}-${pad(m)}-31`
        };
      }
    case "anio":
      return {
        from: `${year}-01-01`,
        to: `${year}-12-31`
      };
    default:
      return null;
  }
}
const HIST_SORT_OPTIONS = [{
  id: "date-desc",
  label: "Más reciente"
}, {
  id: "date-asc",
  label: "Más antigua"
}, {
  id: "g-desc",
  label: "Más gramos"
}, {
  id: "cost-desc",
  label: "Más caro"
}];
function sortEntryRows(list, sort) {
  const arr = list.slice();
  switch (sort) {
    case "date-asc":
      return arr.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    case "g-desc":
      return arr.sort((a, b) => Math.abs(b.grams) - Math.abs(a.grams));
    case "cost-desc":
      return arr.sort((a, b) => Math.abs(b.cost || 0) - Math.abs(a.cost || 0));
    case "date-desc":
    default:
      return arr.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }
}
function ImpresionesView({
  spools,
  onRemoveEntry,
  onPickColor
}) {
  const [query, setQuery] = useState("");
  const [material, setMaterial] = useState("");
  const [period, setPeriod] = useState("todo");
  const [kind, setKind] = useState("prints"); // prints | all | weigh
  const [sort, setSort] = useState("date-desc");

  // Incluye carretes archivados a propósito: una impresión pasada sigue contando
  // aunque el carrete ya se haya terminado y archivado.
  const all = useMemo(() => allEntries(spools), [spools]);
  const materials = useMemo(() => Array.from(new Set(all.map(r => r.spool.material))).sort(), [all]);
  const rows = useMemo(() => {
    const range = periodRange(period);
    const needle = query.trim().toLowerCase();
    let list = all;
    if (kind === "prints") list = list.filter(r => !isWeigh(r));else if (kind === "weigh") list = list.filter(isWeigh);
    if (material) list = list.filter(r => r.spool.material === material);
    if (range) list = list.filter(r => r.date >= range.from && r.date <= range.to);
    if (needle) {
      list = list.filter(r => `${r.note} ${r.spool.colorName} ${r.spool.material} ${r.spool.line}`.toLowerCase().includes(needle));
    }
    return sortEntryRows(list, sort);
  }, [all, query, material, period, kind, sort]);
  const totalG = rows.reduce((s, r) => s + (Number(r.grams) || 0), 0);
  const totalCost = rows.reduce((s, r) => s + (r.cost || 0), 0);
  const noPrice = rows.filter(r => r.cost == null).length;
  const avgCost = rows.length - noPrice > 0 ? totalCost / (rows.length - noPrice) : null;
  const grouped = sort === "date-desc" || sort === "date-asc";
  let lastMonth = null;
  return /*#__PURE__*/React.createElement("div", {
    className: "view"
  }, /*#__PURE__*/React.createElement("div", {
    className: "stats"
  }, /*#__PURE__*/React.createElement("div", {
    className: "stat"
  }, /*#__PURE__*/React.createElement("span", {
    className: "stat-num"
  }, rows.length), /*#__PURE__*/React.createElement("span", {
    className: "stat-label"
  }, kind === "weigh" ? "pesajes" : "registros")), /*#__PURE__*/React.createElement("div", {
    className: "stat"
  }, /*#__PURE__*/React.createElement("span", {
    className: "stat-num"
  }, formatKg(totalG)), /*#__PURE__*/React.createElement("span", {
    className: "stat-label"
  }, "filamento")), /*#__PURE__*/React.createElement("div", {
    className: "stat"
  }, /*#__PURE__*/React.createElement("span", {
    className: "stat-num"
  }, formatCLP(totalCost)), /*#__PURE__*/React.createElement("span", {
    className: "stat-label"
  }, "costo total")), /*#__PURE__*/React.createElement("div", {
    className: "stat"
  }, /*#__PURE__*/React.createElement("span", {
    className: "stat-num"
  }, avgCost != null ? formatCLP(avgCost) : "—"), /*#__PURE__*/React.createElement("span", {
    className: "stat-label"
  }, "promedio"))), /*#__PURE__*/React.createElement("div", {
    className: "toolbar"
  }, /*#__PURE__*/React.createElement("div", {
    className: "search"
  }, /*#__PURE__*/React.createElement(Icon.Search, null), /*#__PURE__*/React.createElement("input", {
    value: query,
    onChange: e => setQuery(e.target.value),
    placeholder: "Buscar por nota, color o material\u2026"
  }), query ? /*#__PURE__*/React.createElement("button", {
    className: "icon-btn icon-btn--sm",
    title: "Limpiar",
    onClick: () => setQuery("")
  }, /*#__PURE__*/React.createElement(Icon.X, null)) : null), /*#__PURE__*/React.createElement("select", {
    value: period,
    onChange: e => setPeriod(e.target.value),
    title: "Per\xEDodo"
  }, PERIOD_OPTIONS.map(o => /*#__PURE__*/React.createElement("option", {
    key: o.id,
    value: o.id
  }, o.label))), /*#__PURE__*/React.createElement("select", {
    value: material,
    onChange: e => setMaterial(e.target.value),
    title: "Filtrar por material"
  }, /*#__PURE__*/React.createElement("option", {
    value: ""
  }, "Todos los materiales"), materials.map(m => /*#__PURE__*/React.createElement("option", {
    key: m,
    value: m
  }, m))), /*#__PURE__*/React.createElement("select", {
    value: kind,
    onChange: e => setKind(e.target.value),
    title: "Tipo de registro"
  }, /*#__PURE__*/React.createElement("option", {
    value: "prints"
  }, "Solo impresiones"), /*#__PURE__*/React.createElement("option", {
    value: "all"
  }, "Impresiones y pesajes"), /*#__PURE__*/React.createElement("option", {
    value: "weigh"
  }, "Solo pesajes")), /*#__PURE__*/React.createElement("select", {
    value: sort,
    onChange: e => setSort(e.target.value),
    title: "Ordenar por"
  }, HIST_SORT_OPTIONS.map(o => /*#__PURE__*/React.createElement("option", {
    key: o.id,
    value: o.id
  }, "Orden: ", o.label)))), rows.length === 0 ? /*#__PURE__*/React.createElement("div", {
    className: "empty"
  }, /*#__PURE__*/React.createElement(Icon.Printer, null), /*#__PURE__*/React.createElement("p", null, all.length === 0 ? "Todavía no registras impresiones. Usa «Impresión» en un carrete." : "Ningún registro coincide con estos filtros.")) : /*#__PURE__*/React.createElement("div", {
    className: "hist"
  }, rows.map(r => {
    const weigh = isWeigh(r);
    const month = monthLabel(r.date);
    const header = grouped && month !== lastMonth ? month : null;
    if (header) lastMonth = month;
    return /*#__PURE__*/React.createElement(React.Fragment, {
      key: r.spool.id + "/" + r.id
    }, header && /*#__PURE__*/React.createElement("div", {
      className: "hist-month"
    }, header), /*#__PURE__*/React.createElement("div", {
      className: "prow" + (weigh ? " prow--weigh" : "")
    }, /*#__PURE__*/React.createElement("span", {
      className: "prow-date"
    }, fmtDate(r.date)), /*#__PURE__*/React.createElement(Swatch, {
      hex: r.spool.hex,
      hex2: r.spool.hex2,
      size: 30,
      remaining: spoolPct(r.spool),
      title: r.spool.colorName
    }), /*#__PURE__*/React.createElement("button", {
      className: "prow-spool",
      title: `Ver carretes ${r.spool.colorName}`,
      onClick: () => onPickColor(r.spool.colorName)
    }, /*#__PURE__*/React.createElement("span", {
      className: "prow-name"
    }, r.spool.colorName), /*#__PURE__*/React.createElement("span", {
      className: "tag",
      style: {
        "--tint": tintFor(r.spool.material)
      }
    }, r.spool.material), r.spool.archived && /*#__PURE__*/React.createElement("span", {
      className: "muted small"
    }, "archivado")), /*#__PURE__*/React.createElement("span", {
      className: "prow-note muted",
      "data-date": fmtDate(r.date)
    }, weigh ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Icon.Scale, null), " Pesaje", r.measuredG != null ? `: ${formatG(r.measuredG)}` : "", r.note ? ` · ${r.note}` : "") : r.note || /*#__PURE__*/React.createElement("span", {
      className: "prow-nonote"
    }, "sin nota")), /*#__PURE__*/React.createElement("span", {
      className: "prow-g mono"
    }, formatG(r.grams)), /*#__PURE__*/React.createElement("span", {
      className: "prow-cost mono",
      title: r.cost == null ? "El carrete no tiene precio cargado" : "Costo del filamento"
    }, r.cost != null ? formatCLPSigned(r.cost) : "—"), /*#__PURE__*/React.createElement("button", {
      className: "icon-btn icon-btn--sm",
      title: "Quitar registro",
      onClick: () => onRemoveEntry(r.spool.id, r.id)
    }, /*#__PURE__*/React.createElement(Icon.X, null))));
  })), noPrice > 0 && /*#__PURE__*/React.createElement("p", {
    className: "muted small"
  }, noPrice, " registro(s) sin costo: su carrete no tiene precio por kilo cargado."));
}

/* ============================================================
   Vista: AMS
   ============================================================ */
function AMSView({
  spools,
  settings,
  setSettings,
  onAssign
}) {
  const units = Math.max(1, Math.min(4, settings.amsUnits || 1));
  const bySlot = useMemo(() => {
    const m = new Map();
    spools.forEach(s => {
      if (s.amsSlot && !s.archived) m.set(s.amsSlot, s);
    });
    return m;
  }, [spools]);
  const setUnits = n => setSettings(s => ({
    ...s,
    amsUnits: n
  }));
  return /*#__PURE__*/React.createElement("div", {
    className: "view"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ams-head"
  }, /*#__PURE__*/React.createElement("p", {
    className: "muted"
  }, "Asigna cada carrete a un slot de tu AMS para saber qu\xE9 tienes cargado."), /*#__PURE__*/React.createElement("label", {
    className: "ams-units"
  }, "Unidades AMS:", /*#__PURE__*/React.createElement("select", {
    value: units,
    onChange: e => setUnits(Number(e.target.value))
  }, [1, 2, 3, 4].map(n => /*#__PURE__*/React.createElement("option", {
    key: n,
    value: n
  }, n))))), UNIT_LABELS.slice(0, units).map(u => /*#__PURE__*/React.createElement("div", {
    key: u,
    className: "ams-unit"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ams-unit-title"
  }, "AMS ", u), /*#__PURE__*/React.createElement("div", {
    className: "ams-slots"
  }, Array.from({
    length: SLOTS_PER_UNIT
  }, (_, i) => {
    const slot = `${u}${i + 1}`;
    const sp = bySlot.get(slot);
    return /*#__PURE__*/React.createElement("button", {
      key: slot,
      className: "ams-slot" + (sp ? " is-filled" : ""),
      onClick: () => onAssign(slot)
    }, /*#__PURE__*/React.createElement("span", {
      className: "ams-slot-id"
    }, slot), sp ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Swatch, {
      hex: sp.hex,
      hex2: sp.hex2,
      size: 40,
      remaining: spoolPct(sp)
    }), /*#__PURE__*/React.createElement("span", {
      className: "ams-slot-name"
    }, sp.colorName), /*#__PURE__*/React.createElement("span", {
      className: "muted small"
    }, sp.material, " \xB7 ", formatG(spoolRemaining(sp)))) : /*#__PURE__*/React.createElement("span", {
      className: "ams-slot-empty"
    }, /*#__PURE__*/React.createElement(Icon.Plus, null), " vac\xEDo"));
  })))));
}
function AssignModal({
  slot,
  spools,
  onPick,
  onClose
}) {
  const candidates = spools.filter(s => !s.archived).sort((a, b) => (a.amsSlot === slot ? -1 : 1) - (b.amsSlot === slot ? -1 : 1) || spoolRemaining(b) - spoolRemaining(a));
  return /*#__PURE__*/React.createElement(Modal, {
    title: `Slot ${slot}`,
    onClose: onClose
  }, /*#__PURE__*/React.createElement("button", {
    className: "assign-item assign-clear",
    onClick: () => {
      onPick(slot, null);
      onClose();
    }
  }, /*#__PURE__*/React.createElement(Icon.X, null), " Dejar vac\xEDo"), /*#__PURE__*/React.createElement("div", {
    className: "assign-list"
  }, candidates.map(s => /*#__PURE__*/React.createElement("button", {
    key: s.id,
    className: "assign-item" + (s.amsSlot === slot ? " is-current" : ""),
    onClick: () => {
      onPick(slot, s.id);
      onClose();
    }
  }, /*#__PURE__*/React.createElement(Swatch, {
    hex: s.hex,
    hex2: s.hex2,
    size: 34,
    remaining: spoolPct(s)
  }), /*#__PURE__*/React.createElement("span", {
    className: "assign-name"
  }, s.colorName), /*#__PURE__*/React.createElement("span", {
    className: "muted small"
  }, s.material, " \xB7 ", formatG(spoolRemaining(s))), s.amsSlot && s.amsSlot !== slot && /*#__PURE__*/React.createElement("span", {
    className: "badge badge--ams"
  }, s.amsSlot)))));
}

/* ============================================================
   Vista: Calculadora
   ============================================================ */
function CalcView({
  calc,
  setCalc,
  spools
}) {
  const set = (k, v) => setCalc(c => ({
    ...c,
    [k]: v
  }));
  const n = (v, f = 0) => {
    const x = parseNum(v);
    return isFinite(x) ? x : f;
  };
  const grams = n(calc.grams);
  const pricePerKg = n(calc.pricePerKg);
  const timeH = n(calc.printHours) + n(calc.printMinutes) / 60;
  const laborH = n(calc.laborHours) + n(calc.laborMinutes) / 60;
  const filamentCost = grams / 1000 * pricePerKg;
  const energyCost = n(calc.printerWatts) / 1000 * timeH * n(calc.kwhCost);
  const wearCost = n(calc.wearPerHour) * timeH;
  const laborCost = laborH * n(calc.laborRate);
  const baseCost = filamentCost + energyCost + wearCost + laborCost + n(calc.postProcessing) + n(calc.packaging);
  const failureCost = baseCost * (n(calc.failureRatePct) / 100);
  const totalCost = baseCost + failureCost;

  // Un margen sobre precio de 100% o más es imposible (el precio se iría al infinito).
  // Se avisa y se calcula con el tope para no mostrar un número sin sentido.
  const m = n(calc.marginPct) / 100;
  const MAX_MARGIN = 0.95;
  const marginTooHigh = calc.marginMode === "margin" && m >= 1;
  const mEff = marginTooHigh ? MAX_MARGIN : m;
  const priceNoIva = calc.marginMode === "margin" ? totalCost / (1 - mEff) : totalCost * (1 + m);
  const price = calc.includeIva ? priceNoIva * (1 + n(calc.ivaPct) / 100) : priceNoIva;
  const profit = priceNoIva - totalCost;
  const filamentOptions = useMemo(() => {
    const seen = new Map();
    spools.filter(s => !s.archived && s.pricePerKg).forEach(s => {
      const key = `${s.colorName}__${s.pricePerKg}`;
      if (!seen.has(key)) seen.set(key, s);
    });
    return Array.from(seen.values());
  }, [spools]);
  const rows = [["Filamento", filamentCost], ["Energía", energyCost], ["Desgaste máquina", wearCost], ["Mano de obra", laborCost], ["Post-proceso", n(calc.postProcessing)], ["Empaque", n(calc.packaging)], ["Margen fallos", failureCost]];
  return /*#__PURE__*/React.createElement("div", {
    className: "view calc-view"
  }, /*#__PURE__*/React.createElement("div", {
    className: "calc-grid"
  }, /*#__PURE__*/React.createElement("section", {
    className: "panel"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "panel-title"
  }, "Impresi\xF3n"), filamentOptions.length > 0 && /*#__PURE__*/React.createElement(Field, {
    label: "Usar precio de un carrete"
  }, /*#__PURE__*/React.createElement("select", {
    value: "",
    onChange: e => {
      const s = filamentOptions.find(x => x.id === e.target.value);
      if (s) set("pricePerKg", s.pricePerKg);
    }
  }, /*#__PURE__*/React.createElement("option", {
    value: ""
  }, "\u2014 elegir \u2014"), filamentOptions.map(s => /*#__PURE__*/React.createElement("option", {
    key: s.id,
    value: s.id
  }, s.colorName, " (", formatCLP(s.pricePerKg), "/kg)")))), /*#__PURE__*/React.createElement("div", {
    className: "form-grid"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "Gramos"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "decimal",
    value: calc.grams,
    onChange: e => set("grams", e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Precio filamento /kg"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.pricePerKg,
    onChange: e => set("pricePerKg", e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Horas"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.printHours,
    onChange: e => set("printHours", e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Minutos"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.printMinutes,
    onChange: e => set("printMinutes", e.target.value)
  })))), /*#__PURE__*/React.createElement("section", {
    className: "panel"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "panel-title"
  }, "Costos operativos"), /*#__PURE__*/React.createElement("div", {
    className: "form-grid"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "Consumo (W)"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.printerWatts,
    onChange: e => set("printerWatts", e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Costo kWh"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.kwhCost,
    onChange: e => set("kwhCost", e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Desgaste /hora"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.wearPerHour,
    onChange: e => set("wearPerHour", e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Fallos (%)"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.failureRatePct,
    onChange: e => set("failureRatePct", e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Mano obra h"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.laborHours,
    onChange: e => set("laborHours", e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Mano obra min"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.laborMinutes,
    onChange: e => set("laborMinutes", e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Valor hora obra"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.laborRate,
    onChange: e => set("laborRate", e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Post-proceso"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.postProcessing,
    onChange: e => set("postProcessing", e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Empaque"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.packaging,
    onChange: e => set("packaging", e.target.value)
  })))), /*#__PURE__*/React.createElement("section", {
    className: "panel"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "panel-title"
  }, "Precio"), /*#__PURE__*/React.createElement("div", {
    className: "form-grid"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "Margen (%)"
  }, /*#__PURE__*/React.createElement("input", {
    className: "mono",
    inputMode: "numeric",
    value: calc.marginPct,
    onChange: e => set("marginPct", e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Modo"
  }, /*#__PURE__*/React.createElement("select", {
    value: calc.marginMode,
    onChange: e => set("marginMode", e.target.value)
  }, /*#__PURE__*/React.createElement("option", {
    value: "markup"
  }, "Recargo sobre costo"), /*#__PURE__*/React.createElement("option", {
    value: "margin"
  }, "Margen sobre precio")))), marginTooHigh && /*#__PURE__*/React.createElement("p", {
    className: "warn"
  }, /*#__PURE__*/React.createElement(Icon.Alert, null), " Un margen sobre precio de 100% o m\xE1s es imposible. Se est\xE1 calculando con ", Math.round(MAX_MARGIN * 100), "%."), /*#__PURE__*/React.createElement("label", {
    className: "check"
  }, /*#__PURE__*/React.createElement("input", {
    type: "checkbox",
    checked: calc.includeIva,
    onChange: e => set("includeIva", e.target.checked)
  }), /*#__PURE__*/React.createElement("span", null, "Incluir IVA (", n(calc.ivaPct), "%)"))), /*#__PURE__*/React.createElement("section", {
    className: "panel panel--result"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "panel-title"
  }, "Resumen"), /*#__PURE__*/React.createElement("div", {
    className: "breakdown"
  }, rows.map(([label, val]) => /*#__PURE__*/React.createElement("div", {
    className: "brk",
    key: label
  }, /*#__PURE__*/React.createElement("span", {
    className: "muted"
  }, label), /*#__PURE__*/React.createElement("span", {
    className: "mono"
  }, formatCLP(val)))), /*#__PURE__*/React.createElement("div", {
    className: "brk brk--total"
  }, /*#__PURE__*/React.createElement("span", null, "Costo total"), /*#__PURE__*/React.createElement("span", {
    className: "mono"
  }, formatCLP(totalCost))), /*#__PURE__*/React.createElement("div", {
    className: "brk"
  }, /*#__PURE__*/React.createElement("span", {
    className: "muted"
  }, "Ganancia"), /*#__PURE__*/React.createElement("span", {
    className: "mono"
  }, formatCLP(profit)))), /*#__PURE__*/React.createElement("div", {
    className: "price-box"
  }, /*#__PURE__*/React.createElement("span", {
    className: "muted"
  }, "Precio sugerido"), /*#__PURE__*/React.createElement("span", {
    className: "price"
  }, formatCLP(price)), calc.includeIva && /*#__PURE__*/React.createElement("span", {
    className: "muted small"
  }, "IVA incluido")))));
}

/* ============================================================
   Sincronización con un repositorio privado de GitHub
   ============================================================ */
const GH_API = "https://api.github.com";
const SYNC_FILE = "filamentos.json";
const SYNC_DELAY_MS = 3000; // espera tras el último cambio antes de subir
const SYNC_RETRY_MS = 60000; // reintento cuando no hubo conexión

// Se guarda aparte y NO viaja en los backups: contiene el token de este dispositivo.
// sha = versión de la nube que ya conocemos; baseS/baseP = huellas de los carretes y las
// preferencias en ese momento; pendS/pendP = huellas de una subida sin confirmar.
const SYNC_DEFAULTS = {
  repo: "",
  token: "",
  sha: null,
  baseS: null,
  baseP: null,
  pendS: null,
  pendP: null,
  lastSync: null
};

// Huella de un valor JSON, sin depender del orden de las claves (hash cyrb53).
function fingerprint(value) {
  const str = JSON.stringify(value, (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v) || "";
  let h1 = 0xdeadbeef,
    h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ h1 >>> 16, 2246822507) ^ Math.imul(h2 ^ h2 >>> 13, 3266489909);
  h2 = Math.imul(h2 ^ h2 >>> 16, 2246822507) ^ Math.imul(h1 ^ h1 >>> 13, 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
// Lo que se sincroniza además de los carretes. El tema queda fuera: es de cada dispositivo.
function syncPrefs(settings, calc) {
  const {
    theme,
    ...rest
  } = settings || {};
  return {
    settings: rest,
    calc: calc || {}
  };
}
function toBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function fromBase64(b64) {
  const bin = atob(String(b64 || "").replace(/\s/g, ""));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}

// Acepta "usuario/repo" o la URL del repositorio. Null si no se entiende.
function parseRepo(v) {
  const s = String(v || "").trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "").replace(/\/+$/, "").replace(/\.git$/i, "");
  return /^[\w-]+\/[\w.-]+$/.test(s) ? s : null;
}
function syncError(message, code) {
  const e = new Error(message);
  e.code = code;
  return e;
}

// Llama a la API de GitHub. Devuelve { status, body }; lanza un error legible salvo en `allow`.
async function ghRequest(cfg, path, {
  method = "GET",
  body,
  allow = []
} = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  let res, json;
  try {
    res = await fetch(GH_API + path, {
      method,
      cache: "no-store",
      // GitHub responde con max-age=60: sin esto se leería una versión vieja
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: "application/vnd.github+json"
      },
      body: body ? JSON.stringify(body) : undefined
    });
    json = await res.json().catch(() => null);
  } catch (e) {
    throw syncError("Sin conexión con GitHub.", "offline");
  } finally {
    clearTimeout(timer);
  }
  if (res.ok || allow.includes(res.status)) return {
    status: res.status,
    body: json
  };
  if (res.status === 401) throw syncError("GitHub rechazó el token: puede estar vencido o mal copiado.", "auth");
  if (res.status === 403 || res.status === 429) {
    throw syncError(/rate limit/i.test(json && json.message || "") ? "GitHub pide esperar un rato antes de seguir." : "El token no tiene permiso. Necesita «Contents: Read and write» sobre el repositorio.", "auth");
  }
  if (res.status === 404) throw syncError("No se encontró el repositorio, o el token no tiene acceso a él.", "auth");
  throw syncError(`GitHub respondió con un error (${res.status}).`, "http");
}

// Nunca se sube nada a un repositorio que no sea privado.
async function ghCheckRepo(cfg) {
  const {
    body
  } = await ghRequest(cfg, `/repos/${cfg.repo}`);
  if (!body || body.private !== true) throw syncError("Ese repositorio es público. Usa uno privado para tus datos.", "auth");
}

// Lee el respaldo. Null si todavía no existe.
async function ghRead(cfg) {
  const {
    status,
    body
  } = await ghRequest(cfg, `/repos/${cfg.repo}/contents/${SYNC_FILE}`, {
    allow: [404]
  });
  if (status === 404) return null;
  let content = body && body.content;
  if (!content) {
    // sobre 1 MB el contenido viene por otra ruta
    content = (await ghRequest(cfg, `/repos/${cfg.repo}/git/blobs/${body.sha}`)).body.content;
  }
  let parsed = null;
  try {
    parsed = JSON.parse(fromBase64(content));
  } catch (e) {}
  const d = parsed && parsed.data;
  if (!d || parsed.version !== 2 || !Array.isArray(d.spools)) throw syncError("El archivo de la nube no es un respaldo válido.", "http");
  const spools = sanitizeSpools(d.spools);
  if (spools.length < d.spools.length) throw syncError("El respaldo de la nube tiene carretes dañados; no se tocó nada.", "http");
  return {
    sha: body.sha,
    savedAt: cleanStr(parsed.exportedAt),
    spools,
    settings: d.settings && typeof d.settings === "object" ? d.settings : {},
    calc: d.calc && typeof d.calc === "object" ? d.calc : {},
    fpS: fingerprint(d.spools),
    fpP: fingerprint(syncPrefs(d.settings, d.calc))
  };
}

// Compara tres versiones (la última común, la local y la nube) y decide qué hacer.
// Carretes y preferencias van por separado: sólo los carretes pueden dar conflicto.
function planSync(cfg, local, remote) {
  if (!remote) return {
    action: "push"
  };
  const firstTime = !cfg.sha;
  const sameS = local.fpS === remote.fpS;
  const localS = local.fpS !== cfg.baseS; // cambié carretes aquí
  const remoteS = remote.sha !== cfg.sha && remote.fpS !== cfg.baseS; // cambiaron en otro lado
  const localP = local.fpP !== cfg.baseP;
  const remoteP = remote.sha !== cfg.sha && remote.fpP !== cfg.baseP;
  let takeS;
  if (sameS) takeS = false;else if (firstTime) {
    if (local.count > 0 && remote.spools.length > 0) return {
      action: "conflict"
    };
    takeS = remote.spools.length > 0;
  } else if (localS && remoteS) return {
    action: "conflict"
  };else takeS = remoteS;
  // Quedar en cero aquí con carretes en la nube es sospechoso: mejor preguntar que borrar.
  if (!sameS && !takeS && local.count === 0 && remote.spools.length > 0) return {
    action: "conflict"
  };
  const takeP = local.fpP !== remote.fpP && remoteP && (firstTime || !localP);
  if (takeS || takeP) return {
    action: "pull",
    takeS,
    takeP
  };
  return {
    action: sameS && local.fpP === remote.fpP ? "adopt" : "push"
  };
}

// Mantiene la nube al día. `busy` pausa todo mientras hay un formulario abierto, para no
// cambiar los datos por debajo de lo que se está editando.
function useCloudSync({
  spools,
  settings,
  calc,
  setSpools,
  setSettings,
  setCalc,
  busy,
  blocked
}) {
  const [cfg, setCfg, cfgFailed] = useLocal(SYNC_KEY, SYNC_DEFAULTS);
  const [status, setStatus] = useState({
    state: "idle",
    message: ""
  }); // idle | syncing | offline | error | conflict
  const [conflict, setConflict] = useState(null);
  const fpS = useMemo(() => fingerprint(spools), [spools]);
  const fpP = useMemo(() => fingerprint(syncPrefs(settings, calc)), [settings, calc]);
  const connected = !!(cfg.token && cfg.repo);
  const dirty = connected && (fpS !== cfg.baseS || fpP !== cfg.baseP);

  // Los procesos asíncronos leen siempre lo último desde aquí.
  const live = useRef(null);
  live.current = {
    spools,
    settings,
    calc,
    fpS,
    fpP,
    busy,
    blocked
  };
  const cfgRef = useRef(cfg);
  const running = useRef(false);
  const again = useRef(false);
  const session = useRef(0); // cambia al conectar o desconectar: invalida lo que venía en curso
  const patchCfg = p => {
    cfgRef.current = {
      ...cfgRef.current,
      ...p
    };
    setCfg(cfgRef.current);
  };
  const pull = (remote, takeS, takeP) => {
    const cur = live.current;
    const next = {
      sha: remote.sha,
      pendS: null,
      pendP: null,
      lastSync: new Date().toISOString(),
      baseS: remote.fpS,
      baseP: remote.fpP
    };
    if (takeS) {
      // Si no cabe en este navegador, se aborta antes de darlo por sincronizado.
      try {
        localStorage.setItem(SPOOLS_KEY, JSON.stringify(remote.spools));
      } catch (e) {
        throw syncError("No hay espacio en el navegador para guardar lo de la nube.", "http");
      }
      setSpools(remote.spools);
      next.baseS = fingerprint(remote.spools);
    }
    if (takeP) {
      const s = sanitizeSettings({
        ...cur.settings,
        ...remote.settings,
        theme: cur.settings.theme
      });
      const c = {
        ...CALC_DEFAULTS,
        ...cur.calc,
        ...remote.calc
      };
      setSettings(s);
      setCalc(c);
      next.baseP = fingerprint(syncPrefs(s, c));
    }
    patchCfg(next);
  };
  const push = async sha => {
    const snap = live.current;
    const now = new Date().toISOString();
    const payload = {
      app: "filamentos",
      version: 2,
      exportedAt: now,
      data: {
        spools: snap.spools,
        settings: snap.settings,
        calc: snap.calc
      }
    };
    const mine = session.current;
    await ghCheckRepo(cfgRef.current);
    if (mine !== session.current) return true;
    patchCfg({
      pendS: snap.fpS,
      pendP: snap.fpP
    });
    const {
      status: code,
      body
    } = await ghRequest(cfgRef.current, `/repos/${cfgRef.current.repo}/contents/${SYNC_FILE}`, {
      method: "PUT",
      allow: [409, 422],
      body: {
        message: `Respaldo: ${snap.spools.length} carrete(s)`,
        content: toBase64(JSON.stringify(payload, null, 1)),
        ...(sha ? {
          sha
        } : {})
      }
    });
    if (mine !== session.current) return true;
    if (code === 409 || code === 422) return false; // otro dispositivo subió justo antes
    patchCfg({
      sha: body.content.sha,
      baseS: snap.fpS,
      baseP: snap.fpP,
      pendS: null,
      pendP: null,
      lastSync: now
    });
    return true;
  };
  const attempt = async () => {
    const mine = session.current;
    const remote = await ghRead(cfgRef.current);
    if (mine !== session.current) return true;
    if (live.current.busy) {
      again.current = true;
      return true;
    }
    // ¿La nube tiene justo lo que subimos sin alcanzar a recibir la respuesta? Entonces es nuestro.
    const c = cfgRef.current;
    if (remote && remote.sha !== c.sha && c.pendS && remote.fpS === c.pendS && remote.fpP === c.pendP) {
      patchCfg({
        sha: remote.sha,
        baseS: c.pendS,
        baseP: c.pendP,
        pendS: null,
        pendP: null
      });
    }
    const cur = live.current;
    const plan = planSync(cfgRef.current, {
      fpS: cur.fpS,
      fpP: cur.fpP,
      count: cur.spools.length
    }, remote);
    if (plan.action === "conflict") {
      setConflict(remote);
      setStatus({
        state: "conflict",
        message: ""
      });
      return "conflict";
    }
    if (plan.action === "pull") {
      pull(remote, plan.takeS, plan.takeP);
      return true;
    }
    if (plan.action === "adopt") {
      patchCfg({
        sha: remote.sha,
        baseS: cur.fpS,
        baseP: cur.fpP,
        pendS: null,
        pendP: null,
        lastSync: new Date().toISOString()
      });
      return true;
    }
    return push(remote ? remote.sha : null);
  };

  // Ejecuta una tarea a la vez y traduce el resultado a un estado visible.
  const exclusive = async task => {
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    const mine = session.current;
    setStatus({
      state: "syncing",
      message: ""
    });
    try {
      const result = await task();
      if (mine === session.current && result !== "conflict") setStatus({
        state: "idle",
        message: ""
      });
    } catch (e) {
      if (mine === session.current) setStatus({
        state: e.code === "offline" ? "offline" : "error",
        message: e.message || "Error al sincronizar."
      });
    } finally {
      running.current = false;
      if (again.current && !live.current.busy) {
        again.current = false;
        setTimeout(() => syncRef.current(), 0);
      }
    }
  };
  const sync = () => {
    if (!cfgRef.current.token || live.current.blocked) return Promise.resolve();
    if (live.current.busy) {
      again.current = true;
      return Promise.resolve();
    } // se retoma al cerrar el formulario
    return exclusive(async () => {
      for (let i = 0; i < 3; i++) {
        const r = await attempt();
        if (r) return r;
      }
      throw syncError("Otro dispositivo está subiendo cambios. Intenta de nuevo.", "http");
    });
  };
  const syncRef = useRef(sync);
  syncRef.current = sync;
  const stateRef = useRef(status.state);
  stateRef.current = status.state;
  // Lo automático no insiste mientras haya un conflicto por resolver.
  const autoSync = () => {
    if (stateRef.current !== "conflict") syncRef.current();
  };

  // Al abrir, al volver a la app y al recuperar la conexión.
  useEffect(() => {
    const t = setTimeout(autoSync, 300);
    const onVisible = () => autoSync(); // al ocultarse también: intenta subir lo pendiente
    window.addEventListener("online", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(t);
      window.removeEventListener("online", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Unos segundos después del último cambio, y al cerrar un formulario.
  useEffect(() => {
    if (!dirty || busy) return;
    const t = setTimeout(autoSync, SYNC_DELAY_MS);
    return () => clearTimeout(t);
  }, [dirty, fpS, fpP, busy]);
  useEffect(() => {
    if (busy || !again.current) return;
    again.current = false;
    autoSync();
  }, [busy]);
  useEffect(() => {
    if (status.state !== "offline") return;
    const t = setTimeout(autoSync, SYNC_RETRY_MS);
    return () => clearTimeout(t);
  }, [status]);
  const connect = async (repo, token) => {
    const next = {
      ...SYNC_DEFAULTS,
      repo,
      token
    };
    await ghCheckRepo(next);
    session.current += 1;
    patchCfg(next);
    setConflict(null);
    setStatus({
      state: "idle",
      message: ""
    });
    syncRef.current();
  };
  const disconnect = () => {
    session.current += 1;
    patchCfg(SYNC_DEFAULTS);
    setConflict(null);
    setStatus({
      state: "idle",
      message: ""
    });
  };
  const resolve = keep => {
    const remote = conflict;
    if (!remote) return;
    setConflict(null);
    exclusive(async () => {
      if (keep === "cloud") {
        pull(remote, true, true);
        return true;
      }
      // Si la nube cambió mientras se decidía, la subida se rechaza y se vuelve a comparar.
      return (await push(remote.sha)) || attempt();
    });
  };
  return {
    cfg,
    connected,
    dirty,
    status,
    conflict,
    cfgFailed,
    sync,
    connect,
    disconnect,
    resolve
  };
}

// Texto y tono del estado, para el icono de la barra y la ventana.
function syncLabel(cloud) {
  const {
    state,
    message
  } = cloud.status;
  if (state === "syncing") return {
    text: "Sincronizando…",
    tone: ""
  };
  if (state === "conflict") return {
    text: "Hay dos versiones distintas: elige cuál conservar",
    tone: "is-bad"
  };
  if (state === "error") return {
    text: message,
    tone: "is-bad"
  };
  if (state === "offline") return {
    text: "Sin conexión: se sincronizará después",
    tone: "is-pending"
  };
  if (cloud.dirty) return {
    text: "Cambios por subir",
    tone: "is-pending"
  };
  return {
    text: "Todo al día",
    tone: "is-ok"
  };
}
function fmtDateTime(iso) {
  const d = new Date(iso || "");
  return isNaN(d) ? "—" : d.toLocaleString("es-CL", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}
function SyncModal({
  cloud,
  onClose
}) {
  const [repo, setRepo] = useState("");
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const cleanRepo = parseRepo(repo);
  const valid = cleanRepo && token.trim() && !checking;
  const submit = async e => {
    e.preventDefault();
    if (!valid) return;
    setChecking(true);
    setError("");
    try {
      await cloud.connect(cleanRepo, token.trim());
      setToken("");
    } catch (err) {
      setError(err.message);
    }
    setChecking(false);
  };
  if (cloud.connected) {
    const label = syncLabel(cloud);
    return /*#__PURE__*/React.createElement(Modal, {
      title: "Respaldo en la nube",
      onClose: onClose,
      footer: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("button", {
        className: "btn btn-ghost",
        onClick: cloud.disconnect
      }, "Desconectar"), /*#__PURE__*/React.createElement("button", {
        className: "btn btn-primary",
        onClick: cloud.sync,
        disabled: cloud.status.state === "syncing"
      }, /*#__PURE__*/React.createElement(Icon.Cloud, null), " Sincronizar ahora"))
    }, /*#__PURE__*/React.createElement("p", {
      className: label.tone === "is-bad" ? "warn" : "tip",
      role: "status"
    }, /*#__PURE__*/React.createElement(Icon.Cloud, null), " ", label.text), /*#__PURE__*/React.createElement("div", {
      className: "sync-info"
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
      className: "muted"
    }, "Repositorio"), " ", /*#__PURE__*/React.createElement("span", {
      className: "mono"
    }, cloud.cfg.repo)), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
      className: "muted"
    }, "\xDAltima sincronizaci\xF3n"), " ", /*#__PURE__*/React.createElement("span", null, fmtDateTime(cloud.cfg.lastSync)))), /*#__PURE__*/React.createElement("p", {
      className: "muted small"
    }, "Cada subida queda guardada en el ", /*#__PURE__*/React.createElement("a", {
      href: `https://github.com/${cloud.cfg.repo}/commits`,
      target: "_blank",
      rel: "noopener noreferrer"
    }, "historial"), ". Para volver atr\xE1s, descarga ah\xED una versi\xF3n anterior de ", /*#__PURE__*/React.createElement("span", {
      className: "mono"
    }, SYNC_FILE), " y usa \xABImportar / migrar\xBB."), /*#__PURE__*/React.createElement("p", {
      className: "muted small"
    }, "Desconectar borra el token de este dispositivo; tus datos quedan aqu\xED y en la nube."));
  }
  return /*#__PURE__*/React.createElement(Modal, {
    title: "Respaldo en la nube",
    onClose: onClose,
    footer: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("button", {
      type: "button",
      className: "btn btn-ghost",
      onClick: onClose
    }, "Cancelar"), /*#__PURE__*/React.createElement("button", {
      type: "submit",
      form: "sync-form",
      className: "btn btn-primary",
      disabled: !valid
    }, checking ? "Conectando…" : "Conectar"))
  }, /*#__PURE__*/React.createElement("p", {
    className: "muted small"
  }, "Guarda tus carretes en un repositorio privado de GitHub y los comparte entre tus dispositivos."), /*#__PURE__*/React.createElement("ol", {
    className: "sync-steps"
  }, /*#__PURE__*/React.createElement("li", null, /*#__PURE__*/React.createElement("a", {
    href: "https://github.com/new?name=filamentos-datos&visibility=private",
    target: "_blank",
    rel: "noopener noreferrer"
  }, "Crea un repositorio"), " y m\xE1rcalo como ", /*#__PURE__*/React.createElement("b", null, "Private"), "."), /*#__PURE__*/React.createElement("li", null, /*#__PURE__*/React.createElement("a", {
    href: "https://github.com/settings/personal-access-tokens/new?name=Filamentos&contents=write",
    target: "_blank",
    rel: "noopener noreferrer"
  }, "Crea un token"), " con \xABOnly select repositories\xBB y elige solo ese. En permisos, ", /*#__PURE__*/React.createElement("b", null, "Contents: Read and write"), "."), /*#__PURE__*/React.createElement("li", null, "Pega ambos aqu\xED. Repite este paso en cada dispositivo.")), /*#__PURE__*/React.createElement("form", {
    id: "sync-form",
    onSubmit: submit
  }, /*#__PURE__*/React.createElement(Field, {
    label: "Repositorio"
  }, /*#__PURE__*/React.createElement("input", {
    value: repo,
    onChange: e => setRepo(e.target.value),
    className: "mono",
    placeholder: "usuario/filamentos-datos",
    autoCapitalize: "none",
    autoCorrect: "off",
    spellCheck: false
  })), /*#__PURE__*/React.createElement(Field, {
    label: "Token",
    hint: "Queda guardado solo en este navegador. No lo pongas en un equipo compartido."
  }, /*#__PURE__*/React.createElement("input", {
    type: "password",
    value: token,
    onChange: e => setToken(e.target.value),
    className: "mono",
    placeholder: "github_pat_\u2026",
    autoComplete: "off"
  })), error && /*#__PURE__*/React.createElement("p", {
    className: "warn",
    role: "alert"
  }, /*#__PURE__*/React.createElement(Icon.Alert, null), " ", error)));
}
function ConflictModal({
  cloud,
  spools,
  onExport,
  onClose
}) {
  const remote = cloud.conflict;
  const side = list => ({
    count: list.length,
    grams: list.filter(s => !s.archived).reduce((t, s) => t + spoolRemaining(s), 0),
    entries: list.reduce((t, s) => t + (s.entries || []).length, 0)
  });
  const row = (title, x, extra) => /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, title), " ", /*#__PURE__*/React.createElement("span", {
    className: "muted small"
  }, x.count, " carrete(s) \xB7 ", formatKg(x.grams), " \xB7 ", x.entries, " registro(s)", extra));
  return /*#__PURE__*/React.createElement(Modal, {
    title: "Hay dos versiones de tus datos",
    onClose: onClose
  }, /*#__PURE__*/React.createElement("p", {
    className: "muted small"
  }, "Los carretes de este dispositivo y los de la nube no coinciden. Elige cu\xE1l conservar: la otra versi\xF3n se reemplaza."), /*#__PURE__*/React.createElement("div", {
    className: "sync-info"
  }, row("Este dispositivo", side(spools), ""), row("La nube", side(remote.spools), ` · ${fmtDateTime(remote.savedAt)}`)), /*#__PURE__*/React.createElement("div", {
    className: "sync-choices"
  }, /*#__PURE__*/React.createElement("button", {
    className: "btn",
    onClick: () => {
      cloud.resolve("local");
      onClose();
    }
  }, "Conservar este dispositivo"), /*#__PURE__*/React.createElement("button", {
    className: "btn",
    onClick: () => {
      cloud.resolve("cloud");
      onClose();
    }
  }, "Usar la nube"), /*#__PURE__*/React.createElement("button", {
    className: "btn btn-ghost",
    onClick: onExport
  }, /*#__PURE__*/React.createElement(Icon.Download, null), " Exportar primero este dispositivo")), /*#__PURE__*/React.createElement("p", {
    className: "muted small"
  }, "La versi\xF3n de la nube siempre queda en el historial de GitHub. La de este dispositivo no, a menos que la exportes."));
}

/* ============================================================
   Migración desde backup v1
   ============================================================ */
function migrateV1(d) {
  const customs = d.customs && Array.isArray(d.customs.items) ? d.customs.items : [];
  const customsById = new Map(customs.map(c => [c.id, c]));
  const resolve = id => CATALOG_BY_ID.get(id) || customsById.get(id) || null;
  const out = [];
  const oldSpools = d.spools && Array.isArray(d.spools.items) ? d.spools.items : [];
  oldSpools.forEach(s => {
    const f = resolve(s.filamentId) || {};
    let slot = null;
    const nSlot = Number(s.amsSlot);
    if (isFinite(nSlot) && nSlot >= 1 && nSlot <= 4) slot = "A" + nSlot;
    out.push({
      id: s.id || uid("spool"),
      colorName: f.name || s.label || "Filamento",
      hex: f.color || "#888888",
      hex2: f.color2 || null,
      material: f.family || "PLA",
      line: f.line || "",
      code: f.code || null,
      brand: "Bambu Lab",
      initialG: roundG(Number(s.initialG) || weightToGrams(f.weight)),
      entries: (s.entries || []).map(e => ({
        id: e.id || uid("e"),
        date: e.date || todayISO(),
        grams: roundG(Number(e.grams) || 0),
        note: e.note || ""
      })),
      amsSlot: slot,
      sealed: !!s.sealed,
      archived: !!s.archived,
      pricePerKg: catalogPricePerKg(f),
      createdAt: s.createdAt || new Date().toISOString()
    });
  });

  // inventario simple → carretes sellados llenos
  const inv = d.inventory && typeof d.inventory === "object" ? d.inventory : {};
  Object.entries(inv).forEach(([id, v]) => {
    const qty = typeof v === "number" ? v : v && Number(v.qty) || 0;
    const f = resolve(id);
    if (!f || qty <= 0) return;
    for (let i = 0; i < Math.min(qty, 50); i++) {
      out.push({
        id: uid("spool"),
        colorName: f.name,
        hex: f.color,
        hex2: f.color2 || null,
        material: f.family,
        line: f.line || "",
        code: f.code || null,
        brand: "Bambu Lab",
        initialG: weightToGrams(f.weight),
        entries: [],
        amsSlot: null,
        sealed: true,
        archived: false,
        pricePerKg: catalogPricePerKg(f),
        createdAt: new Date().toISOString()
      });
    }
  });

  // sanitizeSpools deja ids y slots AMS únicos y los tipos correctos.
  return sanitizeSpools(out);
}

/* ============================================================
   App
   ============================================================ */
/* ============================================================
   Paleta: solo los colores que tengo (acceso rápido)
   ============================================================ */
function ownedColors(spools) {
  const map = new Map();
  spools.filter(s => !s.archived).forEach(s => {
    const key = `${s.material}||${s.colorName}||${s.hex}||${s.hex2 || ""}`;
    let e = map.get(key);
    if (!e) {
      e = {
        key,
        colorName: s.colorName,
        hex: s.hex,
        hex2: s.hex2 || null,
        material: s.material,
        count: 0,
        sealed: 0,
        totalRemaining: 0
      };
      map.set(key, e);
    }
    e.count += 1;
    if (s.sealed) e.sealed += 1;
    e.totalRemaining += spoolRemaining(s);
  });
  return Array.from(map.values()).sort((a, b) => b.totalRemaining - a.totalRemaining);
}
function PaletteModal({
  spools,
  onPick,
  onClose
}) {
  const colors = useMemo(() => ownedColors(spools), [spools]);
  const totalG = colors.reduce((s, c) => s + c.totalRemaining, 0);
  return /*#__PURE__*/React.createElement(Modal, {
    title: "Mis colores",
    wide: true,
    onClose: onClose,
    footer: /*#__PURE__*/React.createElement("span", {
      className: "muted small"
    }, colors.length, " color(es) \xB7 ", formatKg(totalG), " en total")
  }, colors.length === 0 ? /*#__PURE__*/React.createElement("div", {
    className: "empty"
  }, /*#__PURE__*/React.createElement(Icon.Palette, null), /*#__PURE__*/React.createElement("p", null, "A\xFAn no tienes colores. Agrega un carrete.")) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("p", {
    className: "tip"
  }, /*#__PURE__*/React.createElement(Icon.Palette, null), " Toca un color para ver tus carretes de ese tono."), /*#__PURE__*/React.createElement("div", {
    className: "pal-grid"
  }, colors.map(c => {
    const bg = c.hex2 ? `linear-gradient(135deg, ${c.hex} 0 50%, ${c.hex2} 50% 100%)` : c.hex;
    const low = c.totalRemaining < LOW_G;
    return /*#__PURE__*/React.createElement("button", {
      key: c.key,
      className: "pal-chip",
      title: `Ver ${c.colorName}`,
      onClick: () => onPick(c.colorName)
    }, /*#__PURE__*/React.createElement("span", {
      className: "pal-sw",
      style: {
        background: bg
      }
    }, c.sealed > 0 && /*#__PURE__*/React.createElement("span", {
      className: "pal-seal",
      title: "incluye sellados"
    }, /*#__PURE__*/React.createElement(Icon.Lock, null))), /*#__PURE__*/React.createElement("span", {
      className: "pal-name"
    }, c.colorName), /*#__PURE__*/React.createElement("span", {
      className: "tag",
      style: {
        "--tint": tintFor(c.material)
      }
    }, c.material), /*#__PURE__*/React.createElement("span", {
      className: "pal-g mono" + (low ? " is-low" : "")
    }, formatG(c.totalRemaining), c.count > 1 ? ` · ×${c.count}` : ""));
  }))));
}
function App() {
  const [spools, setSpools, spoolsFailed] = useLocal(SPOOLS_KEY, []);
  const [settings, setSettings, settingsFailed] = useLocal(SETTINGS_KEY, SETTINGS_DEFAULTS);
  const [calc, setCalc, calcFailed] = useLocal(CALC_KEY, CALC_DEFAULTS);
  const dataFailed = spoolsFailed || settingsFailed || calcFailed;
  const [view, setView] = useState("carretes");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null); // {type, ...}
  const [menuOpen, setMenuOpen] = useState(false);
  const fileRef = useRef(null);
  const cloud = useCloudSync({
    spools,
    settings,
    calc,
    setSpools,
    setSettings,
    setCalc,
    busy: !!modal && ["spool", "log", "weigh", "assign"].includes(modal.type),
    blocked: dataFailed // si este navegador no logra guardar, no se toca la nube
  });
  const saveFailed = dataFailed || cloud.cfgFailed;
  const cloudLabel = syncLabel(cloud);

  // Un conflicto se pregunta apenas aparece; si se cierra, queda avisado en la barra.
  useEffect(() => {
    if (cloud.conflict) setModal({
      type: "conflict"
    });
  }, [cloud.conflict]);
  const openCloud = () => {
    setMenuOpen(false);
    setModal({
      type: cloud.conflict ? "conflict" : "sync"
    });
  };
  useEffect(() => {
    const theme = settings.theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEME_COLORS[theme]);
  }, [settings.theme]);

  // Normaliza settings guardados y migra la clave suelta filamentos_v2_sort (v2.0) a settings.sort.
  useEffect(() => {
    let legacy = null;
    try {
      const raw = localStorage.getItem(LEGACY_SORT_KEY);
      if (raw != null) {
        legacy = JSON.parse(raw);
        localStorage.removeItem(LEGACY_SORT_KEY);
      }
    } catch (e) {}
    setSettings(s => sanitizeSettings(legacy != null ? {
      ...s,
      sort: legacy
    } : s));
  }, []);
  const setSort = v => setSettings(s => ({
    ...s,
    sort: v
  }));

  // ---- mutaciones de carretes ----
  const upsertSpool = sp => setSpools(list => {
    const i = list.findIndex(x => x.id === sp.id);
    if (i === -1) return [sp, ...list];
    const copy = list.slice();
    copy[i] = sp;
    return copy;
  });

  // Registrar una impresión abre el carrete; pesarlo no (se puede pesar sellado).
  const addEntry = (id, entry) => setSpools(list => list.map(s => s.id === id ? {
    ...s,
    sealed: isWeigh(entry) ? s.sealed : false,
    entries: [...(s.entries || []), entry]
  } : s));
  const removeEntry = (id, entryId) => {
    const sp = spools.find(s => s.id === id);
    const entry = sp && (sp.entries || []).find(e => e.id === entryId);
    if (!entry) return;
    const what = isWeigh(entry) ? "el pesaje" : `la impresión de ${formatG(entry.grams)}`;
    if (!window.confirm(`¿Quitar ${what} del ${fmtDate(entry.date)} de "${sp.colorName}"? Esto no se puede deshacer.`)) return;
    setSpools(list => list.map(s => s.id === id ? {
      ...s,
      entries: (s.entries || []).filter(e => e.id !== entryId)
    } : s));
  };
  const toggleSeal = id => setSpools(list => list.map(s => s.id === id ? {
    ...s,
    sealed: !s.sealed
  } : s));
  const archive = id => setSpools(list => list.map(s => s.id === id ? {
    ...s,
    archived: !s.archived,
    amsSlot: s.archived ? s.amsSlot : null
  } : s));
  const remove = sp => {
    if (!window.confirm(`¿Eliminar el carrete "${sp.colorName}"? Esto no se puede deshacer.`)) return;
    setSpools(list => list.filter(s => s.id !== sp.id));
  };
  const assign = (slot, spoolId) => setSpools(list => list.map(s => {
    if (s.id === spoolId) return {
      ...s,
      amsSlot: slot
    };
    if (s.amsSlot === slot) return {
      ...s,
      amsSlot: null
    }; // libera al ocupante anterior
    return s;
  }));
  const actions = {
    newSpool: () => setModal({
      type: "spool"
    }),
    edit: sp => setModal({
      type: "spool",
      spool: sp
    }),
    log: sp => setModal({
      type: "log",
      spool: sp
    }),
    weigh: sp => setModal({
      type: "weigh",
      spool: sp
    }),
    archive,
    remove,
    toggleSeal,
    removeEntry
  };

  // ---- export / import ----
  const exportData = () => {
    const payload = {
      app: "filamentos",
      version: 2,
      exportedAt: new Date().toISOString(),
      data: {
        spools,
        settings,
        calc
      }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `filamentos-backup-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setMenuOpen(false);
  };
  const importData = file => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const d = parsed && parsed.data ? parsed.data : parsed;
        if (!d || typeof d !== "object") throw new Error("Formato inválido");
        let newSpools,
          migrated = false;
        if (Array.isArray(d.spools)) {
          newSpools = sanitizeSpools(d.spools); // backup v2
          if (newSpools.length === 0 && d.spools.length > 0) throw new Error("Ningún carrete del archivo es válido");
        } else if (d.inventory || d.spools && d.spools.items || d.customs) {
          newSpools = migrateV1(d);
          migrated = true; // backup v1
        } else {
          throw new Error("El archivo no contiene datos de Filamentos");
        }
        const msg = migrated ? `Se migrarán ${newSpools.length} carrete(s) desde tu backup anterior y se reemplazará el stock actual. ¿Continuar?` : `Se importarán ${newSpools.length} carrete(s) y se reemplazará tu stock actual. ¿Continuar?`;
        if (!window.confirm(msg)) return;
        setSpools(newSpools);
        if (d.settings && typeof d.settings === "object") setSettings(prev => sanitizeSettings({
          ...prev,
          ...d.settings
        }));
        if (d.calc && typeof d.calc === "object") setCalc(prev => ({
          ...prev,
          ...d.calc
        }));
        window.alert(migrated ? `Migración lista: ${newSpools.length} carrete(s) importados.` : "Datos importados correctamente.");
      } catch (err) {
        window.alert("No se pudo importar: " + (err && err.message ? err.message : "archivo inválido"));
      }
    };
    reader.onerror = () => window.alert("No se pudo leer el archivo.");
    reader.readAsText(file);
  };
  const toggleTheme = () => setSettings(s => ({
    ...s,
    theme: s.theme === "dark" ? "light" : "dark"
  }));
  const NAV = [{
    id: "carretes",
    label: "Carretes",
    Icon: Icon.Spool
  }, {
    id: "impresiones",
    label: "Impresiones",
    Icon: Icon.Printer
  }, {
    id: "ams",
    label: "AMS",
    Icon: Icon.Ams
  }, {
    id: "calc",
    label: "Calculadora",
    Icon: Icon.Calc
  }];
  return /*#__PURE__*/React.createElement("div", {
    className: "app"
  }, /*#__PURE__*/React.createElement("header", {
    className: "topbar"
  }, /*#__PURE__*/React.createElement("div", {
    className: "brand"
  }, /*#__PURE__*/React.createElement("img", {
    src: "logo.png",
    alt: "",
    className: "brand-logo",
    onError: e => {
      e.target.style.display = "none";
    }
  }), /*#__PURE__*/React.createElement("span", {
    className: "brand-name"
  }, "Filamentos")), /*#__PURE__*/React.createElement("nav", {
    className: "nav nav--top"
  }, NAV.map(it => /*#__PURE__*/React.createElement("button", {
    key: it.id,
    className: "nav-btn" + (view === it.id ? " is-active" : ""),
    onClick: () => setView(it.id)
  }, /*#__PURE__*/React.createElement(it.Icon, null), " ", /*#__PURE__*/React.createElement("span", null, it.label)))), /*#__PURE__*/React.createElement("div", {
    className: "topbar-right"
  }, /*#__PURE__*/React.createElement("button", {
    className: "btn btn-primary btn-add",
    onClick: actions.newSpool
  }, /*#__PURE__*/React.createElement(Icon.Plus, null), " ", /*#__PURE__*/React.createElement("span", null, "Carrete")), /*#__PURE__*/React.createElement("button", {
    className: "icon-btn",
    onClick: () => setModal({
      type: "palette"
    }),
    title: "Mis colores"
  }, /*#__PURE__*/React.createElement(Icon.Palette, null)), cloud.connected && /*#__PURE__*/React.createElement("button", {
    className: "icon-btn sync-btn " + cloudLabel.tone,
    onClick: openCloud,
    title: `Nube: ${cloudLabel.text}`,
    "aria-label": `Nube: ${cloudLabel.text}`
  }, /*#__PURE__*/React.createElement(Icon.Cloud, null)), /*#__PURE__*/React.createElement("button", {
    className: "icon-btn",
    onClick: toggleTheme,
    title: "Tema"
  }, settings.theme === "dark" ? /*#__PURE__*/React.createElement(Icon.Sun, null) : /*#__PURE__*/React.createElement(Icon.Moon, null)), /*#__PURE__*/React.createElement("div", {
    className: "menu-wrap"
  }, /*#__PURE__*/React.createElement("button", {
    className: "icon-btn",
    onClick: () => setMenuOpen(o => !o),
    title: "Men\xFA"
  }, /*#__PURE__*/React.createElement(Icon.Menu, null)), menuOpen && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "menu-backdrop",
    onClick: () => setMenuOpen(false)
  }), /*#__PURE__*/React.createElement("div", {
    className: "menu"
  }, /*#__PURE__*/React.createElement("button", {
    className: "menu-item",
    onClick: openCloud
  }, /*#__PURE__*/React.createElement(Icon.Cloud, null), " Respaldo en la nube"), /*#__PURE__*/React.createElement("button", {
    className: "menu-item",
    onClick: exportData
  }, /*#__PURE__*/React.createElement(Icon.Download, null), " Exportar backup"), /*#__PURE__*/React.createElement("button", {
    className: "menu-item",
    onClick: () => {
      fileRef.current && fileRef.current.click();
      setMenuOpen(false);
    }
  }, /*#__PURE__*/React.createElement(Icon.Upload, null), " Importar / migrar")))), /*#__PURE__*/React.createElement("input", {
    ref: fileRef,
    type: "file",
    accept: "application/json,.json",
    hidden: true,
    onChange: e => {
      const f = e.target.files && e.target.files[0];
      if (f) importData(f);
      e.target.value = "";
    }
  }))), /*#__PURE__*/React.createElement("main", {
    className: "content"
  }, saveFailed && /*#__PURE__*/React.createElement("p", {
    className: "warn",
    role: "alert"
  }, /*#__PURE__*/React.createElement(Icon.Alert, null), " El navegador no pudo guardar los \xFAltimos cambios: se perder\xE1n al cerrar la p\xE1gina. Exporta un backup desde el men\xFA."), view === "carretes" && /*#__PURE__*/React.createElement(CarretesView, {
    spools: spools,
    actions: actions,
    query: search,
    setQuery: setSearch,
    sort: settings.sort,
    setSort: setSort
  }), view === "impresiones" && /*#__PURE__*/React.createElement(ImpresionesView, {
    spools: spools,
    onRemoveEntry: removeEntry,
    onPickColor: name => {
      setSearch(name);
      setView("carretes");
    }
  }), view === "ams" && /*#__PURE__*/React.createElement(AMSView, {
    spools: spools,
    settings: settings,
    setSettings: setSettings,
    onAssign: slot => setModal({
      type: "assign",
      slot
    })
  }), view === "calc" && /*#__PURE__*/React.createElement(CalcView, {
    calc: calc,
    setCalc: setCalc,
    spools: spools
  })), /*#__PURE__*/React.createElement("nav", {
    className: "nav nav--bottom"
  }, NAV.map(it => /*#__PURE__*/React.createElement("button", {
    key: it.id,
    className: "nav-btn" + (view === it.id ? " is-active" : ""),
    onClick: () => setView(it.id)
  }, /*#__PURE__*/React.createElement(it.Icon, null), " ", /*#__PURE__*/React.createElement("span", null, it.label)))), /*#__PURE__*/React.createElement("button", {
    className: "fab",
    onClick: actions.newSpool,
    title: "Nuevo carrete"
  }, /*#__PURE__*/React.createElement(Icon.Plus, null)), modal?.type === "spool" && /*#__PURE__*/React.createElement(SpoolForm, {
    spool: modal.spool,
    onSave: upsertSpool,
    onClose: () => setModal(null)
  }), modal?.type === "log" && /*#__PURE__*/React.createElement(LogPrintModal, {
    spool: spools.find(s => s.id === modal.spool.id) || modal.spool,
    onSave: addEntry,
    onClose: () => setModal(null)
  }), modal?.type === "weigh" && /*#__PURE__*/React.createElement(WeighModal, {
    spool: spools.find(s => s.id === modal.spool.id) || modal.spool,
    tare: sanitizeTare(settings.tare),
    setTare: t => setSettings(s => ({
      ...s,
      tare: sanitizeTare(t)
    })),
    onSave: addEntry,
    onClose: () => setModal(null)
  }), modal?.type === "assign" && /*#__PURE__*/React.createElement(AssignModal, {
    slot: modal.slot,
    spools: spools,
    onPick: assign,
    onClose: () => setModal(null)
  }), modal?.type === "sync" && /*#__PURE__*/React.createElement(SyncModal, {
    cloud: cloud,
    onClose: () => setModal(null)
  }), modal?.type === "conflict" && cloud.conflict && /*#__PURE__*/React.createElement(ConflictModal, {
    cloud: cloud,
    spools: spools,
    onExport: exportData,
    onClose: () => setModal(null)
  }), modal?.type === "palette" && /*#__PURE__*/React.createElement(PaletteModal, {
    spools: spools,
    onClose: () => setModal(null),
    onPick: name => {
      setSearch(name);
      setView("carretes");
      setModal(null);
    }
  }));
}
ReactDOM.createRoot(document.getElementById("root")).render(/*#__PURE__*/React.createElement(App, null));
