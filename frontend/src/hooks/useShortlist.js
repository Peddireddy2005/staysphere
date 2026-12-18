import { useCallback, useSyncExternalStore } from "react";

const KEY = "staysphere:shortlist";
const listeners = new Set();
let cache = null;

const read = () => {
  if (cache) return cache;
  try {
    cache = JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    cache = [];
  }
  return cache;
};

const write = (next) => {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage unavailable (private mode) — keep the in-memory list
  }
  listeners.forEach((l) => l());
};

const subscribe = (cb) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

/** Saved ("shortlisted") PGs, persisted in the browser and shared across components. */
export default function useShortlist() {
  const ids = useSyncExternalStore(subscribe, read, read);
  const toggle = useCallback((id) => {
    const current = read();
    write(current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  }, []);
  return { ids, has: (id) => ids.includes(id), toggle };
}
