-- Also guard signups made directly against Supabase Auth.
create or replace function public.require_gov_email(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  email text := lower(coalesce(event->'user'->>'email', ''));
begin
  if length(email) > 254 or length(split_part(email, '@', 1)) > 64
     or email !~ '^[a-z0-9_%+-]+([.][a-z0-9_%+-]+)*@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?[.])+gov$' then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403, 'message', 'Use a valid .gov email address.'
    ));
  end if;
  return '{}'::jsonb;
end;
$$;

revoke execute on function public.require_gov_email(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.require_gov_email(jsonb) to supabase_auth_admin;
