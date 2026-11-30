import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import {
  classifyUnitRequestError,
  unitRequestRpcParams,
  type UnitRequestDraft,
  type UnitRequestFailure,
} from '../domain/unit-requests';
import { isSupabaseConfigured, supabase } from './supabase-client';

export type UnitRequestResult = { ok: true } | { ok: false; reason: UnitRequestFailure };

/** A fresh idempotency key; generate one per form so retries of the same submission don't duplicate. */
export function newUnitRequestId(): string {
  try {
    return Crypto.randomUUID();
  } catch {
    // Older installed builds may lack the native module; Hermes and browsers expose Web Crypto.
    return globalThis.crypto.randomUUID();
  }
}

/**
 * Sends a family's artist/unit suggestion to the Required Listening team. Only the fields in the
 * draft (plus platform and app version) leave the device; no family data is attached.
 */
export async function submitUnitRequest(draft: UnitRequestDraft, clientRequestId: string): Promise<UnitRequestResult> {
  if (!isSupabaseConfigured) return { ok: false, reason: 'not-configured' };
  try {
    const { error } = await supabase.rpc(
      'submit_unit_request',
      unitRequestRpcParams(draft, {
        clientRequestId,
        platform: Platform.OS,
        appVersion: Constants.expoConfig?.version,
      })
    );
    if (error) return { ok: false, reason: classifyUnitRequestError(error) };
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: classifyUnitRequestError(error) };
  }
}
