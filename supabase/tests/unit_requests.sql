-- Rollback-only checks for the About tab's artist/unit request form (migration 0011).
begin;

insert into auth.users (id, email, is_anonymous, created_at, updated_at)
values ('61000000-0000-0000-0000-000000000001', 'unit-request-caregiver@example.invalid', false, now(), now())
on conflict (id) do nothing;

-- Anonymous (no session) submission: trims text, nulls blanks, lowercases email.
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
select connected_families.submit_unit_request(
  '62000000-0000-0000-0000-000000000001', 'artist', '  Missy Elliott  ', '  ', 'Get Ur Freak On',
  '10-12', 'guided', '', '  Fan@Example.COM ', 'ios', '0.1.0');

do $$
begin
  begin
    perform 1 from connected_families.unit_requests;
    raise exception 'anon client read unit requests';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into connected_families.unit_requests (client_request_id, request_type, subject)
    values (gen_random_uuid(), 'artist', 'Direct write');
    raise exception 'anon client directly inserted a unit request';
  exception when insufficient_privilege then null;
  end;
  begin
    perform connected_families.submit_unit_request(gen_random_uuid(), 'podcast', 'Nope');
    raise exception 'unknown request type was accepted';
  exception when raise_exception then
    if sqlerrm <> 'invalid unit request' then raise; end if;
  end;
  begin
    perform connected_families.submit_unit_request(gen_random_uuid(), 'artist', '   ');
    raise exception 'blank subject was accepted';
  exception when raise_exception then
    if sqlerrm <> 'invalid unit request' then raise; end if;
  end;
  begin
    perform connected_families.submit_unit_request(gen_random_uuid(), 'artist', repeat('x', 121));
    raise exception 'over-long subject was accepted';
  exception when raise_exception then
    if sqlerrm <> 'invalid unit request' then raise; end if;
  end;
  begin
    perform connected_families.submit_unit_request(
      gen_random_uuid(), 'artist', 'A', null, null, null, null, null, 'not-an-email');
    raise exception 'malformed email was accepted';
  exception when raise_exception then
    if sqlerrm <> 'invalid unit request' then raise; end if;
  end;
end $$;

-- Signed-in submission records the submitter; replaying the same client id is idempotent.
reset role;
select set_config('request.jwt.claim.sub', '61000000-0000-0000-0000-000000000001', true);
set local role authenticated;
do $$
declare
  first_ uuid;
  replay_ uuid;
begin
  begin
    perform 1 from connected_families.unit_requests;
    raise exception 'authenticated client read unit requests';
  exception when insufficient_privilege then null;
  end;
  first_ := connected_families.submit_unit_request(
    '62000000-0000-0000-0000-000000000002', 'theme', 'Songs about cities');
  replay_ := connected_families.submit_unit_request(
    '62000000-0000-0000-0000-000000000002', 'theme', 'Songs about cities');
  if first_ is null or first_ <> replay_ then
    raise exception 'replayed unit request was not idempotent';
  end if;
end $$;

reset role;
do $$
declare
  row_ connected_families.unit_requests;
begin
  select * into row_ from connected_families.unit_requests
    where client_request_id = '62000000-0000-0000-0000-000000000001';
  if row_.subject <> 'Missy Elliott' or row_.why is not null or row_.contact_name is not null
     or row_.contact_email <> 'fan@example.com' or row_.submitted_by is not null then
    raise exception 'anonymous unit request was not normalized: %', row_;
  end if;
  if (select count(*) from connected_families.unit_requests
        where client_request_id = '62000000-0000-0000-0000-000000000002') <> 1 then
    raise exception 'replay created a duplicate unit request';
  end if;
  if (select submitted_by from connected_families.unit_requests
        where client_request_id = '62000000-0000-0000-0000-000000000002')
     <> '61000000-0000-0000-0000-000000000001' then
    raise exception 'signed-in unit request did not record its submitter';
  end if;
end $$;

-- Per-user rate limit: the signed-in caregiver already has 1 request this hour.
select set_config('request.jwt.claim.sub', '61000000-0000-0000-0000-000000000001', true);
set local role authenticated;
do $$
begin
  for i in 1..9 loop
    perform connected_families.submit_unit_request(gen_random_uuid(), 'artist', 'Artist ' || i);
  end loop;
  begin
    perform connected_families.submit_unit_request(gen_random_uuid(), 'artist', 'One too many');
    raise exception 'per-user unit request rate limit did not apply';
  exception when raise_exception then
    if sqlerrm <> 'rate-limited' then raise; end if;
  end;
end $$;

-- Kill switch blocks new submissions.
reset role;
update connected_families.feature_flags set unit_requests_enabled = false where id = true;
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
do $$
begin
  perform connected_families.submit_unit_request(gen_random_uuid(), 'artist', 'Paused');
  raise exception 'unit request kill switch did not block the RPC';
exception when raise_exception then
  if sqlerrm <> 'unit-requests-disabled' then raise; end if;
end $$;

rollback;
