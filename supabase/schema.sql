-- EMPEREUR CRIMSON — schéma multi-tenant
create extension if not exists pgcrypto;
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free','creator','business')),
  created_at timestamptz not null default now()
);
create table if not exists public.whatsapp_numbers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  phone_number_id text not null unique,
  waba_id text,
  access_token_enc text not null,
  status text not null default 'pending' check (status in ('pending','active','paused','error')),
  created_at timestamptz not null default now()
);
create table if not exists public.message_events (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  phone_number_id text not null,
  direction text not null check(direction in ('inbound','outbound')),
  command text,
  status text not null default 'received',
  created_at timestamptz not null default now()
);
create index if not exists message_events_owner_created_idx on public.message_events(owner_id,created_at desc);
alter table public.profiles enable row level security;
alter table public.whatsapp_numbers enable row level security;
alter table public.message_events enable row level security;
drop policy if exists "profile owner read" on public.profiles;
create policy "profile owner read" on public.profiles for select to authenticated using ((select auth.uid())=id);
drop policy if exists "number owner read" on public.whatsapp_numbers;
create policy "number owner read" on public.whatsapp_numbers for select to authenticated using ((select auth.uid())=owner_id);
drop policy if exists "events owner read" on public.message_events;
create policy "events owner read" on public.message_events for select to authenticated using ((select auth.uid())=owner_id);
create or replace function public.handle_new_user() returns trigger language plpgsql security invoker set search_path=public as $$
begin insert into public.profiles(id) values(new.id) on conflict(id) do nothing; return new; end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();
grant select on public.profiles,public.whatsapp_numbers,public.message_events to authenticated;
