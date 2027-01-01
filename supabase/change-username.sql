-- Lets a signed-in user change their username and keep logging in with it.
create or replace function public.change_my_username(input_username text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  new_name text := lower(trim(coalesce(input_username, '')));
  new_email text := new_name || '@konnet.app';
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if new_name !~ '^[a-z0-9_]{3,20}$' or new_name like 'pending\_%' then
    raise exception 'Use 3-20 letters, numbers or underscores.';
  end if;
  if exists (select 1 from public.profiles where lower(username) = new_name and id <> auth.uid())
     or exists (select 1 from auth.users where lower(email) = new_email and id <> auth.uid()) then
    raise exception 'That username is already taken.';
  end if;
  update public.profiles set username = new_name where id = auth.uid();
  -- Password accounts sign in with username@konnet.app; Google emails stay as they are.
  update auth.identities set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(new_email))
    where user_id = auth.uid() and provider = 'email' and identity_data ->> 'email' like '%@konnet.app';
  update auth.users set
    email = case when email like '%@konnet.app' then new_email else email end,
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('username', new_name)
    where id = auth.uid();
end $$;
revoke all on function public.change_my_username(text) from public, anon;
grant execute on function public.change_my_username(text) to authenticated;
