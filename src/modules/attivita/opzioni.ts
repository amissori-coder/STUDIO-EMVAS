import "server-only";
import { prisma } from "@/lib/db";
import { passaggiDelModello } from "@/lib/adempimenti/passaggi";

/** Opzioni per i form attività: clienti attivi (più quello eventualmente già selezionato), staff attivo, catalogo adempimenti. */
export async function caricaOpzioniForm(opts: { includiClienteId?: string | null; includiUtenteId?: string | null } = {}) {
  const [clienti, utenti, templates] = await Promise.all([
    prisma.client.findMany({
      where: { OR: [{ attivo: true }, ...(opts.includiClienteId ? [{ id: opts.includiClienteId }] : [])] },
      select: { id: true, denominazione: true },
      orderBy: { denominazione: "asc" },
    }),
    prisma.user.findMany({
      where: { ruolo: { in: ["ADMIN", "COLLABORATORE"] }, OR: [{ attivo: true }, ...(opts.includiUtenteId ? [{ id: opts.includiUtenteId }] : [])] },
      // `attivo` serve ai menu per marcare «(disattivato)» l'assegnatario attuale che non è più in studio
      select: { id: true, nome: true, attivo: true },
      orderBy: { nome: "asc" },
    }),
    prisma.adempimentoTemplate.findMany({ select: { id: true, nome: true, categoria: true, codice: true, passaggi: true, ricorrenza: true }, orderBy: [{ ordine: "asc" }, { nome: "asc" }] }),
  ]);
  // di ogni adempimento il form mostra i passaggi che un'attività nuova seguirà
  return {
    clienti,
    utenti,
    templates: templates.map((t) => {
      const passaggi = passaggiDelModello(t).map((x) => x.nome);
      return { id: t.id, nome: t.nome, categoria: t.categoria, passaggi, percorso: t.ricorrenza === "UNA_TANTUM" && passaggi.length > 0 };
    }),
  };
}
