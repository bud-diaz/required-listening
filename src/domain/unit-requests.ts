import { z } from 'zod';
import { LANES } from '../content/schemas';

/** What a family can ask for. Mirrors the check constraint in supabase/migrations/0011_unit_requests.sql. */
export const REQUEST_TYPES = [
  { value: 'artist', label: 'Artist' },
  { value: 'album', label: 'Album' },
  { value: 'genre-era', label: 'Genre or era' },
  { value: 'theme', label: 'Theme' },
  { value: 'other', label: 'Something else' },
] as const;

export const LISTENER_AGES = [
  { value: 'under-6', label: 'Under 6' },
  { value: '6-9', label: '6–9' },
  { value: '10-12', label: '10–12' },
  { value: '13-15', label: '13–15' },
  { value: '16-plus', label: '16+' },
  { value: 'mixed', label: 'Mixed ages' },
] as const;

export type RequestType = (typeof REQUEST_TYPES)[number]['value'];
export type ListenerAge = (typeof LISTENER_AGES)[number]['value'];

export const UNIT_REQUEST_LIMITS = {
  subject: 120,
  why: 1000,
  mustHear: 500,
  contactName: 80,
  contactEmail: 254,
} as const;

const requestTypeValues = REQUEST_TYPES.map((t) => t.value) as [RequestType, ...RequestType[]];
const listenerAgeValues = LISTENER_AGES.map((a) => a.value) as [ListenerAge, ...ListenerAge[]];

/** Trim, and turn empty strings into undefined so optional fields stay absent. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .optional()
    .transform((value) => {
      const trimmed = value?.trim();
      return trimmed ? trimmed : undefined;
    })
    .refine((value) => value === undefined || value.length <= max, { message });

export const UnitRequestDraft = z.object({
  requestType: z.enum(requestTypeValues),
  subject: z
    .string()
    .transform((value) => value.trim())
    .refine((value) => value.length > 0, { message: 'Tell us which artist or topic you have in mind.' })
    .refine((value) => value.length <= UNIT_REQUEST_LIMITS.subject, {
      message: `Keep the artist or topic under ${UNIT_REQUEST_LIMITS.subject} characters.`,
    }),
  why: optionalText(UNIT_REQUEST_LIMITS.why, `Keep “why” under ${UNIT_REQUEST_LIMITS.why} characters.`),
  mustHear: optionalText(
    UNIT_REQUEST_LIMITS.mustHear,
    `Keep must-hear picks under ${UNIT_REQUEST_LIMITS.mustHear} characters.`
  ),
  listenerAge: z.enum(listenerAgeValues).optional(),
  lane: z.enum(LANES).optional(),
  contactName: optionalText(
    UNIT_REQUEST_LIMITS.contactName,
    `Keep your name under ${UNIT_REQUEST_LIMITS.contactName} characters.`
  ),
  contactEmail: optionalText(UNIT_REQUEST_LIMITS.contactEmail, 'That email address is too long.').refine(
    (value) => value === undefined || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value),
    { message: 'That email address doesn’t look right.' }
  ),
});

export type UnitRequestDraftInput = z.input<typeof UnitRequestDraft>;
export type UnitRequestDraft = z.output<typeof UnitRequestDraft>;

export type UnitRequestValidation =
  | { ok: true; draft: UnitRequestDraft }
  | { ok: false; message: string };

export function validateUnitRequest(input: UnitRequestDraftInput): UnitRequestValidation {
  const parsed = UnitRequestDraft.safeParse(input);
  if (parsed.success) return { ok: true, draft: parsed.data };
  return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form and try again.' };
}

export type UnitRequestFailure = 'not-configured' | 'disabled' | 'rate-limited' | 'invalid' | 'network';

/** Maps a server/transport error onto a categorical reason. Never surfaces raw server text. */
export function classifyUnitRequestError(error: unknown): UnitRequestFailure {
  const message =
    error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : String(error ?? '');
  if (message.includes('unit-requests-disabled')) return 'disabled';
  if (message.includes('rate-limited')) return 'rate-limited';
  if (message.includes('invalid unit request')) return 'invalid';
  return 'network';
}

export const UNIT_REQUEST_FAILURE_COPY: Record<UnitRequestFailure, string> = {
  'not-configured': 'Requests can be sent from the released Listening Required app.',
  disabled: 'Requests are paused right now. Please try again later.',
  'rate-limited': 'We’ve received a lot of requests just now. Please try again in an hour.',
  invalid: 'Something in the form couldn’t be sent. Check each field and try again.',
  network: 'Couldn’t send your request. Check your connection and try again.',
};

export type UnitRequestMeta = { clientRequestId: string; platform: string; appVersion?: string };

/** The exact argument object for the submit_unit_request RPC. */
export function unitRequestRpcParams(draft: UnitRequestDraft, meta: UnitRequestMeta) {
  return {
    p_client_request_id: meta.clientRequestId,
    p_request_type: draft.requestType,
    p_subject: draft.subject,
    p_why: draft.why ?? null,
    p_must_hear: draft.mustHear ?? null,
    p_listener_age: draft.listenerAge ?? null,
    p_lane: draft.lane ?? null,
    p_contact_name: draft.contactName ?? null,
    p_contact_email: draft.contactEmail?.toLowerCase() ?? null,
    p_platform: meta.platform.slice(0, 16),
    p_app_version: meta.appVersion ? meta.appVersion.slice(0, 32) : null,
  };
}
