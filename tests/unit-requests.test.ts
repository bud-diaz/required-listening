import { describe, expect, it } from 'vitest';
import {
  classifyUnitRequestError,
  UNIT_REQUEST_LIMITS,
  unitRequestRpcParams,
  validateUnitRequest,
} from '../src/domain/unit-requests';

describe('unit request validation', () => {
  it('requires an artist or topic', () => {
    const result = validateUnitRequest({ requestType: 'artist', subject: '   ' });
    expect(result).toEqual({ ok: false, message: 'Tell us which artist or topic you have in mind.' });
  });

  it('trims text and drops empty optional fields', () => {
    const result = validateUnitRequest({
      requestType: 'genre-era',
      subject: '  70s Philly soul ',
      why: '   ',
      mustHear: ' Love Train ',
      lane: 'guided',
      contactName: '',
      contactEmail: '  ',
    });
    expect(result).toEqual({
      ok: true,
      draft: { requestType: 'genre-era', subject: '70s Philly soul', mustHear: 'Love Train', lane: 'guided' },
    });
  });

  it('enforces the same length limits as the database', () => {
    const tooLong = 'x'.repeat(UNIT_REQUEST_LIMITS.subject + 1);
    expect(validateUnitRequest({ requestType: 'artist', subject: tooLong }).ok).toBe(false);
    expect(
      validateUnitRequest({ requestType: 'artist', subject: 'A', why: 'y'.repeat(UNIT_REQUEST_LIMITS.why + 1) }).ok
    ).toBe(false);
    expect(
      validateUnitRequest({ requestType: 'artist', subject: 'x'.repeat(UNIT_REQUEST_LIMITS.subject) }).ok
    ).toBe(true);
  });

  it('checks the optional email address', () => {
    expect(validateUnitRequest({ requestType: 'artist', subject: 'A', contactEmail: 'not-an-email' })).toEqual({
      ok: false,
      message: 'That email address doesn’t look right.',
    });
    expect(validateUnitRequest({ requestType: 'artist', subject: 'A', contactEmail: 'fan@example.com' }).ok).toBe(true);
  });

  it('rejects unknown request types, ages and lanes', () => {
    expect(validateUnitRequest({ requestType: 'podcast' as never, subject: 'A' }).ok).toBe(false);
    expect(validateUnitRequest({ requestType: 'artist', subject: 'A', listenerAge: '99' as never }).ok).toBe(false);
    expect(validateUnitRequest({ requestType: 'artist', subject: 'A', lane: 'loud' as never }).ok).toBe(false);
  });
});

describe('unit request RPC params', () => {
  it('sends nulls for absent fields and lowercases email', () => {
    const result = validateUnitRequest({
      requestType: 'artist',
      subject: 'Missy Elliott',
      listenerAge: '10-12',
      contactEmail: 'Fan@Example.com',
    });
    if (!result.ok) throw new Error(result.message);
    expect(
      unitRequestRpcParams(result.draft, { clientRequestId: 'id-1', platform: 'ios', appVersion: '0.1.0' })
    ).toEqual({
      p_client_request_id: 'id-1',
      p_request_type: 'artist',
      p_subject: 'Missy Elliott',
      p_why: null,
      p_must_hear: null,
      p_listener_age: '10-12',
      p_lane: null,
      p_contact_name: null,
      p_contact_email: 'fan@example.com',
      p_platform: 'ios',
      p_app_version: '0.1.0',
    });
  });
});

describe('unit request error classification', () => {
  it('maps server exceptions to categorical reasons without leaking text', () => {
    expect(classifyUnitRequestError({ message: 'unit-requests-disabled' })).toBe('disabled');
    expect(classifyUnitRequestError({ message: 'rate-limited' })).toBe('rate-limited');
    expect(classifyUnitRequestError({ message: 'invalid unit request' })).toBe('invalid');
    expect(classifyUnitRequestError(new TypeError('Network request failed'))).toBe('network');
    expect(classifyUnitRequestError(undefined)).toBe('network');
  });
});
