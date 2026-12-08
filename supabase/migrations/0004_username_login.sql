-- 0004_username_login.sql
-- Dukungan kolom username unik pada public.profiles (tanpa hardcoded password di repo)

alter table public.profiles
  add column if not exists username text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_username_format_check'
  ) then
    alter table public.profiles
      add constraint profiles_username_format_check
      check (
        username is null
        or (
          char_length(trim(username)) between 2 and 64
          and username ~ '^[a-zA-Z0-9._-]+$'
        )
      );
  end if;
end $$;

create unique index if not exists profiles_username_unique_idx
  on public.profiles (lower(username))
  where username is not null;

-- Lookup email dari username untuk proses sign-in
create or replace function public.resolve_login_email(p_username text)
returns text
language sql
stable
security definer
set search_path = public, auth
as $$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.username) = lower(trim(coalesce(p_username, '')))
    and p.is_active = true
  limit 1;
$$;

revoke all on function public.resolve_login_email(text) from public;
grant execute on function public.resolve_login_email(text) to anon, authenticated;
