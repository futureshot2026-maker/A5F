// Offline queue for courier actions (status updates, location pings, road
// reports) that must not be silently lost when a courier is somewhere with
// no signal — exactly where a road/checkpoint report matters most. Persists
// to the same storage backend api.ts uses for the auth token (SecureStore on
// native, localStorage on web) so a queued action survives an app restart.
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { ApiError, api } from './api';

const QUEUE_KEY = 'elak_offline_queue';
export type QueuedRequest = { id: string; method: string; path: string; body?: unknown; queuedAt: number };

const storage = {
  get: async (k: string) => { try { return Platform.OS === 'web' ? globalThis.localStorage?.getItem(k) ?? null : await SecureStore.getItemAsync(k); } catch { return null; } },
  set: async (k: string, v: string) => { try { if (Platform.OS === 'web') globalThis.localStorage?.setItem(k, v); else await SecureStore.setItemAsync(k, v); } catch { /* storage unavailable (sandboxed frame) */ } },
};

let queue: QueuedRequest[] = [];
let loadPromise: Promise<void> | null = null;
let flushing = false;
let retryTimer: ReturnType<typeof setInterval> | null = null;
const countListeners = new Set<(n: number) => void>();
const syncedListeners = new Set<(req: QueuedRequest) => void>();

function notifyCount() { for (const l of countListeners) l(queue.length); }
async function persist() { await storage.set(QUEUE_KEY, JSON.stringify(queue)); }

function ensureLoaded() {
  if (!loadPromise) loadPromise = (async () => {
    try { const raw = await storage.get(QUEUE_KEY); queue = raw ? JSON.parse(raw) : []; } catch { queue = []; }
    notifyCount();
    if (queue.length) startRetryTimer();
  })();
  return loadPromise;
}

function startRetryTimer() {
  if (retryTimer) return;
  retryTimer = setInterval(() => { void flushQueue(); }, 15000);
}
function stopRetryTimer() { if (retryTimer) { clearInterval(retryTimer); retryTimer = null; } }

// Best-effort "network returned" signal without a NetInfo dependency: retry
// on a 15s timer while anything is queued, and immediately whenever the app
// comes back to the foreground.
AppState.addEventListener('change', (state) => { if (state === 'active') void flushQueue(); });

async function queueRequest(method: string, path: string, body?: unknown) {
  await ensureLoaded();
  queue.push({ id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, method, path, body, queuedAt: Date.now() });
  await persist();
  notifyCount();
  startRetryTimer();
}

// Try the request now; if it fails purely because there is no network
// (ApiError 'network_error' — see api.ts), queue it for later instead of
// losing it. Any other error is a real server response (validation, auth,
// conflict, ...) and is thrown immediately — queuing those would just
// replay the same failure later. Returns null when the request was queued.
export async function apiOrQueue<T>(method: string, path: string, body?: unknown): Promise<T | null> {
  try { return await api<T>(method, path, body); }
  catch (e) {
    if (e instanceof ApiError && e.code === 'network_error') { await queueRequest(method, path, body); return null; }
    throw e;
  }
}

export async function flushQueue() {
  await ensureLoaded();
  if (flushing || !queue.length) { if (!queue.length) stopRetryTimer(); return; }
  flushing = true;
  try {
    while (queue.length) {
      const next = queue[0];
      try {
        await api(next.method, next.path, next.body);
        queue.shift();
        await persist();
        notifyCount();
        for (const l of syncedListeners) l(next);
      } catch (e) {
        if (e instanceof ApiError && e.code === 'network_error') break; // still offline — stop, the timer/foreground hook will retry
        queue.shift(); // server rejected it outright; retrying forever would just repeat the same error
        await persist();
        notifyCount();
      }
    }
  } finally {
    flushing = false;
    if (!queue.length) stopRetryTimer();
  }
}

export function subscribePendingCount(fn: (n: number) => void) {
  void ensureLoaded();
  countListeners.add(fn);
  fn(queue.length);
  return () => { countListeners.delete(fn); };
}

// Fires once per queued request that successfully syncs, so a screen can
// refresh whatever that request touched (e.g. reload /orders after a queued
// status update lands) instead of waiting for its own poll interval.
export function onQueuedRequestSynced(fn: (req: QueuedRequest) => void) {
  syncedListeners.add(fn);
  return () => { syncedListeners.delete(fn); };
}

export function pendingOrderIdsWithStatus(): Set<number> {
  const ids = new Set<number>();
  for (const q of queue) { const m = q.path.match(/^\/orders\/(\d+)\/status$/); if (m) ids.add(Number(m[1])); }
  return ids;
}
