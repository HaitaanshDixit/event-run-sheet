"use client";
import { useState } from "react";
import { formData, Sure } from "./ui";
import { send } from "./send";

export function AuthForm() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const signup = mode === "signup";
  return (
    <form className="stack" onSubmit={async (e) => {
      const body = formData(e);
      setBusy(true); setError("");
      try { await send("/api/auth", { mode, ...body }); location.href = "/app"; }
      catch (x) { setError((x as Error).message); setBusy(false); }
    }}>
      <h1>{signup ? "Create your account" : "Log in"}</h1>
      {signup && <label>Your name<input name="name" required maxLength={100} autoComplete="name" /></label>}
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" required minLength={signup ? 8 : 1}
        autoComplete={signup ? "new-password" : "current-password"} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn main" disabled={busy}>{signup ? "Create account" : "Log in"}</button>
      <p className="soft">{signup ? "Already have an account? " : "New here? "}
        <button type="button" className="link" onClick={() => { setMode(signup ? "login" : "signup"); setError(""); }}>
          {signup ? "Log in" : "Create an account"}</button></p>
    </form>
  );
}

export function NewSheet() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>Start one by hand</button>;
  return (
    <form className="panel stack" onSubmit={async (e) => {
      const body = formData(e);
      try { location.href = `/app/events/${(await send<{ id: string }>("/api/events", body)).id}`; }
      catch (x) { setError((x as Error).message); }
    }}>
      <div className="fields">
        <label>Event name<input name="name" required maxLength={200} autoFocus /></label>
        <label>Date<input name="date" type="date" required /></label>
        <label>Venue<input name="venue" maxLength={200} /></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row"><button className="btn main">Create run sheet</button>
        <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button></div>
    </form>
  );
}

export function NewKey() {
  return <Sure label="Replace this link" className="btn small danger"
    onYes={async () => { await send("/api/key", {}); location.reload(); }} />;
}
