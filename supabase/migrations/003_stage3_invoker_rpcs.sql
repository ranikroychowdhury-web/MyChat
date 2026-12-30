-- Switch create_server and regenerate_server_invite to SECURITY INVOKER
-- so RLS policies govern all writes directly without elevated privileges.

create or replace function public.create_server(
  p_name text,
  p_description text default '',
  p_icon_color text default 'from-violet-600 to-indigo-600'
)
returns uuid
language plpgsql
security invoker
set search_path = public, private
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_clean_name text := trim(coalesce(p_name, ''));
  v_short text;
  v_invite text;
  v_server_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 60 then
    raise exception 'Server name must be between 2 and 60 characters';
  end if;

  v_short := upper(
    coalesce(
      nullif(regexp_replace(
        (select string_agg(left(word, 1), '') from unnest(regexp_split_to_array(v_clean_name, '\s+')) with ordinality as t(word, ord) where ord <= 2),
        '[^A-Za-z0-9]', '', 'g'
      ), ''),
      'MC'
    )
  );

  v_invite := v_short || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.servers (name, short_name, description, icon_color, invite_code, owner_id)
  values (v_clean_name, left(v_short, 3), coalesce(trim(p_description), ''), coalesce(p_icon_color, 'from-violet-600 to-indigo-600'), v_invite, v_user_id)
  returning id into v_server_id;

  insert into public.server_members (server_id, user_id, role)
  values (v_server_id, v_user_id, 'Owner');

  insert into public.channels (server_id, name, category, type, is_private, topic, position, created_by)
  values
    (v_server_id, 'general', 'Text Channels', 'text', false, coalesce(nullif(trim(p_description), ''), 'Welcome to ' || v_clean_name || '!'), 0, v_user_id),
    (v_server_id, 'Voice Lobby', 'Voice Rooms', 'voice', false, 'Hangout voice & video room', 1, v_user_id);

  return v_server_id;
end;
$$;

create or replace function public.regenerate_server_invite(p_server_id uuid)
returns text
language plpgsql
security invoker
set search_path = public, private
as $$
declare
  v_short text;
  v_new_code text;
begin
  if not private.has_server_role(p_server_id, array['Owner', 'Admin']) then
    raise exception 'Only server owners and admins can regenerate invite codes';
  end if;

  select short_name into v_short from public.servers where id = p_server_id;
  if v_short is null then
    raise exception 'Server not found';
  end if;

  v_new_code := v_short || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  update public.servers
  set invite_code = v_new_code
  where id = p_server_id;

  return v_new_code;
end;
$$;
