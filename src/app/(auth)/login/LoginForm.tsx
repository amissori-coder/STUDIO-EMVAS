"use client";
import { useActionState, useCallback, useRef, useState } from "react";
import { loginAction, type LoginState } from "./actions";
import { risolviSfida, type Sfida } from "@/lib/sfida-browser";
import { Input, Field } from "@/components/ui/Input";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Alert } from "@/components/ui/Alert";

const ERRORI: Record<string, string> = {
  "google-non-configurato": "L'accesso con Google non è configurato.",
  "google-stato": "Sessione di accesso Google non valida: riprova.",
  "google-utente": "Nessun utente dello studio corrisponde a questo account Google.",
  "google-dominio": "Account Google non appartenente al dominio dello studio.",
  "google-errore": "Errore durante l'accesso con Google.",
  "google-negato": "Accesso con Google annullato.",
  "codice-scaduto": "La richiesta di accesso è scaduta (dura 10 minuti): inserisci di nuovo email e password.",
};

type Robot = "" | "calcolo" | "fatto" | "errore";
const STATO_ROBOT: Record<Robot, string> = { "": "", calcolo: "Verifica in corso…", fatto: "Verifica riuscita", errore: "Verifica non riuscita: togli e rimetti la spunta" };

export function LoginForm({ next, googleEnabled, errore, messaggio, antirobot }: { next: string; googleEnabled: boolean; errore?: string; messaggio?: string; antirobot: boolean }) {
  const erroreUrl = errore ? ERRORI[errore] ?? "Si è verificato un errore." : null;

  // «Non sono un robot»: spuntando la casella il browser chiede un calcolo alla piattaforma e lo esegue (meno di un
  // secondo); il risultato parte con email e password. Ogni prova vale per un solo tentativo: dopo una risposta
  // della piattaforma, se la casella è ancora spuntata, se ne prepara subito un'altra senza chiedere niente.
  const [spuntata, setSpuntata] = useState(false);
  const spuntataOra = useRef(false);
  const [robot, setRobot] = useState<Robot>("");
  const [prova, setProva] = useState<{ codice: string; numero: string } | null>(null);
  const giro = useRef(0);
  const supera = useCallback(async () => {
    const mio = ++giro.current;
    setProva(null);
    setRobot("calcolo");
    try {
      const r = await fetch("/api/contatto/sfida?per=accesso", { cache: "no-store" });
      const s = (await r.json()) as Partial<Sfida> & { ok?: boolean };
      if (!r.ok || !s.ok || !s.sale || !s.traguardo || !s.codice || !s.massimo) throw new Error("prova non disponibile");
      const numero = await risolviSfida({ sale: s.sale, traguardo: s.traguardo, massimo: s.massimo });
      if (numero === null) throw new Error("prova senza soluzione");
      if (mio !== giro.current) return; // nel frattempo la casella è stata tolta o ne è partita un'altra
      setProva({ codice: s.codice, numero: String(numero) });
      setRobot("fatto");
    } catch {
      if (mio === giro.current) setRobot("errore");
    }
  }, []);
  const spunta = (si: boolean) => {
    setSpuntata(si);
    spuntataOra.current = si;
    if (si) void supera();
    else {
      giro.current++;
      setProva(null);
      setRobot("");
    }
  };
  const [state, action] = useActionState<LoginState, FormData>(async (prima, dati) => {
    const esito = await loginAction(prima, dati);
    // la piattaforma ha risposto a un tentativo (password sbagliata, per esempio): la prova usata non vale più
    if (antirobot && spuntataOra.current) void supera();
    return esito;
  }, {});

  return (
    <div className="w-full rounded-xl border border-slate-200 bg-white p-6">
      {messaggio && <Alert kind="success" className="mb-4">{messaggio}</Alert>}
      {(state.error || erroreUrl) && <Alert kind="error" className="mb-4">{state.error ?? erroreUrl}</Alert>}
      <form
        action={action}
        className="space-y-4"
        onSubmit={(e) => {
          // la casella è spuntata ma il calcolo non è ancora finito: si aspetta, senza mandare un tentativo a vuoto
          if (antirobot && !prova) e.preventDefault();
        }}
      >
        <input type="hidden" name="next" value={next} />
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="username" required placeholder="nome@studio.it" />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
        {antirobot && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-800">
              <input type="checkbox" name="umano" value="1" required checked={spuntata} onChange={(e) => spunta(e.target.checked)} className="h-[18px] w-[18px] shrink-0 rounded border-slate-300" />
              Non sono un robot
              <span role="status" className={`ml-auto text-right text-xs ${robot === "errore" ? "text-red-700" : robot === "fatto" ? "text-emerald-700" : "text-slate-500"}`}>
                {STATO_ROBOT[robot]}
              </span>
            </label>
            <input type="hidden" name="sfida" value={prova?.codice ?? ""} />
            <input type="hidden" name="sfida_numero" value={prova?.numero ?? ""} />
            <noscript>
              <p className="mt-2 text-xs text-slate-600">Per entrare serve JavaScript attivo nel browser: la casella esegue un breve calcolo che distingue le persone dai programmi automatici.</p>
            </noscript>
          </div>
        )}
        <SubmitButton className="w-full" size="lg" pendingText="Accesso in corso…" disabled={antirobot && spuntata && !prova && robot === "calcolo"}>
          Accedi
        </SubmitButton>
      </form>
      {googleEnabled && (
        <>
          <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            oppure
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <a
            href={`/api/auth/google?mode=login${next ? `&next=${encodeURIComponent(next)}` : ""}`}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:border-slate-400 hover:bg-slate-50"
          >
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.43.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.77.42 3.45 1.18 4.94l3.66-2.84z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
            </svg>
            Accedi con Google (staff)
          </a>
        </>
      )}
    </div>
  );
}
