import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INDEX_PATH = path.resolve(__dirname, "../../index.html");

function makeClassList(el) {
  const set = new Set();
  return {
    add(...cls) { cls.forEach(c => c && set.add(c)); el.className = [...set].join(" "); },
    remove(...cls) { cls.forEach(c => set.delete(c)); el.className = [...set].join(" "); },
    toggle(c, force) {
      const has = set.has(c);
      const next = force === undefined ? !has : Boolean(force);
      if (next) set.add(c); else set.delete(c);
      el.className = [...set].join(" ");
      return next;
    },
    contains(c) { return set.has(c); }
  };
}

function makeElement(tag = "div") {
  const children = [];
  const attrs = new Map();
  const listeners = new Map();
  const subCache = new Map();
  const drawnTexts = [];
  const el = {
    tagName: tag.toUpperCase(),
    id: "",
    className: "",
    textContent: "",
    _innerHTML: "",
    _drawnTexts: drawnTexts,
    value: "",
    checked: false,
    placeholder: "",
    disabled: false,
    src: "",
    style: {},
    dataset: {},
    files: [],
    offsetWidth: 360,
    offsetHeight: 200,
    scrollHeight: 200,
    width: 1080,
    height: 1350,
    children,
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener() {},
    click() {
      if (typeof el.onclick === "function") el.onclick({ target: el, stopPropagation() {}, preventDefault() {} });
    },
    appendChild(child) { children.push(child); return child; },
    replaceWith() {},
    remove() {},
    scrollIntoView() {},
    animate() { return { onfinish: null }; },
    getContext() {
      return {
        fillStyle: "", strokeStyle: "", font: "", textAlign: "left", textBaseline: "alphabetic",
        lineWidth: 1, globalAlpha: 1,
        clearRect() {}, fillRect() {}, beginPath() {}, arc() {}, fill() {}, stroke() {},
        moveTo() {}, lineTo() {}, closePath() {}, save() {}, restore() {}, translate() {},
        rotate() {}, scale() {}, clip() {}, setLineDash() {}, quadraticCurveTo() {}, bezierCurveTo() {},
        drawImage() {},
        fillText(txt) { drawnTexts.push(String(txt ?? "")); },
        strokeRect() {}, roundRect() {},
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return { addColorStop() {} }; },
        measureText(t) { return { width: String(t || "").length * 8 }; }
      };
    },
    querySelector(sel) {
      if (!subCache.has(sel)) subCache.set(sel, makeElement("div"));
      return subCache.get(sel);
    },
    querySelectorAll() { return []; },
    getTotalLength() { return 100; },
    getPointAtLength() { return { x: 0, y: 0 }; }
  };
  Object.defineProperty(el, "innerHTML", {
    get() { return el._innerHTML; },
    set(v) { el._innerHTML = String(v ?? ""); if (!el._innerHTML) children.length = 0; }
  });
  el.classList = makeClassList(el);
  return el;
}

function extractMainScript(html) {
  const matches = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  const main = matches.filter(m => !m[0].includes('type="application/x-leaflet"')).pop();
  if (!main) throw new Error("Could not find main <script> block in index.html");
  return main[1];
}

export function loadApp(options = {}) {
  const html = fs.readFileSync(INDEX_PATH, "utf8");
  const scriptCode = extractMainScript(html);

  const storageMap = new Map();
  if (options.initialStorage) {
    for (const [k, v] of Object.entries(options.initialStorage)) {
      storageMap.set(k, typeof v === "string" ? v : JSON.stringify(v));
    }
  }
  const localStorage = {
    getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
    setItem(k, v) { storageMap.set(k, String(v)); },
    removeItem(k) { storageMap.delete(k); },
    clear() { storageMap.clear(); }
  };

  const sessionMap = new Map();
  if (options.initialSession) {
    for (const [k, v] of Object.entries(options.initialSession)) {
      sessionMap.set(k, typeof v === "string" ? v : JSON.stringify(v));
    }
  }
  const sessionStorage = {
    getItem(k) { return sessionMap.has(k) ? sessionMap.get(k) : null; },
    setItem(k, v) { sessionMap.set(k, String(v)); },
    removeItem(k) { sessionMap.delete(k); },
    clear() { sessionMap.clear(); }
  };

  const domCache = new Map();
  const getEl = (sel) => {
    if (!domCache.has(sel)) {
      const el = makeElement("div");
      if (sel.startsWith("#")) el.id = sel.slice(1);
      domCache.set(sel, el);
    }
    return domCache.get(sel);
  };

  const document = {
    documentElement: { lang: "en", dataset: {}, style: { setProperty() {} } },
    head: makeElement("head"),
    body: makeElement("body"),
    querySelector: getEl,
    querySelectorAll() { return []; },
    getElementById(id) { return id === "leafletJs" ? null : getEl("#" + id); },
    createElement: makeElement,
    createTextNode(text) { return { nodeType: 3, textContent: String(text ?? "") }; },
    addEventListener() {}
  };

  const fetchImpl = options.fetch || (async () => ({
    ok: false,
    status: 503,
    text: async () => "mock fetch default",
    json: async () => ({})
  }));

  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    Error,
    Promise,
    AbortController,
    URL,
    Blob,
    encodeURIComponent,
    decodeURIComponent,
    isFinite,
    isNaN,
    parseInt,
    parseFloat,
    performance: { now: () => Date.now() },
    setTimeout(fn, ms) {
      const t = globalThis.setTimeout(fn, ms);
      if (ms >= 5000 && t && typeof t.unref === "function") t.unref();
      return t;
    },
    clearTimeout: globalThis.clearTimeout,
    setInterval(fn, ms) {
      const t = globalThis.setInterval(fn, ms);
      if (t && typeof t.unref === "function") t.unref();
      return t;
    },
    clearInterval: globalThis.clearInterval,
    requestAnimationFrame() { return 0; },
    cancelAnimationFrame() {},
    matchMedia() { return { matches: true }; },
    navigator: Object.assign({ geolocation: null, vibrate: null, onLine: true }, options.navigator || {}),
    document,
    localStorage,
    sessionStorage,
    fetch: fetchImpl
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.innerWidth = 1280;
  sandbox.innerHeight = 720;
  sandbox.scrollTo = () => {};
  sandbox.addEventListener = () => {};
  if (options.sharedEndpoint) {
    sandbox.CBW_AI_ENDPOINT = options.sharedEndpoint;
  }
  if (options.mockLeaflet) {
    sandbox.L = options.mockLeaflet;
  }

  const fastSleepSnippet = options.fastSleep === false ? "" : "\nv5Sleep = () => Promise.resolve();\n";
  const exportTail = fastSleepSnippet + `
;globalThis.__cbw = {
  getState: () => ({ lang, uiTheme, skin, minutes, place, mood, moodKey, weather, walk, xp, combo, aiEnhancementEnabled, lastAiErr, lastPrompt, lastRaw }),
  setState: (s) => {
    if ("lang" in s) lang = s.lang;
    if ("uiTheme" in s) uiTheme = s.uiTheme;
    if ("skin" in s) skin = s.skin;
    if ("minutes" in s) minutes = s.minutes;
    if ("place" in s) place = s.place;
    if ("mood" in s) mood = s.mood;
    if ("moodKey" in s) moodKey = s.moodKey;
    if ("weather" in s) weather = s.weather;
    if ("walk" in s) walk = s.walk;
  },
  store,
  V5_DEFAULT_MODE,
  V5_SYSTEM,
  V5_LOCAL_MISSION_DB,
  v5IsAiEnabled,
  v5SetAiEnabled,
  v5GetCustomEndpoint,
  v5GetSharedEndpoint,
  v5IsAllowedByokUrl,
  v5GetByok,
  v5SetByok,
  v5ClearByok,
  v5Haversine,
  v5AdminName,
  v5MergeCandidates,
  v5SelectCandidates,
  v5FetchCandidates,
  v5BuildPrompt,
  v5MatchCand,
  v5ParseAI,
  v5CallAI,
  v5CacheKey,
  v5ReadCache,
  v5WriteCache,
  v5HasOrigin,
  v5FetchRoute,
  v5FetchTable,
  v5BestOrderFor,
  v5BestFive,
  v5RepairFive,
  v5FitMinutes,
  v5LocalContext,
  v5SelectLocalMission,
  v5ClassifyAiError,
  v5LocalWalk,
  v5RealWalk,
  fallbackWalk,
  generate,
  finalizeGeneratedWalk,
  badgeTextAndClass,
  renderWalk,
  renderMap,
  renderAiPanel,
  stopEl,
  renderByokStatus,
  applyLang,
  applyUiTheme,
  drawCard
};
`;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(scriptCode + exportTail, ctx, { filename: "index.html#<script>" });

  return {
    app: sandbox.__cbw,
    sandbox,
    domCache,
    localStorage,
    sessionStorage,
    setFetch(fn) { sandbox.fetch = fn; }
  };
}

export function plain(v) {
  return JSON.parse(JSON.stringify(v));
}
