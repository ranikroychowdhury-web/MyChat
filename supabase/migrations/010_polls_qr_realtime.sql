-- ============================================================================
-- MyChat — Ensure Realtime Replica Identity & Unique Vote Guard for Polls & QR
-- ============================================================================

alter table public.polls replica identity full;
alter table public.poll_votes replica identity full;
alter table public.qr_login_sessions replica identity full;

create unique index if not exists idx_poll_votes_unique_choice
  on public.poll_votes(poll_id, user_id, option_id);
