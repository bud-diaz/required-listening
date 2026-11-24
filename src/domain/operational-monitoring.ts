export type OperationalEventType = 'sync' | 'pairing' | 'blocked-release';
export type OperationalOutcome = 'succeeded' | 'failed' | 'offline' | 'revoked' | 'blocked';

export const OPERATIONAL_REASON_CODES = [
  'none',
  'network',
  'timeout',
  'unauthorized',
  'revoked',
  'rate-limited',
  'expired',
  'wrong-code',
  'already-claimed',
  'content-missing',
  'content-withdrawn',
  'editorial-not-approved',
  'lane-mismatch',
  'content-notes-unacknowledged',
  'app-version-incompatible',
  'destination-policy-invalid',
  'destination-provider-invalid',
  'destination-url-invalid',
  'destination-host-invalid',
  'destination-is-not-an-exact-recording',
  'destination-approval-incomplete',
  'unknown',
] as const;

export type OperationalReasonCode = (typeof OPERATIONAL_REASON_CODES)[number];

export function operationalReasonFromError(error: unknown): OperationalReasonCode {
  const message = error instanceof Error ? error.message.toLowerCase() : '';
  if (/revoked|no longer has access/.test(message)) return 'revoked';
  if (/not authorized|authorization|required|jwt|permission|row-level security/.test(message)) return 'unauthorized';
  if (/timed?\s*out|timeout/.test(message)) return 'timeout';
  if (/network|fetch|offline|connection|socket/.test(message)) return 'network';
  return 'unknown';
}

export function operationalReasonFromBlockReason(reason: string | null): OperationalReasonCode {
  return OPERATIONAL_REASON_CODES.includes(reason as OperationalReasonCode)
    ? reason as OperationalReasonCode
    : 'unknown';
}
