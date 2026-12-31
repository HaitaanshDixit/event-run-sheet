"use client";
import { useEffect, useRef, useState } from "react";

export async function send<T>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, body === undefined ? { cache: "no-store" }
    : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    .catch(() => { throw new Error("You seem to be offline. Try again"); });
  const data = await r.json().catch(() => ({ error: "Something went wrong. Try again" }));
  if (!r.ok) throw new Error(data.error);
  return data;
}

/** Live data: refreshes while the tab is open, and never lets a slow refresh undo a newer change. */
export function useLive<T>(url: string, initial: T, serverNow: number, seconds: number) {
  const [data, setData] = useState(initial);
  const [now, setNow] = useState(serverNow);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const version = useRef(0);

  useEffect(() => {
    const refresh = async () => {
      setNow(Date.now());
      if (document.hidden) return;
      const v = version.current;
      try {
        const next = await send<T>(url);
        if (v === version.current) setData(next);
        setOffline(false);
      } catch { setOffline(true); }
    };
    const timer = setInterval(refresh, seconds * 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [url, seconds]);

  async function act(body: unknown): Promise<boolean> {
    version.current++;
    setBusy(true); setError("");
    try {
      const next = await send<T>(url, body);
      version.current++;
      setData(next);
      return true;
    } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  }
  return { data, now: new Date(now), error, offline, busy, act };
}
