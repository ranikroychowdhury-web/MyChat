-- ============================================================================
-- MyChat — Stage 8: Help & Support Tickets with Admin RLS
-- ============================================================================

-- 1. Add non-escalatable admin flag to profiles (owner account marked as admin)
alter table public.profiles
  add column if not exists is_admin boolean not null default false;

update public.profiles
set is_admin = true
where id = 'becab5c8-186c-4f11-a8f8-71b02f083169';

create or replace function public.prevent_profile_admin_escalation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.is_admin is distinct from old.is_admin
     and current_user in ('anon', 'authenticated') then
    raise exception 'Only database administrators can modify admin privileges';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_admin_escalation on public.profiles;
create trigger profiles_prevent_admin_escalation
  before update on public.profiles
  for each row
  execute function public.prevent_profile_admin_escalation();

create or replace function private.is_support_admin()
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_admin = true
  );
$$;

revoke all on function private.is_support_admin() from public, anon;
grant execute on function private.is_support_admin() to authenticated;

-- 2. Support Tickets table
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (
    category in ('Audio/Video Issue', 'Account/DP', 'Bug Report', 'Feature Request')
  ),
  subject text not null check (char_length(trim(subject)) between 2 and 140),
  description text not null check (char_length(trim(description)) between 5 and 2000),
  device_info text not null default '',
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  admin_reply text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_support_tickets_user_id on public.support_tickets(user_id, created_at desc);
create index if not exists idx_support_tickets_status on public.support_tickets(status, created_at desc);

grant select, insert, update, delete on public.support_tickets to authenticated;

alter table public.support_tickets enable row level security;

drop policy if exists "Users can view own tickets and admins view all" on public.support_tickets;
create policy "Users can view own tickets and admins view all"
  on public.support_tickets
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_support_admin()
  );

drop policy if exists "Users can create their own support tickets" on public.support_tickets;
create policy "Users can create their own support tickets"
  on public.support_tickets
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'open'
    and admin_reply = ''
  );

drop policy if exists "Admins can update and reply to support tickets" on public.support_tickets;
create policy "Admins can update and reply to support tickets"
  on public.support_tickets
  for update
  to authenticated
  using (private.is_support_admin())
  with check (private.is_support_admin());

drop policy if exists "Admins can delete support tickets" on public.support_tickets;
create policy "Admins can delete support tickets"
  on public.support_tickets
  for delete
  to authenticated
  using (private.is_support_admin());

drop trigger if exists support_tickets_set_updated_at on public.support_tickets;
create trigger support_tickets_set_updated_at
  before update on public.support_tickets
  for each row
  execute function public.set_updated_at();

alter table public.support_tickets replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'support_tickets'
  ) then
    alter publication supabase_realtime add table public.support_tickets;
  end if;
end $$;
