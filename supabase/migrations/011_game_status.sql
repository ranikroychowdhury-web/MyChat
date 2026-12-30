-- ============================================================================
-- MyChat — Custom Game Status & Squad Presence Sync
-- ============================================================================

-- 1. Add status_state ('online' | 'in_game' | 'lfg' | 'afk') and ensure custom_status is nullable
alter table public.profiles
  add column if not exists status_state text not null default 'online';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_status_state_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_status_state_check
      check (status_state in ('online', 'in_game', 'lfg', 'afk'));
  end if;
end $$;

alter table public.profiles
  add column if not exists custom_status text;

alter table public.profiles
  alter column custom_status drop not null;

alter table public.profiles
  alter column custom_status set default null;

-- 2. Enable full replica identity + realtime publication for cross-device status sync
alter table public.profiles replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;
