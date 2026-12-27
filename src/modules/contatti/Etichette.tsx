import { Badge } from "@/components/ui/Badge";
import { ISCRIZIONI, type Persona } from "@/lib/contatti-regole";

/** Che cos'è questa persona per lo studio, in una o due parole: cliente, iscritto, chi non vuole email. */
export function StatoContatto({ p }: { p: Pick<Persona, "clienti" | "clienteAttivo" | "iscrizione"> }) {
  return (
    <>
      {p.clienteAttivo ? <Badge color="blue">Cliente</Badge> : p.clienti.length > 0 && <Badge>Ex cliente</Badge>}
      {p.iscrizione && <Badge color={p.iscrizione === "ISCRITTO" ? "green" : p.iscrizione === "IN_ATTESA" ? "yellow" : "orange"}>{ISCRIZIONI[p.iscrizione]}</Badge>}
      {!p.clienti.length && !p.iscrizione && <Badge>Contatto</Badge>}
    </>
  );
}
