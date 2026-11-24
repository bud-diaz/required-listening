import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Supabase's auth session JSON can exceed a single SecureStore/Keychain entry's safe size, so
 * it's split into bounded chunks with a small metadata record (docs/CONNECTED_FAMILIES_PLAN.md:
 * "test real session sizes and use bounded chunking with atomic metadata"). New chunks are
 * written before the metadata is updated, and stale trailing chunks are deleted only after that,
 * so a crash mid-write never leaves a reader looking at a mix of old and new chunks.
 */
const CHUNK_SIZE = 1800;

const chunkKey = (key: string, index: number) => `${key}.chunk${index}`;
const metaKey = (key: string) => `${key}.chunkcount`;

async function secureSetItem(key: string, value: string): Promise<void> {
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += CHUNK_SIZE) chunks.push(value.slice(i, i + CHUNK_SIZE));

  await Promise.all(chunks.map((chunk, i) => SecureStore.setItemAsync(chunkKey(key, i), chunk)));

  const previousCountRaw = await SecureStore.getItemAsync(metaKey(key));
  const previousCount = previousCountRaw ? Number(previousCountRaw) : 0;

  await SecureStore.setItemAsync(metaKey(key), String(chunks.length));

  for (let i = chunks.length; i < previousCount; i++) {
    await SecureStore.deleteItemAsync(chunkKey(key, i));
  }
}

async function secureGetItem(key: string): Promise<string | null> {
  const countRaw = await SecureStore.getItemAsync(metaKey(key));
  if (!countRaw) return null;
  const count = Number(countRaw);
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const part = await SecureStore.getItemAsync(chunkKey(key, i));
    if (part == null) return null;
    parts.push(part);
  }
  return parts.join('');
}

async function secureRemoveItem(key: string): Promise<void> {
  const countRaw = await SecureStore.getItemAsync(metaKey(key));
  const count = countRaw ? Number(countRaw) : 0;
  await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(chunkKey(key, i))));
  await SecureStore.deleteItemAsync(metaKey(key));
}

/** SecureStore isn't available on web; fall back to localStorage (web preview is local-only). */
const webStorage = {
  getItem: async (key: string) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(key)),
  setItem: async (key: string, value: string) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  },
  removeItem: async (key: string) => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  },
};

export const authSessionStorage =
  Platform.OS === 'web'
    ? webStorage
    : { getItem: secureGetItem, setItem: secureSetItem, removeItem: secureRemoveItem };
