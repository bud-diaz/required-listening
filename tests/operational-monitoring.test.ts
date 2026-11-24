import { describe, expect, it } from 'vitest';
import {
  operationalReasonFromBlockReason,
  operationalReasonFromError,
} from '../src/domain/operational-monitoring';

describe('privacy-safe Connected Families operational monitoring', () => {
  it('maps runtime failures to categorical codes without returning message text', () => {
    expect(operationalReasonFromError(new Error('Network request failed for child Avery'))).toBe('network');
    expect(operationalReasonFromError(new Error('This listener device no longer has access'))).toBe('revoked');
    expect(operationalReasonFromError(new Error('JWT not authorized'))).toBe('unauthorized');
    expect(operationalReasonFromError(new Error('request timed out after 10s'))).toBe('timeout');
    expect(operationalReasonFromError(new Error('reflection body was rejected: private words'))).toBe('unknown');
  });

  it('allows known release reasons and collapses arbitrary content to unknown', () => {
    expect(operationalReasonFromBlockReason('lane-mismatch')).toBe('lane-mismatch');
    expect(operationalReasonFromBlockReason('destination-is-not-an-exact-recording'))
      .toBe('destination-is-not-an-exact-recording');
    expect(operationalReasonFromBlockReason('nickname=Sam&reflection=secret')).toBe('unknown');
    expect(operationalReasonFromBlockReason(null)).toBe('unknown');
  });
});
