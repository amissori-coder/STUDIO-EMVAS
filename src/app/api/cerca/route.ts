import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, isStaff } from "@/lib/auth/guards";
import { STATI_TASK_APERTI } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import { emailVisibile } from "@/modules/email/visibilita";

export interface RisultatoRicerca {
  tipo: "cliente" | "attivita" | "documento" | "email";
  id: string;
  titolo: string;
  dettaglio: string;
  href: string;
}

const PER_TIPO = 5;

/**
 * Ricerca globale dello staff: clienti, attività, documenti ed email. Le email rispettano la stessa
 * regola dell'elenco (emailVisibile): quelle non associate le vede solo il titolare della casella.
 * Su SQLite `contains` ignora maiuscole e minuscole; con PostgreSQL servirà `mode: "insensitive"`.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !isStaff(user)) return NextResponse.json({ risultati: [] }, { status: 401 });
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ risultati: [] });

  const [clienti, attivita, documenti, email] = await Promise.all([
    prisma.client.findMany({
      where: { OR: [{ denominazione: { contains: q } }, { partitaIva: { contains: q } }, { codiceFiscale: { contains: q } }, { email: { contains: q } }] },
      select: { id: true, denominazione: true, partitaIva: true, codiceFiscale: true, comune: true, attivo: true },
      orderBy: [{ attivo: "desc" }, { denominazione: "asc" }, { id: "asc" }],
      take: PER_TIPO,
    }),
    prisma.task.findMany({
      where: { titolo: { contains: q }, stato: { in: STATI_TASK_APERTI } },
      select: { id: true, titolo: true, scadenza: true, client: { select: { denominazione: true } } },
      orderBy: [{ scadenza: "asc" }, { id: "asc" }],
      take: PER_TIPO,
    }),
    prisma.document.findMany({
      where: { nome: { contains: q } },
      select: { id: true, nome: true, createdAt: true, client: { select: { id: true, denominazione: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PER_TIPO,
    }),
    prisma.emailMessage.findMany({
      where: { AND: [{ OR: [{ subject: { contains: q } }, { fromAddr: { contains: q } }, { fromName: { contains: q } }] }, emailVisibile(user.id)] },
      select: { id: true, subject: true, fromName: true, fromAddr: true, receivedAt: true },
      orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
      take: PER_TIPO,
    }),
  ]);

  const risultati: RisultatoRicerca[] = [
    ...clienti.map((c) => ({
      tipo: "cliente" as const,
      id: c.id,
      titolo: c.denominazione,
      dettaglio: [c.partitaIva ? `P. IVA ${c.partitaIva}` : c.codiceFiscale ? `C.F. ${c.codiceFiscale}` : null, c.comune, c.attivo ? null : "archiviato"].filter(Boolean).join(" · "),
      href: `/clienti/${c.id}`,
    })),
    ...attivita.map((t) => ({
      tipo: "attivita" as const,
      id: t.id,
      titolo: t.titolo,
      dettaglio: [t.client?.denominazione, `scadenza ${formatDate(t.scadenza)}`].filter(Boolean).join(" · "),
      href: `/attivita/${t.id}`,
    })),
    ...documenti.map((d) => ({
      tipo: "documento" as const,
      id: d.id,
      titolo: d.nome,
      dettaglio: [d.client.denominazione, formatDate(d.createdAt)].join(" · "),
      // apre subito l'anteprima del file, nell'archivio documenti filtrato sul suo cliente
      href: `/documenti?cliente=${d.client.id}&apri=${d.id}`,
    })),
    ...email.map((e) => ({
      tipo: "email" as const,
      id: e.id,
      titolo: e.subject || "(senza oggetto)",
      dettaglio: [e.fromName || e.fromAddr, formatDate(e.receivedAt)].join(" · "),
      href: `/email/${e.id}`,
    })),
  ];
  return NextResponse.json({ risultati });
}
