"use client";
import Link from "next/link";
import { useState } from "react";
import { BRAND } from "@/lib/brand";
import { send } from "./send";

export function Bar({ user }: { user?: string }) {
  return (
    <nav className="bar">
      <Link className="brand" href={user ? "/app" : "/"}>{BRAND}</Link>
      {user ? <>
        <Link href="/app">Run sheets</Link>
        <Link href="/connect">Connect Claude</Link>
        <button className="link" onClick={async () => { await send("/api/logout", {}); location.href = "/"; }}>Log out</button>
      </> : <Link href="/login">Log in</Link>}
    </nav>
  );
}

export function Copy({ text, label = "Copy", className = "btn small" }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState("");
  return <button type="button" className={className} onClick={async () => {
    try { await navigator.clipboard.writeText(text); setState("Copied"); } catch { setState("Copy failed"); }
    setTimeout(() => setState(""), 1800);
  }}>{state || label}</button>;
}

/** Asks for a second press, so one slip can't delete anything. */
export function Sure({ label, onYes, className = "btn small danger" }: { label: string; onYes: () => void; className?: string }) {
  const [ask, setAsk] = useState(false);
  return <button type="button" className={className} onBlur={() => setAsk(false)}
    onClick={() => (ask ? (setAsk(false), onYes()) : setAsk(true))}>{ask ? "Press again to confirm" : label}</button>;
}

export const formData = (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
};
