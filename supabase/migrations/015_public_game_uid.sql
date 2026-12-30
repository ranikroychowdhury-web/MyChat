-- 015_public_game_uid.sql
-- Add public_game_uid column to profiles so members can display a 1-tap copyable Game UID on their profile card.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS public_game_uid text NOT NULL DEFAULT '';
