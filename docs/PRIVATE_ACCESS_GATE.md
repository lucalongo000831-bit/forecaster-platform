# Kairo · Private Access Gate

Il gate controlla l'ingresso alla piattaforma, non sostituisce l'account.
**Open tools → Lock Platform** cancella solo il cookie del gate. Su un dispositivo
condiviso fare prima il logout personale. La chiusura non revoca copie del cookie
già esportate: per invalidare tutte le sessioni, ruotare hash, firma o versione.

## Configurazione Vercel

Progetto `lucadoc/forecaster-platform` → Settings → Environment Variables.
Per il collaudo selezionare **solo Preview → feat/private-access-gate**.
Non selezionare All Previews o Production. Mantenere attiva Deployment Protection.
Nessuna variabile usa il prefisso pubblico di Next.js.

| Nome | Tipo | Contenuto |
| --- | --- | --- |
| KAIRO_ACCESS_GATE_ENABLED | Config | `true` per abilitare; `false` disabilita esplicitamente |
| KAIRO_ACCESS_PASSWORD_HASH | Secret | scrypt-v1: sale casuale di 16 byte e digest di 32 byte, hex separati da due punti. N=32768, r=8, p=3. |
| KAIRO_ACCESS_SESSION_SECRET | Secret | 32 byte casuali in hex, indipendenti da account, cron e altre installazioni |
| KAIRO_ACCESS_SESSION_VERSION | Config | intero positivo (iniziale `1`); incrementare per revoca generale |

In Preview il flag assente blocca l'accesso, senza una password predefinita.
Altrove il flag assente mantiene l'applicazione esistente. Con gate abilitato,
configurazione incompleta o non valida impedisce lo sblocco.

### Come scegliere una password privata dopo il collaudo

La password automatica del test è effimera. Per sostituirla, scegliere una nuova
password casuale unica di 20–128 caratteri in un password manager. Dal Terminale
macOS (zsh), nella root del repository, verificare prima:

```sh
npx vercel project inspect --scope lucadoc --non-interactive
```

Proseguire solo se il progetto è esattamente quello sopra indicato e le quattro
variabili sono presenti per questo branch. Eseguire l'intero blocco insieme.
Digitare la password **solo** al prompt nascosto. Non scriverla come comando.
Il blocco aggiorna solo i due Secret della Preview; entrambi invalidano i cookie.

```zsh
(
  set +x
  read -rs 'gate_password?Nuova password Preview (input nascosto): ' || exit 1
  printf '\n'
  printf %s "$gate_password" | node --input-type=module -e '
    import { readFileSync } from "node:fs";
    import { spawnSync } from "node:child_process";
    import { accessConfig } from "./scripts/access-credentials.mjs";
    const cfg = accessConfig(readFileSync(0, "utf8"));
    for (const name of ["KAIRO_ACCESS_PASSWORD_HASH", "KAIRO_ACCESS_SESSION_SECRET"]) {
      const r = spawnSync("npx", ["--no-install", "vercel", "env", "update", name,
        "preview", "feat/private-access-gate", "--sensitive", "--scope", "lucadoc",
        "--yes", "--non-interactive"], { input: cfg[name], stdio: ["pipe","ignore","ignore"] });
      if (r.status !== 0) { console.error("Aggiornamento non riuscito:", name); process.exit(1); }
      console.log(name, "aggiornata");
    }'
)
```

Se entrambi gli aggiornamenti sono riusciti, su Vercel selezionare il deployment
del branch → **Redeploy → Preview**. Non usare Promote. Verificare nuovamente
in una finestra privata. Le modifiche valgono solo per i nuovi deployment:
limitare anche l'accesso ai vecchi URL, che conservano la configurazione originaria.

### Prima di un eventuale rilascio separato

Non usare la password di collaudo in produzione. Solo dopo approvazione esplicita:
predisporre valori distinti nell'ambiente Production e verificare il rate limiter
Upstash esistente (`UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN`).
Senza Redis in Vercel Production il gate abilitato non accetta nuovi accessi.
In locale e Preview senza Redis il limite vale per singolo processo; con Redis
configurato un errore del servizio non permette lo sblocco. In assenza di un
IP certificato da Vercel viene usato un bucket condiviso. Il limite è 5 errori
in 15 minuti per IP e 60 verifiche al minuto in totale.

## Collaudo locale

Da una copia pulita senza env reali: `npm run build`, poi
`node scripts/test-private-access.mjs`. Il processo usa una credenziale effimera,
Chrome, provider deterministici e la porta locale 33148. Non genera file di
sessione. La suite Playwright ordinaria verifica le regressioni a gate disabilitato.
