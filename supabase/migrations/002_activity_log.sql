-- ── Activity log cloud sync ──────────────────────────────────
-- Makes the per-profile activity log sync across every device on the
-- account. Run this in your Supabase project's SQL Editor.
-- Dashboard → SQL Editor → New query → paste → Run

create table if not exists activity_log (
  id          text primary key,
  profile_id  text references profiles(id) on delete cascade not null,
  user_id     uuid references auth.users(id) on delete cascade not null,
  action      text not null,
  doc_name    text not null,
  device      text not null default '',
  timestamp   timestamptz not null,
  created_at  timestamptz not null default now()
);

alter table activity_log enable row level security;

create policy "own activity only" on activity_log
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Newest-first reads per profile
create index if not exists activity_log_profile_idx
  on activity_log (profile_id, timestamp desc);

-- Stream inserts/deletes to other signed-in devices in real time
alter publication supabase_realtime add table activity_log;
