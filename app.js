/* ============================================
   De Bike Sletten - Shared UI helpers + Store stub

   De échte Store staat in db.js (Supabase). Dit bestand
   definieert een fallback-stub die WEIGERT te schrijven
   zodat we nooit per ongeluk in localStorage belanden.

   Schema (mapt 1-op-1 op de Supabase tabellen):
     member { id, createdAt, name, role, category, photo, bio }
     ride   { id, createdAt, date, name, distance, durationMin,
              cafe, participants[], photos[], notes }
   ============================================ */

/* ---------- One-time cleanup van legacy localStorage ----------
   Oude versies sloegen mock data en eigen ritten in localStorage op.
   Wis dat hier definitief — Supabase is nu de waarheid.            */
try {
  localStorage.removeItem("fietsclub.members.v1");
  localStorage.removeItem("fietsclub.rides.v1");
  localStorage.removeItem("fietsclub.seeded.v1");
} catch (_) {}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

const IMMUTABLE_FIELDS = ["id", "createdAt"];

function stripImmutable(patch) {
  const out = { ...patch };
  for (const k of IMMUTABLE_FIELDS) delete out[k];
  return out;
}

/* ---------- Stub Store ----------
   db.js overschrijft `window.Store` met een Supabase-versie.
   Als db.js niet kan laden (geen config.js / geen netwerk),
   blijft DEZE stub staan: lezen geeft lege arrays, schrijven
   gooit een error met duidelijke uitleg.                         */

const Store = {
  isRemote: false,
  _notReady() {
    const msg = "❌ Niet verbonden met Supabase. Check config.js (lokaal) of de Vercel env vars (online).";
    console.error(msg);
    if (typeof toast === "function") toast(msg);
    throw new Error("Supabase not configured");
  },
  async init() { /* no-op fallback */ },
  getMembers() { return []; },
  getRides()   { return []; },
  getMember()  { return null; },
  getRide()    { return null; },
  async addMember()    { this._notReady(); },
  async updateMember() { this._notReady(); },
  async removeMember() { this._notReady(); },
  async addRide()      { this._notReady(); },
  async updateRide()   { this._notReady(); },
  async removeRide()   { this._notReady(); },
  async resetAll()     { this._notReady(); },
};

/* ---------- Stats helpers ---------- */

const Stats = {
  totals(rides = Store.getRides()) {
    const r = { rides: rides.length, km: 0, minutes: 0, cafe: 0 };
    for (const ride of rides) {
      r.km += Number(ride.distance) || 0;
      r.minutes += Number(ride.durationMin) || 0;
      r.cafe += Number(ride.cafe) || 0;
    }
    r.hours = r.minutes / 60;
    r.avgSpeed = r.hours ? r.km / r.hours : 0;
    r.avgCafe = r.rides ? r.cafe / r.rides : 0;
    return r;
  },

  /** Returns map of memberId -> aggregated stats */
  perMember(members = Store.getMembers(), rides = Store.getRides()) {
    const map = {};
    for (const m of members) {
      map[m.id] = { id: m.id, name: m.name, rides: 0, km: 0, minutes: 0 };
    }
    for (const ride of rides) {
      for (const pid of ride.participants || []) {
        if (!map[pid]) continue;
        map[pid].rides += 1;
        map[pid].km += Number(ride.distance) || 0;
        map[pid].minutes += Number(ride.durationMin) || 0;
      }
    }
    for (const v of Object.values(map)) {
      v.hours = v.minutes / 60;
      v.avgSpeed = v.hours ? v.km / v.hours : 0;
    }
    return map;
  },

  /** Group rides per ISO month, returns sorted array {month, km, rides} */
  perMonth(rides = Store.getRides()) {
    const buckets = {};
    for (const r of rides) {
      const m = (r.date || "").slice(0, 7);
      if (!m) continue;
      if (!buckets[m]) buckets[m] = { month: m, km: 0, rides: 0 };
      buckets[m].km += Number(r.distance) || 0;
      buckets[m].rides += 1;
    }
    return Object.values(buckets).sort((a, b) => a.month.localeCompare(b.month));
  },
};

/* ---------- Format helpers ---------- */

const fmt = {
  km(n)   { return (Number(n) || 0).toLocaleString("nl-BE", { maximumFractionDigits: 1 }) + " km"; },
  hours(n){ return (Number(n) || 0).toLocaleString("nl-BE", { maximumFractionDigits: 1 }) + " u"; },
  speed(n){ return (Number(n) || 0).toLocaleString("nl-BE", { maximumFractionDigits: 1 }) + " km/u"; },
  euro(n) { return "€ " + (Number(n) || 0).toLocaleString("nl-BE", { maximumFractionDigits: 2 }); },
  int(n)  { return (Math.round(Number(n) || 0)).toLocaleString("nl-BE"); },
  date(d) {
    if (!d) return "";
    const dt = new Date(d);
    return dt.toLocaleDateString("nl-BE", { day: "2-digit", month: "short", year: "numeric" });
  },
  duration(min) {
    const h = Math.floor(min / 60);
    const m = Math.round(min % 60);
    return h ? `${h}u ${m.toString().padStart(2,"0")}` : `${m} min`;
  },
};

/* ---------- Image helpers ----------
 * Read a File and return a resized JPEG data URL.
 * Keeps localStorage from blowing up: longest side ≤ maxSize px,
 * JPEG quality 0.85 → ~80–200 KB per foto.
 */

function fileToResizedDataURL(file, maxSize = 1280, quality = 0.85) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      return reject(new Error("Geen afbeelding"));
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          const ratio = Math.min(maxSize / width, maxSize / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL("image/jpeg", quality));
        } catch (err) { reject(err); }
      };
      img.onerror = () => reject(new Error("Kon afbeelding niet laden"));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error("Kon bestand niet lezen"));
    reader.readAsDataURL(file);
  });
}

async function filesToDataURLs(fileList, maxSize = 1280, quality = 0.85) {
  const out = [];
  for (const f of fileList) {
    try {
      out.push(await fileToResizedDataURL(f, maxSize, quality));
    } catch (e) {
      console.warn("Foto overgeslagen:", f.name, e);
    }
  }
  return out;
}

/* ---------- Modal helpers ---------- */

const Modal = {
  open(id) {
    const el = typeof id === "string" ? document.getElementById(id) : id;
    if (!el) return;
    el.classList.add("show");
    el.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");

    if (!el._escHandler) {
      el._escHandler = (e) => { if (e.key === "Escape") Modal.close(el); };
      document.addEventListener("keydown", el._escHandler);
    }
    if (!el._backdropHandler) {
      el._backdropHandler = (e) => { if (e.target === el) Modal.close(el); };
      el.addEventListener("click", el._backdropHandler);
    }
    el.querySelectorAll("[data-modal-close]").forEach(btn => {
      btn.onclick = () => Modal.close(el);
    });

    const focusTarget = el.querySelector("[data-autofocus], input, select, textarea, button");
    if (focusTarget) setTimeout(() => focusTarget.focus(), 50);
  },
  close(id) {
    const el = typeof id === "string" ? document.getElementById(id) : id;
    if (!el) return;
    el.classList.remove("show");
    el.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    if (el._escHandler) {
      document.removeEventListener("keydown", el._escHandler);
      el._escHandler = null;
    }
  },
};

/* ---------- Lightbox ---------- */

function openLightbox(srcs, startIndex = 0) {
  if (!Array.isArray(srcs)) srcs = [srcs];
  if (srcs.length === 0) return;

  let i = Math.max(0, Math.min(startIndex, srcs.length - 1));

  const overlay = document.createElement("div");
  overlay.className = "lightbox";
  overlay.innerHTML = `
    <button class="lightbox-close" aria-label="Sluiten">×</button>
    <button class="lightbox-nav lightbox-prev" aria-label="Vorige">‹</button>
    <img class="lightbox-img" alt="" />
    <button class="lightbox-nav lightbox-next" aria-label="Volgende">›</button>
    <div class="lightbox-counter"></div>
  `;
  document.body.appendChild(overlay);

  const img = overlay.querySelector(".lightbox-img");
  const counter = overlay.querySelector(".lightbox-counter");
  const update = () => {
    img.src = srcs[i];
    counter.textContent = srcs.length > 1 ? `${i + 1} / ${srcs.length}` : "";
    overlay.querySelector(".lightbox-prev").style.visibility = srcs.length > 1 ? "visible" : "hidden";
    overlay.querySelector(".lightbox-next").style.visibility = srcs.length > 1 ? "visible" : "hidden";
  };
  update();

  const close = () => {
    document.removeEventListener("keydown", onKey);
    overlay.remove();
  };
  const prev = () => { i = (i - 1 + srcs.length) % srcs.length; update(); };
  const next = () => { i = (i + 1) % srcs.length; update(); };

  function onKey(e) {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") prev();
    else if (e.key === "ArrowRight") next();
  }
  document.addEventListener("keydown", onKey);

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });
  overlay.querySelector(".lightbox-close").addEventListener("click", close);
  overlay.querySelector(".lightbox-prev").addEventListener("click", prev);
  overlay.querySelector(".lightbox-next").addEventListener("click", next);

  requestAnimationFrame(() => overlay.classList.add("show"));
}

/* ---------- Toast notification ---------- */

function toast(message, type = "") {
  let el = document.querySelector(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.className = "toast show " + type;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { el.className = "toast " + type; }, 2500);
}

/* ---------- Mobile nav toggle ---------- */

function initNav() {
  const toggle = document.querySelector(".nav-toggle");
  const links = document.querySelector(".nav-links");
  if (toggle && links) {
    toggle.addEventListener("click", () => links.classList.toggle("open"));
  }
}

/* ---------- Animate counters on load ---------- */

function animateCount(el, end, opts = {}) {
  const duration = opts.duration || 900;
  const decimals = opts.decimals ?? 0;
  const prefix = opts.prefix || "";
  const suffix = opts.suffix || "";
  const start = 0;
  const t0 = performance.now();
  function tick(now) {
    const p = Math.min(1, (now - t0) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    const v = start + (end - start) * eased;
    el.textContent = prefix + v.toLocaleString("nl-BE", {
      minimumFractionDigits: decimals, maximumFractionDigits: decimals
    }) + suffix;
    if (p < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* ---------- Connection-status banner ---------- */

function diagnoseConnection() {
  const reasons = [];
  if (typeof window.SUPABASE_URL === "undefined") {
    reasons.push("config.js niet geladen (404 — buildCommand niet gerund?)");
  } else {
    if (!window.SUPABASE_URL) reasons.push("SUPABASE_URL is leeg in config.js");
    if (!window.SUPABASE_KEY) reasons.push("SUPABASE_KEY is leeg in config.js");
  }
  if (typeof supabase === "undefined" || !supabase.createClient) {
    reasons.push("Supabase JS library niet geladen (CDN geblokkeerd?)");
  }
  if (window.Store && window.Store.isRemote !== true) {
    if (reasons.length === 0) {
      reasons.push("Store werd niet door db.js overschreven (script load order?)");
    }
  }
  return reasons;
}

function showConnectionBanner() {
  if (document.getElementById("connection-banner")) return;
  const reasons = diagnoseConnection();
  const list = reasons.map(r => `<li>${r}</li>`).join("");
  const b = document.createElement("div");
  b.id = "connection-banner";
  b.innerHTML = `
    <div><strong>⚠️ Niet verbonden met Supabase — wijzigingen worden NIET opgeslagen.</strong></div>
    <ul style="margin:.4rem 0 .2rem; padding-left:1.4rem; text-align:left; max-width:760px; margin-left:auto; margin-right:auto;">
      ${list}
    </ul>
    <div style="font-size:.82rem; opacity:.85;">
      Vercel: <code>Settings → Environment Variables</code> + <code>Deployments → ... → Redeploy</code>.
      Open <code>console</code> (F12) voor meer detail.
    </div>`;
  document.body.prepend(b);
  console.error("[connection]", reasons);
}

/* ---------- Bootstrap ---------- */

document.addEventListener("DOMContentLoaded", () => {
  initNav();
  // db.js laadt na app.js. Geef het een tick om window.Store
  // te overschrijven, en check daarna of de Supabase-versie er staat.
  setTimeout(() => {
    if (!window.Store || window.Store.isRemote !== true) {
      showConnectionBanner();
    }
  }, 0);
});
