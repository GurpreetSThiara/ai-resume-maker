-- Fixes "infinite recursion detected in policy for relation profiles".
-- Run in the Supabase dashboard: SQL Editor.

-- STEP 1. Run this on its own first and keep a copy of the result.
-- It lists the policies that step 2 removes.
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'profiles';

-- STEP 2. Replace every policy on profiles with own-row rules. The website and
-- app only ever read or write the signed-in user's own row. If step 1 shows a
-- rule you still need (for example admin access), do not run this as it is.
begin;

do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'profiles' loop
    execute format('drop policy %I on public.profiles', p.policyname);
  end loop;
end $$;

alter table public.profiles enable row level security;

create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);
create policy "Users can insert own profile" on public.profiles
  for insert with check (auth.uid() = id);
create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

commit;
