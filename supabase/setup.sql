-- ============================================================
-- De Bike Sletten — Supabase database setup
-- ============================================================
-- HOE TE GEBRUIKEN:
--   1. Open je Supabase project in https://app.supabase.com
--   2. Sidebar → SQL Editor → New query
--   3. Plak dit volledige bestand
--   4. Klik "Run" (of Ctrl+Enter)
--   5. Maak nadien via UI Storage → New Bucket → naam "photos", public ✅
--
-- Het script is idempotent: je kan het opnieuw runnen zonder schade.
-- ============================================================


-- ============================================================
-- 1) TABELLEN
-- ============================================================

create table if not exists public.members (
  id           text        primary key,
  created_at   timestamptz not null default now(),
  name         text        not null,
  role         text        not null default 'Lid',
  category     text        not null check (category in ('A','B','C')),
  photo        text,
  bio          text
);

create table if not exists public.rides (
  id           text        primary key,
  created_at   timestamptz not null default now(),
  date         date        not null,
  name         text        not null,
  distance     numeric     not null default 0,
  duration_min int         not null default 0,
  cafe         numeric     not null default 0,
  notes        text,
  photos       text[]      not null default '{}'::text[]
);

create table if not exists public.ride_participants (
  ride_id   text references public.rides(id)   on delete cascade,
  member_id text references public.members(id) on delete cascade,
  primary key (ride_id, member_id)
);


-- ============================================================
-- 2) INDEXES (sneller filteren)
-- ============================================================

create index if not exists idx_rides_date on public.rides (date desc);
create index if not exists idx_rp_member  on public.ride_participants (member_id);


-- ============================================================
-- 3) ROW LEVEL SECURITY
--    - Iedereen (anon)              → mag LEZEN
--    - Ingelogde users (authenticated) → mogen alles
-- ============================================================

alter table public.members           enable row level security;
alter table public.rides             enable row level security;
alter table public.ride_participants enable row level security;

-- read voor iedereen
drop policy if exists "public read members" on public.members;
drop policy if exists "public read rides"   on public.rides;
drop policy if exists "public read rp"      on public.ride_participants;

create policy "public read members" on public.members           for select using (true);
create policy "public read rides"   on public.rides             for select using (true);
create policy "public read rp"      on public.ride_participants for select using (true);

-- write enkel voor ingelogde leden
drop policy if exists "auth write members" on public.members;
drop policy if exists "auth write rides"   on public.rides;
drop policy if exists "auth write rp"      on public.ride_participants;

create policy "auth write members" on public.members
  for all using (auth.role() = 'authenticated')
         with check (auth.role() = 'authenticated');

create policy "auth write rides" on public.rides
  for all using (auth.role() = 'authenticated')
         with check (auth.role() = 'authenticated');

create policy "auth write rp" on public.ride_participants
  for all using (auth.role() = 'authenticated')
         with check (auth.role() = 'authenticated');


-- ============================================================
-- 4) STORAGE POLICIES voor de "photos" bucket
--
--    De bucket zelf moet via de UI worden aangemaakt
--    (Storage → New Bucket → Name: photos → Public ✅).
--    De policies hieronder regelen lees/schrijfrechten.
-- ============================================================

drop policy if exists "public read photos"   on storage.objects;
drop policy if exists "auth upload photos"   on storage.objects;
drop policy if exists "auth update photos"   on storage.objects;
drop policy if exists "auth delete photos"   on storage.objects;

-- iedereen mag foto's lezen (bucket is sowieso public)
create policy "public read photos"
  on storage.objects for select
  using (bucket_id = 'photos');

-- enkel ingelogde gebruikers mogen uploaden
create policy "auth upload photos"
  on storage.objects for insert
  with check (bucket_id = 'photos' and auth.role() = 'authenticated');

-- enkel ingelogde gebruikers mogen wijzigen
create policy "auth update photos"
  on storage.objects for update
  using      (bucket_id = 'photos' and auth.role() = 'authenticated')
  with check (bucket_id = 'photos' and auth.role() = 'authenticated');

-- enkel ingelogde gebruikers mogen verwijderen
create policy "auth delete photos"
  on storage.objects for delete
  using (bucket_id = 'photos' and auth.role() = 'authenticated');


-- ============================================================
-- KLAAR. Volgende stappen in de UI:
--   - Storage → New bucket "photos" (public)
--   - Authentication → Providers → Email AAN, "Confirm email" UIT
--   - Authentication → Users → Add user voor elk vriend
--   - Project Settings → API → kopieer "Project URL" + "anon key"
-- ============================================================
