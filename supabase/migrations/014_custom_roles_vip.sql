-- 014_custom_roles_vip.sql
-- Expand server_members role check constraint to support 'VIP' / Squad role,
-- ensure server owners hold the 'Owner' role, and keep RLS aligned.

ALTER TABLE public.server_members
  DROP CONSTRAINT IF EXISTS server_members_role_check;

ALTER TABLE public.server_members
  ADD CONSTRAINT server_members_role_check
  CHECK (role = ANY (ARRAY['Owner'::text, 'Admin'::text, 'Moderator'::text, 'VIP'::text, 'Member'::text]));

DROP POLICY IF EXISTS "Owners and admins can update member roles" ON public.server_members;
CREATE POLICY "Owners and admins can update member roles"
  ON public.server_members
  FOR UPDATE
  USING (
    (private.has_server_role(server_id, ARRAY['Owner'::text]) AND (user_id <> (SELECT auth.uid())))
    OR (private.has_server_role(server_id, ARRAY['Admin'::text]) AND (role = ANY (ARRAY['Moderator'::text, 'VIP'::text, 'Member'::text])))
  )
  WITH CHECK (
    private.has_server_role(server_id, ARRAY['Owner'::text])
    OR (private.has_server_role(server_id, ARRAY['Admin'::text]) AND (role = ANY (ARRAY['Admin'::text, 'Moderator'::text, 'VIP'::text, 'Member'::text])))
  );

DROP POLICY IF EXISTS "Members can leave or be removed by authorized roles" ON public.server_members;
CREATE POLICY "Members can leave or be removed by authorized roles"
  ON public.server_members
  FOR DELETE
  USING (
    ((user_id = (SELECT auth.uid())) AND (role <> 'Owner'::text))
    OR (private.has_server_role(server_id, ARRAY['Owner'::text]) AND (user_id <> (SELECT auth.uid())))
    OR (private.has_server_role(server_id, ARRAY['Admin'::text]) AND (role = ANY (ARRAY['Moderator'::text, 'VIP'::text, 'Member'::text])))
  );

UPDATE public.server_members sm
SET role = 'Owner'
FROM public.servers s
WHERE sm.server_id = s.id
  AND sm.user_id = s.owner_id
  AND sm.role <> 'Owner';
