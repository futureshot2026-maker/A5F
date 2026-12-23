import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { ApiError, api } from './api';

// Ramallah/Al-Bireh centre (see server/src/palestine.js CITIES), used only
// when the user denies location permission.
export const FALLBACK = { lat: 31.9038, lng: 35.2034 };

export function useLocation() {
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setDenied(true); setLoc(FALLBACK); return; }
      const p = await Location.getCurrentPositionAsync({});
      setLoc({ lat: p.coords.latitude, lng: p.coords.longitude });
    })().catch(() => { setDenied(true); setLoc(FALLBACK); });
  }, []);
  return { loc, denied };
}

// Fetch + optional polling. Stops when the component unmounts.
export function useApi<T>(path: string | null, intervalMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);
  const load = useCallback(async () => {
    if (!path) return;
    try { const d = await api<T>('GET', path); if (alive.current) { setData(d); setError(null); } }
    catch (e) { if (alive.current) setError(e instanceof ApiError ? e.code : 'unknown'); }
    if (alive.current) setLoading(false);
  }, [path]);
  useEffect(() => {
    alive.current = true; setLoading(true); load();
    const id = intervalMs ? setInterval(load, intervalMs) : null;
    return () => { alive.current = false; if (id) clearInterval(id); };
  }, [load, intervalMs]);
  return { data, error, loading, reload: load };
}
