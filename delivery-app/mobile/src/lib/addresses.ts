// Saved delivery addresses (JWA-61). Device-local only (SecureStore, same
// storage mechanism as the auth token in api.ts) — never sent anywhere until
// the user picks one at checkout, and never synced across devices.
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type SavedAddress = { id: string; label: string; line: string; lat: number; lng: number };

export const MAX_SAVED_ADDRESSES = 5;
const KEY = 'elak_saved_addresses';

const read = async (k: string): Promise<string | null> => {
  try { return Platform.OS === 'web' ? globalThis.localStorage?.getItem(k) ?? null : await SecureStore.getItemAsync(k); }
  catch { return null; }
};
const write = async (k: string, v: string) => {
  try { if (Platform.OS === 'web') globalThis.localStorage?.setItem(k, v); else await SecureStore.setItemAsync(k, v); }
  catch { /* storage unavailable (sandboxed frame) */ }
};

export async function getSavedAddresses(): Promise<SavedAddress[]> {
  const raw = await read(KEY);
  if (!raw) return [];
  try { const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
}

// Returns null (instead of saving) once MAX_SAVED_ADDRESSES is reached — callers
// must ask the user to delete one first rather than silently evicting the oldest.
export async function addSavedAddress(a: { label: string; line: string; lat: number; lng: number }): Promise<SavedAddress[] | null> {
  const list = await getSavedAddresses();
  if (list.length >= MAX_SAVED_ADDRESSES) return null;
  const next = [{ ...a, id: `${Date.now()}` }, ...list];
  await write(KEY, JSON.stringify(next));
  return next;
}

export async function deleteSavedAddress(id: string): Promise<SavedAddress[]> {
  const next = (await getSavedAddresses()).filter((a) => a.id !== id);
  await write(KEY, JSON.stringify(next));
  return next;
}
