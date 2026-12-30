-- ============================================================================
-- MyChat — Stage 6 Fix: Persistent Voice Room Participants + Realtime Sync
-- ============================================================================

create table if not exists public.voice_participants (
  room_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  room_type text not null default 'channel' check (room_type in ('channel', 'dm')),
  muted boolean not null default false,
  deafened boolean not null default false,
  camera_on boolean not null default false,
  screen_sharing boolean not null default false,
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create index if not exists idx_voice_participants_room on public.voice_participants(room_id);
create index if not exists idx_voice_participants_user on public.voice_participants(user_id);

grant select, insert, update, delete on public.voice_participants to authenticated;

alter table public.voice_participants enable row level security;

drop policy if exists "Authorized users can view voice participants" on public.voice_participants;
create policy "Authorized users can view voice participants"
  on public.voice_participants
  for select
  to authenticated
  using (
    (room_type = 'channel' and private.can_access_channel(room_id))
    or (room_type = 'dm' and private.can_access_dm_thread(room_id))
  );

drop policy if exists "Users can join authorized voice rooms" on public.voice_participants;
create policy "Users can join authorized voice rooms"
  on public.voice_participants
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      (room_type = 'channel' and private.can_access_channel(room_id))
      or (room_type = 'dm' and private.can_access_dm_thread(room_id))
    )
  );

drop policy if exists "Users can update their own voice state" on public.voice_participants;
create policy "Users can update their own voice state"
  on public.voice_participants
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can leave voice rooms" on public.voice_participants;
create policy "Users can leave voice rooms"
  on public.voice_participants
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

drop trigger if exists voice_participants_set_updated_at on public.voice_participants;
create trigger voice_participants_set_updated_at
  before update on public.voice_participants
  for each row
  execute function public.set_updated_at();

alter table public.voice_participants replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'voice_participants'
  ) then
    alter publication supabase_realtime add table public.voice_participants;
  end if;
end $$;
