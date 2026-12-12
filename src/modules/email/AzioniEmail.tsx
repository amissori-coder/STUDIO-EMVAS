"use client";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { Archive, ArchiveRestore, ListPlus, Mail, Star } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { avvisa } from "@/components/ui/avvisi";
import { cn } from "@/lib/utils";
import { aggiornaEmailAction, segnaLettaAction, type OperazioneEmail } from "./actions";

/**
 * Le azioni dell'email aperta, con gli stessi tasti di Gmail: `e` archivia e torna all'elenco,
 * `s` stella, Maiusc+`u` la rimette tra quelle da leggere e torna all'elenco, `t` crea un'attività.
 */
export function AzioniEmail({ emailId, archiviata, speciale, creaAttivitaHref }: { emailId: string; archiviata: boolean; speciale: boolean; creaAttivitaHref: string }) {
  const router = useRouter();
  const [inCorso, avvia] = useTransition();

  function fai(op: OperazioneEmail, fatto: string | null, tornaAllElenco: boolean, contraria?: OperazioneEmail) {
    avvia(async () => {
      const r = await aggiornaEmailAction([emailId], op);
      if (r.error) {
        avvisa(r.error);
        return;
      }
      if (fatto)
        avvisa(fatto, {
          annulla: contraria
            ? async () => {
                const indietro = await aggiornaEmailAction([emailId], contraria);
                if (indietro.error) throw new Error(indietro.error);
              }
            : undefined,
        });
      if (tornaAllElenco) router.push("/email");
      else router.refresh();
    });
  }

  return (
    <>
      <Button href={creaAttivitaHref} variant="secondary" data-tasto="t" title="Crea un'attività da questa email (t)">
        <ListPlus className="h-4 w-4" /> Crea attività
      </Button>
      <Button
        variant="outline"
        size="icon"
        disabled={inCorso}
        data-tasto="s"
        aria-pressed={speciale}
        aria-label={speciale ? "Togli la stella" : "Metti la stella"}
        title={speciale ? "Speciale: togli la stella (s)" : "Metti la stella (s)"}
        onClick={() => fai(speciale ? "togli-stella" : "stella", null, false)}
      >
        <Star className={cn("h-4 w-4", speciale && "text-accent-500")} fill={speciale ? "currentColor" : "none"} />
      </Button>
      <Button variant="outline" disabled={inCorso} data-tasto="U" title="Segna come da leggere e torna all'elenco (Maiusc+u)" onClick={() => fai("da-leggere", "Segnata come da leggere.", true)}>
        <Mail className="h-4 w-4" /> Da leggere
      </Button>
      {archiviata ? (
        <Button variant="outline" disabled={inCorso} data-tasto="e" title="Riporta in arrivo (e)" onClick={() => fai("ripristina", "Email riportata in arrivo.", false, "archivia")}>
          <ArchiveRestore className="h-4 w-4" /> Ripristina
        </Button>
      ) : (
        <Button variant="outline" disabled={inCorso} data-tasto="e" title="Archivia e torna all'elenco (e)" onClick={() => fai("archivia", "Email archiviata.", true, "ripristina")}>
          <Archive className="h-4 w-4" /> Archivia
        </Button>
      )}
    </>
  );
}

/**
 * Segna come letta l'email aperta, una volta sola, dal browser. Non lo fa la pagina mentre si disegna:
 * altrimenti «Da leggere» verrebbe annullato dal ricaricamento della pagina stessa.
 */
export function SegnaLetta({ emailId }: { emailId: string }) {
  useEffect(() => {
    void segnaLettaAction(emailId);
  }, [emailId]);
  return null;
}
