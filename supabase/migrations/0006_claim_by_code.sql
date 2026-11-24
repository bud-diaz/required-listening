-- Lets a listener device claim using only the human code (typed or scanned from a QR), never a
-- challenge UUID. Looks the row up by hash match among still-pending challenges. A uniform
-- "wrong-code" response for both "no such code" and "code doesn't match" avoids letting a caller
-- enumerate which codes are currently live.
set search_path = connected_families, public;

create or replace function connected_families.claim_pairing_challenge_by_code(p_code text)
returns table (ok boolean, reason text, confirmation_phrase text)
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  row_ record;
  v_hash text := encode(extensions.digest(p_code, 'sha256'), 'hex');
begin
  if not coalesce((select ff.pairing_enabled from connected_families.feature_flags ff where ff.id = true), false) then
    raise exception 'pairing is temporarily disabled';
  end if;
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  select * into row_
    from connected_families.pairing_challenges
    where code_hash = v_hash and status = 'pending'
    order by created_at desc
    limit 1
    for update;

  if not found then
    return query select false, 'wrong-code'::text, null::text;
    return;
  end if;

  if row_.expires_at <= now() then
    update connected_families.pairing_challenges set status = 'expired' where id = row_.id;
    return query select false, 'expired'::text, null::text;
    return;
  end if;

  if row_.attempts >= 5 then
    return query select false, 'rate-limited'::text, null::text;
    return;
  end if;

  update connected_families.pairing_challenges
    set attempts = attempts + 1, status = 'claimed', claimed_by_auth_user_id = auth.uid(), claimed_at = now()
    where id = row_.id;
  return query select true, null::text, row_.confirmation_phrase;
end;
$$;

revoke all on function connected_families.claim_pairing_challenge_by_code(text) from public;
grant execute on function connected_families.claim_pairing_challenge_by_code(text) to authenticated;

-- The listener device discovers its own child binding by reading its own membership row —
-- it never learns the child_id through the claim response itself.
create or replace function connected_families.my_active_device_membership()
returns connected_families.device_memberships
language sql
stable
security definer
set search_path = connected_families, pg_temp
as $$
  select * from connected_families.device_memberships
  where auth_user_id = auth.uid() and status = 'active'
  order by created_at desc
  limit 1;
$$;

revoke all on function connected_families.my_active_device_membership() from public;
grant execute on function connected_families.my_active_device_membership() to authenticated;
