import { emailValida } from "@/lib/contatti-regole";

/**
 * Legge un elenco di contatti da un file CSV: quello che si scarica da Mailchimp, un foglio di Excel salvato come
 * CSV, o una semplice colonna di indirizzi. Modulo puro: gira nel browser, prima di mandare qualcosa al server.
 */
export interface RigaImportata {
  email: string;
  nome: string | null;
  azienda: string | null;
  telefono: string | null;
  /** quando ha dato il consenso, se il file lo dice */
  iscrittoIl: Date | null;
}
export interface ElencoLetto {
  righe: RigaImportata[];
  /** righe con qualcosa scritto ma senza un indirizzo valido */
  senzaEmail: number;
  /** lo stesso indirizzo scritto più volte */
  ripetute: number;
}

export const TIPI_IMPORTAZIONE = {
  ISCRITTI: "Iscritti: hanno chiesto di ricevere le comunicazioni",
  CANCELLATI: "Cancellati: non vogliono più riceverne",
  ALTRI: "Altri contatti: solo in rubrica, senza email informative",
} as const;
export type TipoImportazione = keyof typeof TIPI_IMPORTAZIONE;

/** Mailchimp scarica tre file con il significato nel nome: «subscribed…», «unsubscribed…», «cleaned…» (indirizzi che non ricevono). */
export function tipoDalNome(nome: string): TipoImportazione | null {
  if (/unsubscribed|cleaned/i.test(nome)) return "CANCELLATI";
  return /subscribed/i.test(nome) ? "ISCRITTI" : null;
}

/** Righe e celle, con le virgolette di Excel; il separatore è quello più usato nella prima riga. */
export function celle(testo: string): string[][] {
  const t = testo.replace(/^\uFEFF/, "");
  const prima = (/^(?:"(?:[^"]|"")*"|[^\r\n"])*/.exec(t)?.[0] ?? "").replace(/"(?:[^"]|"")*"/g, "");
  const conta = (s: string) => prima.split(s).length;
  const separatore = [",", ";", "\t"].reduce((a, b) => (conta(b) > conta(a) ? b : a));
  const righe: string[][] = [];
  let riga: string[] = [];
  let cella = "";
  let dentro = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (dentro) {
      if (c !== '"') cella += c;
      else if (t[i + 1] === '"') {
        cella += '"';
        i++;
      } else dentro = false;
    } else if (c === '"' && !cella.trim()) {
      dentro = true;
      cella = "";
    } else if (c === separatore || c === "\n") {
      riga.push(cella.trim());
      cella = "";
      if (c === "\n") {
        righe.push(riga);
        riga = [];
      }
    } else if (c !== "\r") cella += c;
  }
  riga.push(cella.trim());
  righe.push(riga);
  return righe.filter((r) => r.some(Boolean));
}

const COLONNE = {
  email: /^(e-?mail|email address|indirizzo e-?mail|posta elettronica|e-?mail 1 - value)$/i,
  nome: /^(first name|nome|given name|name|nominativo|nome e cognome|contatto|referente)$/i,
  cognome: /^(last name|cognome|family name)$/i,
  azienda: /^(company|azienda|societ[aà]|ragione sociale|denominazione|organization( 1 - name| name)?)$/i,
  iscrittoIl: /^(confirm_time|optin_time|data (di )?iscrizione|iscritto il)$/i,
  telefono: /^(phone|phone number|telefono|tel\.?|cellulare|phone 1 - value)$/i,
};

/** «2021-03-04 10:11:12» (Mailchimp, ora UTC) o «04/03/2021» (Excel in italiano). */
function data(testo: string): Date | null {
  const iso = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d))?/.exec(testo);
  const it = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(testo);
  const d = iso ? new Date(Date.UTC(+iso[1]!, +iso[2]! - 1, +iso[3]!, +(iso[4] ?? 12), +(iso[5] ?? 0))) : it ? new Date(Date.UTC(+it[3]!, +it[2]! - 1, +it[1]!, 12)) : null;
  return d && !Number.isNaN(d.getTime()) && d.getUTCFullYear() > 1990 && d.getTime() < Date.now() ? d : null;
}

export function leggiElenco(testo: string): ElencoLetto {
  const righe = celle(testo);
  const titoli = righe[0] ?? [];
  const colonna = (k: keyof typeof COLONNE) => titoli.findIndex((t) => COLONNE[k].test(t));
  const conTitoli = !titoli.some((t) => emailValida(t));
  const dove = conTitoli ? { email: colonna("email"), nome: colonna("nome"), cognome: colonna("cognome"), azienda: colonna("azienda"), telefono: colonna("telefono"), iscrittoIl: colonna("iscrittoIl") } : { email: -1, nome: -1, cognome: -1, azienda: -1, telefono: -1, iscrittoIl: -1 };
  const viste = new Map<string, RigaImportata>();
  let senzaEmail = 0;
  let ripetute = 0;
  for (const r of conTitoli ? righe.slice(1) : righe) {
    const cella = (i: number, max: number) => (i >= 0 ? (r[i] ?? "").replace(/\s+/g, " ").slice(0, max).trim() : "");
    // senza una colonna riconosciuta vale la prima cella che è un indirizzo
    const email = emailValida(dove.email >= 0 ? r[dove.email] : r.find((c) => emailValida(c)));
    if (!email) {
      senzaEmail++;
      continue;
    }
    if (viste.has(email)) {
      ripetute++;
      continue;
    }
    viste.set(email, { email, nome: [cella(dove.nome, 80), cella(dove.cognome, 79)].filter(Boolean).join(" ") || null, azienda: cella(dove.azienda, 160) || null, telefono: cella(dove.telefono, 40) || null, iscrittoIl: data(cella(dove.iscrittoIl, 40)) });
  }
  return { righe: [...viste.values()], senzaEmail, ripetute };
}
