-- ============================================================================
-- MyChat — Stage 2: Authentication, User Profiles & Settings Schema with RLS
-- ============================================================================

-- 1. Profiles table (public profile info for authenticated MyChat users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null,
  tag text not null default '#0001',
  avatar_color text not null default 'from-violet-500 to-fuchsia-500',
  avatar_initials text not null default 'MC',
  avatar_url text,
  banner_color text not null default 'from-violet-700 via-purple-600 to-fuchsia-600',
  status text not null default 'online' check (status in ('online', 'idle', 'dnd', 'offline')),
  custom_status text not null default '',
  bio text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. User Settings table (private per-user preferences)
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme_accent text not null default 'violet' check (theme_accent in ('violet', 'fuchsia', 'indigo')),
  compact_mode boolean not null default false,
  show_online_status boolean not null default true,
  allow_dms_from_server_members boolean not null default true,
  friend_requests_from_everyone boolean not null default true,
  desktop_notifications boolean not null default true,
  sound_effects boolean not null default true,
  mention_badges boolean not null default true,
  noise_suppression boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 3. Explicit Data API table grants + Row Level Security (RLS)
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.user_settings to authenticated;

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;

-- Profiles RLS policies (using initplan-friendly (select auth.uid()))
drop policy if exists "Authenticated users can view profiles" on public.profiles;
create policy "Authenticated users can view profiles"
  on public.profiles
  for select
  to authenticated
  using (true);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- User Settings RLS policies (strictly private to owner)
drop policy if exists "Users can view their own settings" on public.user_settings;
create policy "Users can view their own settings"
  on public.user_settings
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own settings" on public.user_settings;
create policy "Users can insert their own settings"
  on public.user_settings
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own settings" on public.user_settings;
create policy "Users can update their own settings"
  on public.user_settings
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 4. Automatic updated_at timestamp trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row
  execute function public.set_updated_at();

-- 5. Automatically create profile + default settings when a user registers
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_username text;
  clean_username text;
  final_username text;
  raw_display text;
  initials text;
  random_tag text;
begin
  raw_display := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    split_part(coalesce(new.email, 'User'), '@', 1)
  );

  raw_username := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    raw_display
  );

  clean_username := lower(regexp_replace(raw_username, '[^a-zA-Z0-9_.]', '_', 'g'));
  if length(clean_username) < 3 then
    clean_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;

  if exists (select 1 from public.profiles where username = clean_username) then
    final_username := left(clean_username, 18) || '_' || substr(replace(new.id::text, '-', ''), 1, 4);
  else
    final_username := left(clean_username, 24);
  end if;

  initials := upper(left(regexp_replace(raw_display, '[^a-zA-Z0-9]', '', 'g'), 2));
  if length(initials) = 0 then
    initials := 'MC';
  end if;

  random_tag := '#' || lpad(((abs(hashtext(new.id::text)) % 9000) + 1000)::text, 4, '0');

  insert into public.profiles (
    id,
    username,
    display_name,
    tag,
    avatar_initials
  )
  values (
    new.id,
    final_username,
    raw_display,
    random_tag,
    initials
  )
  on conflict (id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();
