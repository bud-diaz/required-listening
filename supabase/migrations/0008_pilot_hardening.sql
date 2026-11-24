-- Connected Families Phase 5: privacy-preserving pilot operations.
-- This table intentionally has no free-form metadata column. It cannot hold reflection/crate text,
-- pairing codes, push tokens, child nicknames, content titles, or destination URLs.
set search_path = connected_families, public;

create table if not exists connected_families.operational_events (
  id bigint generated always as identity primary key,
  family_id uuid references connected_families.families (id) on delete cascade,
  actor_auth_user_id uuid references auth.users (id) on delete set null,
  actor_role text not null check (actor_role in ('caregiver', 'listener', 'unbound')),
  event_type text not null check (event_type in ('sync', 'pairing', 'blocked-release')),
  outcome text not null check (outcome in ('succeeded', 'failed', 'offline', 'revoked', 'blocked')),
  reason_code text not null,
  platform text not null check (platform in ('ios', 'android', 'web', 'unknown')),
  app_version text not null check (char_length(app_version) between 1 and 32),
  created_at timestamptz not null default now()
);

create index if not exists operational_events_created_at_idx
  on connected_families.operational_events (created_at desc);
create index if not exists operational_events_family_created_idx
  on connected_families.operational_events (family_id, created_at desc);

alter table connected_families.operational_events enable row level security;
revoke all on connected_families.operational_events from anon, authenticated;
revoke all on sequence connected_families.operational_events_id_seq from anon, authenticated;

create or replace function connected_families.record_operational_event(
  p_event_type text,
  p_outcome text,
  p_reason_code text default 'none',
  p_platform text default 'unknown',
  p_app_version text default 'unknown'
)
returns void
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare
  family_ uuid;
  role_ text := 'unbound';
  reason_ text;
  platform_ text;
  version_ text;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  if p_event_type not in ('sync', 'pairing', 'blocked-release') then
    raise exception 'unsupported operational event';
  end if;
  if p_outcome not in ('succeeded', 'failed', 'offline', 'revoked', 'blocked') then
    raise exception 'unsupported operational outcome';
  end if;

  -- Only known categorical reasons survive. Never persist an exception message or user input.
  reason_ := case when p_reason_code in (
    'none', 'network', 'timeout', 'unauthorized', 'revoked', 'rate-limited', 'expired',
    'wrong-code', 'already-claimed', 'content-missing', 'content-withdrawn',
    'editorial-not-approved', 'lane-mismatch', 'content-notes-unacknowledged',
    'app-version-incompatible', 'destination-policy-invalid', 'destination-provider-invalid',
    'destination-url-invalid', 'destination-host-invalid',
    'destination-is-not-an-exact-recording', 'destination-approval-incomplete', 'unknown'
  ) then p_reason_code else 'unknown' end;
  platform_ := case when p_platform in ('ios', 'android', 'web') then p_platform else 'unknown' end;
  version_ := left(coalesce(nullif(trim(p_app_version), ''), 'unknown'), 32);

  select fm.family_id into family_
  from connected_families.family_members fm
  where fm.auth_user_id = auth.uid();
  if family_ is not null then
    role_ := 'caregiver';
  else
    -- Include the most recent revoked membership so a reachable server can record revocation.
    select dm.family_id into family_
    from connected_families.device_memberships dm
    where dm.auth_user_id = auth.uid()
    order by (dm.status = 'active') desc, dm.created_at desc
    limit 1;
    if family_ is not null then role_ := 'listener'; end if;
  end if;

  -- Bound retry storms without collecting payloads or identifiers beyond the authenticated actor.
  if exists (
    select 1 from connected_families.operational_events oe
    where oe.actor_auth_user_id = auth.uid()
      and oe.event_type = p_event_type and oe.outcome = p_outcome and oe.reason_code = reason_
      and oe.created_at > now() - interval '5 minutes'
  ) then return; end if;

  insert into connected_families.operational_events
    (family_id, actor_auth_user_id, actor_role, event_type, outcome, reason_code, platform, app_version)
  values (family_, auth.uid(), role_, p_event_type, p_outcome, reason_, platform_, version_);
end;
$$;

create or replace function connected_families.cleanup_operational_events()
returns integer
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare
  removed_ integer;
begin
  delete from connected_families.operational_events where created_at < now() - interval '30 days';
  get diagnostics removed_ = row_count;
  return removed_;
end;
$$;

revoke all on function connected_families.record_operational_event(text, text, text, text, text) from public;
revoke all on function connected_families.cleanup_operational_events() from public;
grant execute on function connected_families.record_operational_event(text, text, text, text, text) to authenticated;
grant execute on function connected_families.cleanup_operational_events() to service_role;
