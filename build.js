// Vercel build step — leest de Supabase env vars en schrijft config.js
// dat bij elke pagina geladen wordt.
//
// Verwachte env vars (Vercel → Project Settings → Environment Variables):
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY   (of SUPBASE_SERVICE_ROLE_KEY — beide ondersteund)

const fs = require("fs");

const url =
  process.env.SUPABASE_URL ||
  process.env.SUPBASE_URL ||
  "";

const key =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPBASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  "";

if (!url || !key) {
  console.warn("⚠️  build.js: SUPABASE_URL of *_KEY ontbreekt — config.js krijgt lege waardes.");
}

const out = `// Auto-gegenereerd door build.js bij Vercel deploy. NIET committen.
window.SUPABASE_URL = ${JSON.stringify(url)};
window.SUPABASE_KEY = ${JSON.stringify(key)};
window.__buildInfo = {
  builtAt: ${JSON.stringify(new Date().toISOString())},
  urlSet:  ${JSON.stringify(Boolean(url))},
  keyLen:  ${JSON.stringify(key.length)},
};
console.log("[config.js]", window.__buildInfo);
`;

fs.writeFileSync("config.js", out);
console.log(`✓ config.js geschreven (URL: ${url ? "set" : "MISSING"}, KEY: ${key ? "set" : "MISSING"})`);
