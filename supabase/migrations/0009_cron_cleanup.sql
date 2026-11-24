-- Schedules the two cleanup functions that were previously callable only by hand (plan Phase 2/5:
-- expired pairing challenges and the Phase 5 operational-events retention window). `pg_cron` was
-- already present in this instance's `shared_preload_libraries`, so this needed no container
-- restart — just enabling the extension and registering the jobs.
create extension if not exists pg_cron;

select cron.schedule(
  'connected-families-cleanup-pairing',
  '*/15 * * * *',
  $$select connected_families.cleanup_expired_pairing_challenges();$$
) where not exists (
  select 1 from cron.job where jobname = 'connected-families-cleanup-pairing'
);

select cron.schedule(
  'connected-families-cleanup-operational-events',
  '0 3 * * *',
  $$select connected_families.cleanup_operational_events();$$
) where not exists (
  select 1 from cron.job where jobname = 'connected-families-cleanup-operational-events'
);
