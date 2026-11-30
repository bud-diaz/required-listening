-- Artist/unit requests submitted from the About tab's "Suggest an artist" form.
--
-- This is the one place the local-first app sends family-typed text to the server, so the surface
-- is deliberately narrow: the table is unreadable and unwritable by clients (RLS on, no policies,
-- grants revoked) and the only way in is the submit_unit_request RPC below, which validates every
-- field, is idempotent on a client-generated id, and can be switched off with a kill switch.
set search_path = connected_families, public;

alter table connected_families.feature_flags
  add column if not exists unit_requests_enabled boolean not null default true;

create table if not exists connected_families.unit_requests (
  id uuid primary key default gen_random_uuid(),
  client_request_id uuid not null unique,
  created_at timestamptz not null default now(),
  request_type text not null
    check (request_type in ('artist', 'album', 'genre-era', 'theme', 'other')),
  subject text not null check (char_length(subject) between 1 and 120),
  why text check (why is null or char_length(why) between 1 and 1000),
  must_hear text check (must_hear is null or char_length(must_hear) between 1 and 500),
  listener_age text
    check (listener_age is null or listener_age in ('under-6', '6-9', '10-12', '13-15', '16-plus', 'mixed')),
  lane text check (lane is null or lane in ('younger', 'guided', 'full')),
  contact_name text check (contact_name is null or char_length(contact_name) between 1 and 80),
  contact_email text check (
    contact_email is null
    or (char_length(contact_email) <= 254 and contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
  ),
  platform text check (platform is null or char_length(platform) <= 16),
  app_version text check (app_version is null or char_length(app_version) <= 32),
  submitted_by uuid
);

create index if not exists unit_requests_created_at_idx on connected_families.unit_requests (created_at);
create index if not exists unit_requests_submitted_by_idx
  on connected_families.unit_requests (submitted_by, created_at)
  where submitted_by is not null;

alter table connected_families.unit_requests enable row level security;
-- 0005 grants SELECT on new tables to `authenticated` by default; requests are never client-readable.
revoke all on connected_families.unit_requests from anon, authenticated;

create or replace function connected_families.submit_unit_request(
  p_client_request_id uuid,
  p_request_type text,
  p_subject text,
  p_why text default null,
  p_must_hear text default null,
  p_listener_age text default null,
  p_lane text default null,
  p_contact_name text default null,
  p_contact_email text default null,
  p_platform text default null,
  p_app_version text default null
)
returns uuid
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare
  id_ uuid;
  uid_ uuid := auth.uid();
begin
  if p_client_request_id is null then raise exception 'invalid unit request'; end if;

  if not coalesce(
    (select ff.unit_requests_enabled from connected_families.feature_flags ff where ff.id = true),
    false
  ) then
    raise exception 'unit-requests-disabled';
  end if;

  -- Idempotent replay: a retried submission returns the original row without counting again.
  select ur.id into id_ from connected_families.unit_requests ur
    where ur.client_request_id = p_client_request_id;
  if id_ is not null then return id_; end if;

  -- Light abuse guard. The form needs no account, so the global cap is the backstop.
  if (select count(*) from connected_families.unit_requests ur
        where ur.created_at > now() - interval '1 hour') >= 500
     or (uid_ is not null and (select count(*) from connected_families.unit_requests ur
        where ur.submitted_by = uid_ and ur.created_at > now() - interval '1 hour') >= 10) then
    raise exception 'rate-limited';
  end if;

  begin
    insert into connected_families.unit_requests (
      client_request_id, request_type, subject, why, must_hear, listener_age, lane,
      contact_name, contact_email, platform, app_version, submitted_by
    ) values (
      p_client_request_id,
      btrim(p_request_type),
      btrim(p_subject),
      nullif(btrim(p_why), ''),
      nullif(btrim(p_must_hear), ''),
      nullif(btrim(p_listener_age), ''),
      nullif(btrim(p_lane), ''),
      nullif(btrim(p_contact_name), ''),
      lower(nullif(btrim(p_contact_email), '')),
      nullif(btrim(p_platform), ''),
      nullif(btrim(p_app_version), ''),
      uid_
    )
    on conflict (client_request_id) do nothing
    returning id into id_;
  exception when check_violation or not_null_violation then
    raise exception 'invalid unit request';
  end;

  if id_ is null then
    select ur.id into id_ from connected_families.unit_requests ur
      where ur.client_request_id = p_client_request_id;
  end if;
  return id_;
end;
$$;

revoke all on function connected_families.submit_unit_request(
  uuid, text, text, text, text, text, text, text, text, text, text
) from public;
grant execute on function connected_families.submit_unit_request(
  uuid, text, text, text, text, text, text, text, text, text, text
) to anon, authenticated;
