-- Opening trainer: table for each person's finished practice sessions.
-- Paste into Supabase > SQL Editor and press Run (once).

create table if not exists public.sessions (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  started_at timestamptz not null,
  data       jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.sessions enable row level security;
grant select, insert, update, delete on public.sessions to authenticated;

-- People can only see and change their own sessions.
create policy "own sessions" on public.sessions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- If someone has turned on two-step verification, their data needs a two-step sign-in.
create policy "two-step when turned on" on public.sessions
  as restrictive for all to authenticated
  using (
    array[(select auth.jwt() ->> 'aal')] <@ (
      select case when count(id) > 0 then array['aal2'] else array['aal1', 'aal2'] end
      from auth.mfa_factors
      where (select auth.uid()) = user_id and status = 'verified'
    )
  );
