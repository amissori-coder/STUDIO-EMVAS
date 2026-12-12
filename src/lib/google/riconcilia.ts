import { createHash } from "node:crypto";

/**
 * Riconciliazione a senso unico fra i dati della piattaforma e gli oggetti creati su Google
 * (eventi di calendario, contatti). File senza accesso alla rete né al database: si prova nei test.
 */
export interface Voce<T> {
  chiave: string;
  hash: string;
  dati: T;
}
export interface Collegamento {
  chiave: string;
  googleId: string;
  hash: string;
}
export interface Piano<T> {
  crea: Voce<T>[];
  aggiorna: (Voce<T> & { googleId: string })[];
  elimina: Collegamento[];
  invariate: number;
}

/** Impronta stabile del contenuto: cambia solo se cambiano i dati scritti su Google. */
export function improntaDati(dati: unknown): string {
  return createHash("sha1").update(JSON.stringify(dati)).digest("hex").slice(0, 16);
}

export function voce<T>(chiave: string, dati: T): Voce<T> {
  return { chiave, dati, hash: improntaDati(dati) };
}

/** Che cosa creare, aggiornare ed eliminare su Google per farlo coincidere con le voci desiderate. */
export function pianoRiconciliazione<T>(desiderate: Voce<T>[], esistenti: Collegamento[]): Piano<T> {
  const perChiave = new Map(esistenti.map((c) => [c.chiave, c]));
  const volute = new Set(desiderate.map((v) => v.chiave));
  const piano: Piano<T> = { crea: [], aggiorna: [], elimina: [], invariate: 0 };
  for (const v of desiderate) {
    const c = perChiave.get(v.chiave);
    if (!c) piano.crea.push(v);
    else if (c.hash !== v.hash) piano.aggiorna.push({ ...v, googleId: c.googleId });
    else piano.invariate++;
  }
  for (const c of esistenti) if (!volute.has(c.chiave)) piano.elimina.push(c);
  return piano;
}

/** Giorno successivo in formato AAAA-MM-GG (la fine di un evento di un giorno intero è esclusa). */
export function giornoDopo(giorno: string): string {
  const [a, m, g] = giorno.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1, g + 1));
  return d.toISOString().slice(0, 10);
}

export interface DatiScadenza {
  id: string;
  titolo: string;
  giorno: string; // AAAA-MM-GG
  cliente: string | null;
  priorita: string;
  stato: string;
  note: string | null;
}

/** Evento di un giorno intero per una scadenza. */
export function eventoScadenza(t: DatiScadenza, appUrl: string) {
  const url = `${appUrl.replace(/\/$/, "")}/attivita/${t.id}`;
  const righe = [t.cliente ? `Cliente: ${t.cliente}` : null, t.priorita === "ALTA" ? "Priorità alta" : null, t.stato === "IN_CORSO" ? "In corso" : null, t.note, `Apri in Studio EMVAS: ${url}`];
  return {
    summary: t.cliente ? `${t.titolo} · ${t.cliente}` : t.titolo,
    description: righe.filter(Boolean).join("\n"),
    start: { date: t.giorno },
    end: { date: giornoDopo(t.giorno) },
    transparency: "transparent", // una scadenza non occupa l'agenda
    source: { title: "Studio EMVAS", url },
    ...(t.priorita === "ALTA" ? { colorId: "11" } : {}),
  };
}

export interface DatiContatto {
  nome: string;
  azienda: string | null;
  ruolo: string | null;
  email: string | null;
  telefono: string | null;
}

/** Corpo di un contatto per la People API. */
export function personaGoogle(c: DatiContatto, gruppo: string) {
  return {
    names: [{ unstructuredName: c.nome }],
    ...(c.azienda ? { organizations: [{ name: c.azienda, ...(c.ruolo ? { title: c.ruolo } : {}) }] } : {}),
    ...(c.email ? { emailAddresses: [{ value: c.email, type: "work" }] } : {}),
    ...(c.telefono ? { phoneNumbers: [{ value: c.telefono, type: "work" }] } : {}),
    memberships: [{ contactGroupMembership: { contactGroupResourceName: gruppo } }],
  };
}
