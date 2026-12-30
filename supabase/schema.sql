-- ── Tresor Cloud Sync Schema ─────────────────────────────────
-- Run this entire file in your Supabase project's SQL Editor.
-- Dashboard → SQL Editor → New query → paste → Run

-- ── profiles ─────────────────────────────────────────────────
create table if not exists profiles (
  id                  text primary key,
  user_id             uuid references auth.users(id) on delete cascade not null,
  name                text not null,
  avatar              text not null default '',
  color               text not null,
  password_hash       text,
  auto_lock_minutes   integer not null default 5,
  updated_at          timestamptz not null default now()
);

alter table profiles enable row level security;

create policy "own profiles only" on profiles
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ── documents ────────────────────────────────────────────────
create table if not exists documents (
  id              text primary key,
  profile_id      text references profiles(id) on delete cascade not null,
  user_id         uuid references auth.users(id) on delete cascade not null,
  name            text not null,
  folder_id       text not null,
  tags            text[] not null default '{}',
  notes           text not null default '',
  original_name   text not null,
  date_added      text not null,
  file_type       text not null,
  file_size       bigint not null default 0,
  expiration_date text,
  encrypted       boolean not null default false,
  doc_number      text,
  storage_path    text,
  updated_at      timestamptz not null default now()
);

alter table documents enable row level security;

create policy "own documents only" on documents
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ── folders ──────────────────────────────────────────────────
create table if not exists folders (
  id          text primary key,
  profile_id  text references profiles(id) on delete cascade not null,
  user_id     uuid references auth.users(id) on delete cascade not null,
  name        text not null,
  updated_at  timestamptz not null default now()
);

alter table folders enable row level security;

create policy "own folders only" on folders
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ── kits ─────────────────────────────────────────────────────
create table if not exists kits (
  id          text primary key,
  profile_id  text references profiles(id) on delete cascade not null,
  user_id     uuid references auth.users(id) on delete cascade not null,
  name        text not null,
  doc_ids     text[] not null default '{}',
  updated_at  timestamptz not null default now()
);

alter table kits enable row level security;

create policy "own kits only" on kits
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ── activity_log ─────────────────────────────────────────────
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

create index if not exists activity_log_profile_idx
  on activity_log (profile_id, timestamp desc);

alter publication supabase_realtime add table profiles, documents, folders, kits, activity_log;

-- ── Storage bucket ───────────────────────────────────────────
-- 50 MB per file limit; private bucket (no public URLs)
insert into storage.buckets (id, name, public, file_size_limit)
values ('tresor-files', 'tresor-files', false, 52428800)
on conflict (id) do nothing;

create policy "upload own files" on storage.objects
  for insert with check (
    bucket_id = 'tresor-files'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "read own files" on storage.objects
  for select using (
    bucket_id = 'tresor-files'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "delete own files" on storage.objects
  for delete using (
    bucket_id = 'tresor-files'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "update own files" on storage.objects
  for update using (
    bucket_id = 'tresor-files'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
