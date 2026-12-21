create type app_role as enum ('superadmin','admin','maintainer');
create type lead_status as enum ('new','contacted','qualified','converted','unqualified','archived');

create table profiles (id uuid primary key references auth.users on delete cascade, full_name text, email text not null,
  role app_role not null default 'maintainer', status text not null default 'active' check (status in ('active','inactive')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table websites (id uuid primary key default gen_random_uuid(), name text not null, domain text not null unique,
  website_url text, description text, status text not null default 'active' check (status in ('active','inactive')),
  created_by uuid references profiles, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);
create table website_users (id uuid primary key default gen_random_uuid(), website_id uuid not null references websites,
  user_id uuid not null references profiles on delete cascade, assigned_role app_role not null check (assigned_role <> 'superadmin'),
  can_edit_leads boolean not null default true, can_export boolean not null default false,
  created_at timestamptz not null default now(), unique (website_id, user_id));
create table api_keys (id uuid primary key default gen_random_uuid(), website_id uuid not null references websites, name text not null,
  key_prefix text not null, key_hash text not null unique, status text not null default 'active' check (status in ('active','disabled','revoked')),
  last_used_at timestamptz, expires_at timestamptz, created_by uuid references profiles, created_at timestamptz not null default now(), revoked_at timestamptz);
create table leads (id uuid primary key default gen_random_uuid(), website_id uuid not null references websites,
  form_name text not null, first_name text, last_name text, email text, phone text, message text, page_url text, page_source text,
  lead_source text, inquiry_type text, custom_fields jsonb not null default '{}', tracking_data jsonb not null default '{}',
  raw_payload jsonb not null, status lead_status not null default 'new', idempotency_key text,
  submitted_at timestamptz not null default now(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (website_id, idempotency_key));
create index on leads (website_id, submitted_at desc);
create index on leads (website_id, status);
create table lead_notes (id uuid primary key default gen_random_uuid(), lead_id uuid not null references leads on delete cascade,
  user_id uuid not null references profiles, note text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index on lead_notes (lead_id);
create table api_logs (id uuid primary key default gen_random_uuid(), website_id uuid references websites, api_key_id uuid references api_keys,
  endpoint text not null, request_method text not null, response_status int not null, error_message text, created_at timestamptz not null default now());
create index on api_logs (website_id, created_at desc);
create table audit_logs (id uuid primary key default gen_random_uuid(), user_id uuid, action text not null, resource_type text not null,
  resource_id uuid, metadata jsonb, created_at timestamptz not null default now());
create table rate_limits (api_key_id uuid references api_keys on delete cascade, window_start timestamptz, hits int not null default 1,
  primary key (api_key_id, window_start));

create function hit_rate_limit(p_key uuid, p_max int) returns boolean language sql security definer set search_path = public as $$
  insert into rate_limits as r values (p_key, date_trunc('minute', now()))
  on conflict (api_key_id, window_start) do update set hits = r.hits + 1 returning hits <= p_max $$;
create function is_super() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'superadmin' and status = 'active') $$;
create function site_role(w uuid) returns app_role language sql stable security definer set search_path = public as $$
  select wu.assigned_role from website_users wu join profiles p on p.id = wu.user_id join websites s on s.id = wu.website_id
  where wu.website_id = w and wu.user_id = auth.uid() and p.status = 'active' and s.deleted_at is null $$;
create function can_edit(w uuid) returns boolean language sql stable security definer set search_path = public as $$
  select is_super() or coalesce(site_role(w) = 'admin', false)
    or (site_role(w) is not null and exists (select 1 from website_users where website_id = w and user_id = auth.uid() and can_edit_leads)) $$;
create function manages(w uuid) returns boolean language sql stable set search_path = public as $$
  select is_super() or coalesce(site_role(w) = 'admin', false) $$;

create function new_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into profiles (id, email) values (new.id, new.email); return new; end $$;
create trigger on_auth_user after insert on auth.users for each row execute function new_profile();

create function guard_site() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and not is_super() and (new.deleted_at, new.domain) is distinct from (old.deleted_at, old.domain)
  then raise exception 'Only a superadmin can archive a site or change its domain'; end if;
  new.updated_at = now(); return new;
end $$;
create trigger guard before update on websites for each row execute function guard_site();

create function touch() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger touch before update on leads for each row execute function touch();
create trigger touch before update on lead_notes for each row execute function touch();
create trigger touch before update on profiles for each row execute function touch();

create function audit() returns trigger language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if tg_op = 'DELETE' then r = to_jsonb(old); else r = to_jsonb(new); end if;
  -- last_used_at updates come from the API (no user) and are not admin actions
  if auth.uid() is not null then
    insert into audit_logs (user_id, action, resource_type, resource_id, metadata)
    values (auth.uid(), tg_op, tg_table_name, (r->>'id')::uuid, r - 'key_hash');
  end if;
  return null;
end $$;
create trigger audit after insert or update or delete on websites for each row execute function audit();
create trigger audit after insert or update or delete on website_users for each row execute function audit();
create trigger audit after insert or update or delete on api_keys for each row execute function audit();

do $$ declare t text; begin
  foreach t in array array['profiles','websites','website_users','api_keys','leads','lead_notes','api_logs','audit_logs','rate_limits']
  loop execute format('alter table %I enable row level security', t); end loop;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke execute on function hit_rate_limit from public, anon, authenticated;
grant execute on function hit_rate_limit to service_role;
grant all on all tables in schema public to service_role;
grant select on profiles, websites, website_users, leads, lead_notes, api_logs, audit_logs to authenticated;
grant update (full_name) on profiles to authenticated;
grant insert, update on websites to authenticated;
grant insert, update, delete on website_users to authenticated;
grant select (id, website_id, name, key_prefix, status, last_used_at, expires_at, created_by, created_at, revoked_at) on api_keys to authenticated;
grant insert, update (name, status, revoked_at) on api_keys to authenticated;
grant update (status) on leads to authenticated;
grant insert on lead_notes to authenticated;

create policy read on profiles for select to authenticated using (id = auth.uid() or is_super()
  or exists (select 1 from website_users wu where wu.user_id = profiles.id and site_role(wu.website_id) = 'admin'));
create policy self on profiles for update to authenticated using (id = auth.uid());
create policy read on websites for select to authenticated using (is_super() or site_role(id) is not null);
create policy add on websites for insert to authenticated with check (is_super());
create policy edit on websites for update to authenticated using (manages(id));
create policy read on website_users for select to authenticated using (user_id = auth.uid() or manages(website_id));
create policy write on website_users for all to authenticated
  using (is_super() or (site_role(website_id) = 'admin' and assigned_role = 'maintainer'))
  with check (is_super() or (site_role(website_id) = 'admin' and assigned_role = 'maintainer'));
create policy read on api_keys for select to authenticated using (manages(website_id));
create policy add on api_keys for insert to authenticated with check (manages(website_id));
create policy edit on api_keys for update to authenticated using (manages(website_id) and revoked_at is null);
create policy read on leads for select to authenticated using (is_super() or site_role(website_id) is not null);
create policy edit on leads for update to authenticated using (can_edit(website_id));
create policy read on lead_notes for select to authenticated using (exists (select 1 from leads l where l.id = lead_id));
create policy add on lead_notes for insert to authenticated with check (user_id = auth.uid()
  and exists (select 1 from leads l where l.id = lead_id and can_edit(l.website_id)));
create policy read on api_logs for select to authenticated using (manages(website_id));
create policy read on audit_logs for select to authenticated using (is_super());
