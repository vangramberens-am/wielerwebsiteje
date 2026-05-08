/* ============================================================
   db.js — Supabase-backed Store
   Vervangt de localStorage Store uit app.js wanneer
   window.SUPABASE_URL + window.SUPABASE_KEY beschikbaar zijn
   (config.js is geladen vóór dit bestand).

   Behoudt dezelfde API als de oude Store zodat de pagina's
   minimale wijzigingen nodig hebben:
       Store.init()                   → eenmalig na page-load
       Store.getMembers() / getRides() → synchroon (uit cache)
       Store.getMember(id) / getRide(id)
       Store.addMember(m)             → async, returnt record
       Store.updateMember(id, patch)  → async
       Store.removeMember(id)         → async
       (idem voor rides)
       Store.resetAll()               → async, leegt alles
   ============================================================ */

(function () {
  if (!window.SUPABASE_URL || !window.SUPABASE_KEY) {
    console.warn("[db.js] Supabase config niet gevonden — Store.init() faalt.");
    return;
  }
  if (typeof supabase === "undefined" || !supabase.createClient) {
    console.error("[db.js] Supabase JS-client niet geladen.");
    return;
  }

  const client = supabase.createClient(window.SUPABASE_URL, window.SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const PHOTOS_BUCKET = "photos";
  const IMMUTABLE = ["id", "createdAt"];

  // In-memory cache zodat lees-API synchroon kan blijven.
  const cache = {
    members: [],
    rides: [],
    initialized: false,
  };

  // ---------- helpers ----------

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function stripImmutable(o) {
    const out = { ...o };
    for (const k of IMMUTABLE) delete out[k];
    return out;
  }

  function memberFromRow(r) {
    return {
      id: r.id,
      createdAt: r.created_at,
      name: r.name,
      role: r.role || "Lid",
      category: r.category,
      photo: r.photo || "",
      bio: r.bio || "",
    };
  }

  function memberToRow(m) {
    return {
      id: m.id,
      created_at: m.createdAt,
      name: m.name,
      role: m.role || "Lid",
      category: m.category || "B",
      photo: m.photo || null,
      bio: m.bio || null,
    };
  }

  function rideFromRow(r, participantsByRide) {
    return {
      id: r.id,
      createdAt: r.created_at,
      date: r.date,
      name: r.name,
      distance: Number(r.distance) || 0,
      durationMin: Number(r.duration_min) || 0,
      cafe: Number(r.cafe) || 0,
      notes: r.notes || "",
      photos: Array.isArray(r.photos) ? r.photos : [],
      participants: participantsByRide[r.id] || [],
    };
  }

  function rideToRow(r) {
    return {
      id: r.id,
      created_at: r.createdAt,
      date: r.date,
      name: r.name,
      distance: Number(r.distance) || 0,
      duration_min: parseInt(r.durationMin, 10) || 0,
      cafe: Number(r.cafe) || 0,
      notes: r.notes || null,
      photos: r.photos || [],
    };
  }

  // upload data-URL naar Storage; URL'en blijven ongewijzigd
  async function uploadPhotoIfNeeded(src, prefix) {
    if (!src) return src;
    if (!src.startsWith("data:")) return src; // al een URL

    const blob = await (await fetch(src)).blob();
    const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
    const path = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error } = await client.storage
      .from(PHOTOS_BUCKET)
      .upload(path, blob, { contentType: blob.type, upsert: false });
    if (error) {
      console.error("[db.js] storage upload failed:", error);
      throw error;
    }

    const { data } = client.storage.from(PHOTOS_BUCKET).getPublicUrl(path);
    return data.publicUrl;
  }

  async function uploadAll(srcs, prefix) {
    return Promise.all((srcs || []).map((s) => uploadPhotoIfNeeded(s, prefix)));
  }

  // ---------- Store API ----------

  const Store = {
    isRemote: true,

    async init() {
      const [mRes, rRes, pRes] = await Promise.all([
        client.from("members").select("*").order("created_at", { ascending: true }),
        client.from("rides").select("*").order("date", { ascending: false }),
        client.from("ride_participants").select("*"),
      ]);
      if (mRes.error) throw mRes.error;
      if (rRes.error) throw rRes.error;
      if (pRes.error) throw pRes.error;

      const partsByRide = {};
      for (const row of pRes.data || []) {
        (partsByRide[row.ride_id] ||= []).push(row.member_id);
      }

      cache.members = (mRes.data || []).map(memberFromRow);
      cache.rides = (rRes.data || []).map((r) => rideFromRow(r, partsByRide));
      cache.initialized = true;
    },

    getMembers() { return cache.members.slice(); },
    getRides()   { return cache.rides.slice(); },
    getMember(id) { return cache.members.find((m) => m.id === id) || null; },
    getRide(id)   { return cache.rides.find((r) => r.id === id) || null; },

    saveMembers() {}, // legacy no-op
    saveRides()   {},

    async addMember(input) {
      const m = stripImmutable(input);
      m.photo = await uploadPhotoIfNeeded(m.photo, "members");
      const record = { id: uid(), createdAt: new Date().toISOString(), ...m };

      const { error } = await client.from("members").insert(memberToRow(record));
      if (error) throw error;

      cache.members.push(record);
      return record;
    },

    async updateMember(id, patch) {
      const existing = this.getMember(id);
      if (!existing) return null;
      const clean = stripImmutable(patch);
      if (clean.photo !== undefined) {
        clean.photo = await uploadPhotoIfNeeded(clean.photo, "members");
      }
      const merged = { ...existing, ...clean };
      const { error } = await client
        .from("members")
        .update(memberToRow(merged))
        .eq("id", id);
      if (error) throw error;

      Object.assign(existing, merged);
      return existing;
    },

    async removeMember(id) {
      const { error } = await client.from("members").delete().eq("id", id);
      if (error) throw error;
      cache.members = cache.members.filter((m) => m.id !== id);
    },

    async addRide(input) {
      const r = stripImmutable(input);
      r.photos = await uploadAll(r.photos, "rides");
      const record = {
        id: uid(),
        createdAt: new Date().toISOString(),
        ...r,
        participants: r.participants || [],
      };

      const { error } = await client.from("rides").insert(rideToRow(record));
      if (error) throw error;

      if (record.participants.length) {
        const rows = record.participants.map((mid) => ({
          ride_id: record.id,
          member_id: mid,
        }));
        const { error: pErr } = await client.from("ride_participants").insert(rows);
        if (pErr) throw pErr;
      }

      cache.rides.unshift(record);
      return record;
    },

    async updateRide(id, patch) {
      const existing = this.getRide(id);
      if (!existing) return null;
      const clean = stripImmutable(patch);
      if (clean.photos !== undefined) {
        clean.photos = await uploadAll(clean.photos, "rides");
      }
      const merged = { ...existing, ...clean };

      const { error } = await client
        .from("rides")
        .update(rideToRow(merged))
        .eq("id", id);
      if (error) throw error;

      // sync participants als ze zijn meegegeven
      if (clean.participants) {
        const { error: dErr } = await client
          .from("ride_participants")
          .delete()
          .eq("ride_id", id);
        if (dErr) throw dErr;

        if (clean.participants.length) {
          const rows = clean.participants.map((mid) => ({
            ride_id: id,
            member_id: mid,
          }));
          const { error: iErr } = await client.from("ride_participants").insert(rows);
          if (iErr) throw iErr;
        }
      }

      Object.assign(existing, merged);
      return existing;
    },

    async removeRide(id) {
      // ride_participants heeft on delete cascade
      const { error } = await client.from("rides").delete().eq("id", id);
      if (error) throw error;
      cache.rides = cache.rides.filter((r) => r.id !== id);
    },

    async resetAll() {
      const r1 = await client.from("ride_participants").delete().neq("ride_id", "");
      if (r1.error) throw r1.error;
      const r2 = await client.from("rides").delete().neq("id", "");
      if (r2.error) throw r2.error;
      const r3 = await client.from("members").delete().neq("id", "");
      if (r3.error) throw r3.error;
      cache.members = [];
      cache.rides = [];
    },
  };

  // overschrijf eventuele localStorage-Store uit app.js
  window.Store = Store;
})();
