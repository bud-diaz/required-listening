import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase-client';

/** Caregiver identity: recoverable, adult-owned email OTP (docs/CONNECTED_FAMILIES_PHASE0.md). */
export async function requestCaregiverOtp(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) throw error;
}

export async function verifyCaregiverOtp(email: string, token: string): Promise<Session | null> {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
  return data.session;
}

/** Listener identity: one anonymous Supabase user per device, scoped to one child at pairing time. */
export async function signInListenerAnonymously(): Promise<Session | null> {
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return data.session;
}

export async function getCurrentSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}

export function onAuthStateChange(callback: (session: Session | null) => void) {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session));
  return () => data.subscription.unsubscribe();
}
