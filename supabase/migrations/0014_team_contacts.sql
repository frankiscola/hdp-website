-- Private contact address per student team, used by the "Contact team" button.
create table if not exists public.team_contacts (
  team_id uuid primary key references public.teams (id) on delete cascade,
  email text not null check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  updated_at timestamptz not null default now()
);
alter table public.team_contacts enable row level security;
create policy "admins can manage team contacts" on public.team_contacts
  for all using (public.is_admin()) with check (public.is_admin());
revoke all on public.team_contacts from anon;
grant select, insert, update, delete on public.team_contacts to authenticated;
grant select on public.team_contacts to service_role;

-- Send log for rate limiting; reachable only with the service-role key.
create table if not exists public.team_contact_log (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null,
  team_id uuid not null references public.teams (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.team_contact_log enable row level security;
revoke all on public.team_contact_log from anon, authenticated;
grant select, insert on public.team_contact_log to service_role;

-- Tells the site WHICH teams can be contacted, never the address.
create or replace function public.contactable_team_ids()
returns setof uuid language sql security definer set search_path = public stable
as $$ select team_id from public.team_contacts $$;
grant execute on function public.contactable_team_ids() to anon, authenticated;
