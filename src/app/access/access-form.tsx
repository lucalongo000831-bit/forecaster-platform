"use client";

import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole } from "lucide-react";
import { useState, type FormEvent } from "react";
import styles from "./access.module.css";

export function AccessForm({ next }: { next: string }) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const input = event.currentTarget.elements.namedItem("password") as HTMLInputElement;
    setBusy(true);
    setMessage("");
    setVisible(false);
    try {
      const response = await fetch("/api/access/unlock", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: input.value, next }), redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (response.ok) {
        window.location.replace((await response.json()).next);
        return;
      }
      if (response.status === 401) setMessage("Incorrect password. Please try again.");
      else if (response.status === 429) setMessage("Too many attempts. Please try again in 15 minutes.");
      else throw new Error();
    } catch {
      setMessage("Access temporarily unavailable. Please try again later.");
    }
    input.value = "";
    setBusy(false);
    input.focus();
  }

  return <form method="post" onSubmit={unlock} aria-busy={busy}>
    <label htmlFor="password">Access password</label>
    <div className={styles.field}>
      <LockKeyhole size={17} aria-hidden="true"/>
      <input id="password" name="password" required maxLength={128} type={visible ? "text" : "password"}
        readOnly={busy} autoComplete="current-password" spellCheck={false} autoCapitalize="none"
        aria-invalid={!!message} aria-describedby="access-error"/>
      <button type="button" disabled={busy} onClick={() => setVisible(!visible)}
        aria-label={visible ? "Hide password" : "Show password"}>
        {visible ? <EyeOff size={19}/> : <Eye size={19}/>}
      </button>
    </div>
    <div id="access-error" role="alert" className={styles.error}>{message}</div>
    <button type="submit" className={styles.submit} disabled={busy}>
      {busy ? <>Unlocking… <LoaderCircle className={styles.spin} size={18}/></>
        : <>Unlock Platform <ArrowRight size={18}/></>}
    </button>
  </form>;
}
