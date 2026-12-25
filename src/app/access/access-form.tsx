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
      if (response.status === 401) setMessage("Password non corretta. Riprova.");
      else if (response.status === 429) setMessage("Troppi tentativi. Riprova tra 15 minuti.");
      else throw new Error();
    } catch {
      setMessage("Accesso temporaneamente non disponibile. Riprova più tardi.");
    }
    input.value = "";
    setBusy(false);
    input.focus();
  }

  return (
    <form method="post" onSubmit={unlock} aria-busy={busy}>
      <label className={styles.srOnly} htmlFor="password">Password di accesso</label>
      <div className={styles.field}>
        <LockKeyhole size={18} aria-hidden="true" />
        <input id="password" name="password" required maxLength={128} placeholder="Password"
          type={visible ? "text" : "password"} readOnly={busy} autoComplete="current-password"
          spellCheck={false} autoCapitalize="none" aria-invalid={!!message}
          aria-describedby="access-error access-note" />
        <button type="button" disabled={busy} onClick={() => setVisible(!visible)}
          aria-label={visible ? "Nascondi password" : "Mostra password"}>
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>

      <div className={styles.options}>
        <label className={styles.remember}>
          <input type="checkbox" checked disabled aria-describedby="access-note" />
          Ricordami
        </label>
        <button type="button" className={styles.forgot} disabled
          title="Per la password di accesso contatta l'amministratore">
          Password dimenticata?
        </button>
      </div>
      <p id="access-note" className={styles.note}>
        Sessione valida 30 giorni · Google/Apple non ancora disponibili.
      </p>
      <div id="access-error" role="alert" className={styles.error}>{message}</div>

      <button type="submit" className={styles.submit} disabled={busy}>
        {busy ? <>Accesso… <LoaderCircle className={styles.spin} size={18} /></>
          : <>Accedi <ArrowRight size={19} /></>}
      </button>

      <div className={styles.divider} aria-hidden="true"><span>oppure</span></div>
      <div className={styles.social}>
        <button type="button" disabled aria-describedby="social-note">
          <span className={styles.googleG} aria-hidden="true">G</span> Google
        </button>
        <button type="button" disabled aria-describedby="social-note">
          <span aria-hidden="true">●</span> Apple
        </button>
      </div>
      <p className={styles.create}>Non hai un account? <span>Crea un account dopo lo sblocco</span></p>
    </form>
  );
}
