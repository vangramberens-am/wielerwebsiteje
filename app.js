/* ============================================
   De Bike Sletten - Shared data layer & UI helpers
   ============================================ */

const STORAGE_KEYS = {
  members: "fietsclub.members.v1",
  rides:   "fietsclub.rides.v1",
  seeded:  "fietsclub.seeded.v1",
};

/* ---------- Storage helpers ---------- */

function load(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    console.error("Kon niet laden:", key, e);
    return fallback;
  }
}

function save(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ---------- Public data API ----------
 * Schema (mapt straks 1-op-1 op Supabase tabellen):
 *   member { id, createdAt, name, role, category, photo, bio }
 *   ride   { id, createdAt, date, name, distance, durationMin,
 *            cafe, participants[], photos[], notes }
 *
 *  - `id` en `createdAt` zijn IMMUTABLE — worden bij update genegeerd
 *    zodat ze als primary key / audit-kolom kunnen dienen in Supabase.
 *  - Alle andere velden zijn vrij bewerkbaar.
 */

const IMMUTABLE_FIELDS = ["id", "createdAt"];

function stripImmutable(patch) {
  const out = { ...patch };
  for (const k of IMMUTABLE_FIELDS) delete out[k];
  return out;
}

const Store = {
  getMembers() { return load(STORAGE_KEYS.members); },
  getRides()   { return load(STORAGE_KEYS.rides); },

  getMember(id) { return this.getMembers().find(m => m.id === id) || null; },
  getRide(id)   { return this.getRides().find(r => r.id === id) || null; },

  saveMembers(list) { save(STORAGE_KEYS.members, list); },
  saveRides(list)   { save(STORAGE_KEYS.rides, list); },

  addMember(member) {
    const list = this.getMembers();
    const record = { id: uid(), createdAt: new Date().toISOString(), ...stripImmutable(member) };
    list.push(record);
    this.saveMembers(list);
    return record;
  },

  updateMember(id, patch) {
    const list = this.getMembers();
    const idx = list.findIndex(m => m.id === id);
    if (idx < 0) return null;
    list[idx] = { ...list[idx], ...stripImmutable(patch) };
    this.saveMembers(list);
    return list[idx];
  },

  removeMember(id) {
    this.saveMembers(this.getMembers().filter(m => m.id !== id));
  },

  addRide(ride) {
    const list = this.getRides();
    const record = { id: uid(), createdAt: new Date().toISOString(), ...stripImmutable(ride) };
    list.push(record);
    this.saveRides(list);
    return record;
  },

  updateRide(id, patch) {
    const list = this.getRides();
    const idx = list.findIndex(r => r.id === id);
    if (idx < 0) return null;
    list[idx] = { ...list[idx], ...stripImmutable(patch) };
    this.saveRides(list);
    return list[idx];
  },

  removeRide(id) {
    this.saveRides(this.getRides().filter(r => r.id !== id));
  },

  resetAll() {
    localStorage.removeItem(STORAGE_KEYS.members);
    localStorage.removeItem(STORAGE_KEYS.rides);
    localStorage.removeItem(STORAGE_KEYS.seeded);
  },
};

/* ---------- Seed data (only once) ---------- */

function seedIfEmpty() {
  if (localStorage.getItem(STORAGE_KEYS.seeded)) return;

  const now = new Date().toISOString();
  const mk = (data) => ({ id: uid(), createdAt: now, photo: "", ...data });

  const seedMembers = [
    mk({ name: "Sam Vandecruys", role: "Voorzitter", category: "A",
         bio: "Oprichter en hardste trapper van het peloton. Drinkt zijn pintjes met evenveel plezier." }),
    mk({ name: "Piet De Maegd", role: "Penningmeester", category: "B",
         bio: "Houdt zowel de kassa als de kilometerstand bij. Nooit te beroerd voor een tussensprint." }),
    mk({ name: "Lukas Verhulst", role: "Materiaalmeester", category: "B",
         bio: "Bij elke lekke band paraat. Sleutelt liever dan dat hij sneller fietst." }),
    mk({ name: "Tom Janssens", role: "Wegkapitein", category: "A",
         bio: "Kent elke koersweg in een straal van 100 km. Lacht je uit in de laatste klim." }),
    mk({ name: "Marc Peeters", role: "Lid", category: "C",
         bio: "Rijdt voor het plezier en blijft langer aan de toog dan op het zadel." }),
    mk({ name: "Jonas Claes", role: "Lid", category: "B",
         bio: "Jongste lid, oudste benen. Trekt de groep recht als het moet." }),
  ];

  const ids = seedMembers.map(m => m.id);
  const today = new Date();
  function dayOffset(n) {
    const d = new Date(today); d.setDate(today.getDate() - n);
    return d.toISOString().slice(0, 10);
  }
  const mkRide = (data) => ({ id: uid(), createdAt: now, photos: [], ...data });

  const seedRides = [
    mkRide({ date: dayOffset(2),  name: "Rondje Vlaamse Ardennen", distance: 92.4, durationMin: 195, cafe: 48,  participants: [ids[0], ids[1], ids[2], ids[3], ids[5]], notes: "Stevige wind op de Oude Kwaremont." }),
    mkRide({ date: dayOffset(9),  name: "Heuvelrit Limburg",       distance: 78.1, durationMin: 168, cafe: 36,  participants: [ids[0], ids[2], ids[3], ids[4]], notes: "Mooi weer, eindigde met frietjes." }),
    mkRide({ date: dayOffset(16), name: "Vlakke training",         distance: 64.8, durationMin: 130, cafe: 28,  participants: [ids[1], ids[2], ids[3], ids[5]], notes: "Tempo-rit met kop-en-staart." }),
    mkRide({ date: dayOffset(23), name: "Kustrit Oostende",        distance: 110.5, durationMin: 245, cafe: 62, participants: [ids[0], ids[1], ids[3], ids[4], ids[5]], notes: "Wind in de rug heen, in het gezicht terug." }),
    mkRide({ date: dayOffset(30), name: "Korte herstelrit",        distance: 42.0, durationMin: 95,  cafe: 22,  participants: [ids[0], ids[2], ids[5]], notes: "Café Den Hoek bezocht." }),
    mkRide({ date: dayOffset(37), name: "Toer van de Voerstreek",  distance: 105.3, durationMin: 240, cafe: 55, participants: [ids[0], ids[1], ids[2], ids[3], ids[4], ids[5]], notes: "Volledig peloton present." }),
  ];

  Store.saveMembers(seedMembers);
  Store.saveRides(seedRides);
  localStorage.setItem(STORAGE_KEYS.seeded, "1");
}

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

/* ---------- Bootstrap ---------- */

document.addEventListener("DOMContentLoaded", () => {
  seedIfEmpty();
  initNav();
});
