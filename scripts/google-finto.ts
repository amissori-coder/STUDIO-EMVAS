// Server «Google finto» per i test automatici: imita in memoria le poche chiamate che la piattaforma fa
// a Google (consenso, token, Calendar, Gmail, Drive, Contatti). Non parla con Google e non serve a
// nient'altro che ai test: la piattaforma lo usa solo se GOOGLE_API_BASE punta qui.
// Uso: PORTA=4010 FINTO_EMAIL=studio@finto.test npx tsx scripts/google-finto.ts
import http from "node:http";

const PORTA = Number(process.env.PORTA ?? 4010);
const BASE = `http://127.0.0.1:${PORTA}`;

type Json = Record<string, unknown>;
interface Stato {
  email: string;
  token: Record<string, string>; // access/refresh token -> scope
  calendari: Record<string, Json>;
  eventi: Record<string, Json & { id: string; calendario: string }>;
  inviate: { id: string; threadId: string; mime: string }[];
  /** posta in arrivo consegnata dal test con /__posta: messaggi nel formato di Gmail, con gli allegati a parte */
  posta: { storia: number; messaggio: Json & { id: string } }[];
  allegati: Record<string, string>; // attachmentId -> contenuto in base64url
  storia: number;
  file: Record<string, Json & { id: string }>;
  caricamenti: Record<string, Json>;
  permessi: Json[];
  gruppi: Record<string, string>;
  contatti: Record<string, Json>;
  chiamate: string[];
  /** permessi che il finto utente deseleziona nella schermata di consenso */
  nega: string[];
}
const nuovoStato = (): Stato => ({ email: process.env.FINTO_EMAIL ?? "studio@finto.test", token: {}, calendari: {}, eventi: {}, inviate: [], posta: [], allegati: {}, storia: 1, file: {}, caricamenti: {}, permessi: [], gruppi: {}, contatti: {}, chiamate: [], nega: [] });
let stato = nuovoStato();
let n = 0;
const id = (p: string) => `${p}${++n}`;

function corpo(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve) => {
    const pezzi: Buffer[] = [];
    req.on("data", (c: Buffer) => pezzi.push(c));
    req.on("end", () => resolve(Buffer.concat(pezzi)));
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", BASE);
  const p = decodeURIComponent(url.pathname);
  const metodo = req.method ?? "GET";
  const dati = await corpo(req);
  const json = (): Json => (dati.length ? (JSON.parse(dati.toString("utf8")) as Json) : {});
  const rispondi = (status: number, body?: unknown, headers: Record<string, string> = {}) => {
    res.writeHead(status, { "Content-Type": "application/json", ...headers });
    res.end(body === undefined ? "" : JSON.stringify(body));
  };
  const errore = (status: number, message: string) => rispondi(status, { error: { code: status, message } });
  if (!p.startsWith("/__")) stato.chiamate.push(`${metodo} ${p}`);

  try {
    // --- strumenti del test
    if (p === "/__stato") return rispondi(200, stato);
    if (p === "/__azzera") {
      stato = nuovoStato();
      return rispondi(200, { ok: true });
    }
    if (p === "/__nega") {
      stato.nega = (url.searchParams.get("valore") ?? "").split(" ").filter(Boolean);
      return rispondi(200, { nega: stato.nega });
    }
    if (p === "/__posta") {
      // consegna un'email nella casella finta: { da, a?, cc?, oggetto, testo?, etichette?, testate?: { nome: valore }, allegati?: [{ nome, tipo, base64?, testo?, inline? }] }
      const b = json();
      const idMsg = id("msg");
      const allegati = ((b.allegati as Json[] | undefined) ?? []).map((a, i) => {
        const idAll = id("att");
        const contenuto = a.base64 ? Buffer.from(String(a.base64), "base64") : Buffer.from(String(a.testo ?? "contenuto di prova"), "utf8");
        stato.allegati[idAll] = contenuto.toString("base64url");
        return {
          partId: String(i + 1),
          mimeType: String(a.tipo ?? "application/octet-stream"),
          filename: String(a.nome),
          headers: a.inline ? [{ name: "Content-ID", value: `<img${i}@finto.test>` }, { name: "Content-Disposition", value: `inline; filename="${String(a.nome)}"` }] : [{ name: "Content-Disposition", value: `attachment; filename="${String(a.nome)}"` }],
          body: { attachmentId: idAll, size: Number(a.dimensione ?? contenuto.length) },
        };
      });
      stato.storia += 1;
      stato.posta.push({
        storia: stato.storia,
        messaggio: {
          id: idMsg,
          threadId: (b.conversazione as string) ?? id("thr"),
          labelIds: (b.etichette as string[] | undefined) ?? ["INBOX", "UNREAD"],
          snippet: String(b.testo ?? "").slice(0, 100),
          internalDate: String(Date.now()),
          payload: {
            mimeType: "multipart/mixed",
            headers: [
              { name: "From", value: String(b.da) },
              { name: "To", value: String(b.a ?? stato.email) },
              ...(b.cc ? [{ name: "Cc", value: String(b.cc) }] : []),
              { name: "Subject", value: String(b.oggetto ?? "(senza oggetto)") },
              { name: "Message-ID", value: `<${idMsg}@finto.test>` },
              ...Object.entries((b.testate as Record<string, string> | undefined) ?? {}).map(([name, value]) => ({ name, value })),
            ],
            parts: [{ partId: "0", mimeType: "text/plain", body: { data: Buffer.from(String(b.testo ?? ""), "utf8").toString("base64url") } }, ...allegati],
          },
        },
      });
      return rispondi(200, { id: idMsg });
    }
    if (p === "/__email") {
      stato.email = url.searchParams.get("valore") ?? stato.email;
      return rispondi(200, { email: stato.email });
    }

    // --- consenso e token
    if (p === "/auth") {
      const ritorno = new URL(url.searchParams.get("redirect_uri") ?? "");
      // /__nega nel test simula l'utente che deseleziona un permesso nella schermata di consenso
      const concesso = (url.searchParams.get("scope") ?? "").split(" ").filter((x) => !stato.nega.includes(x)).join(" ");
      ritorno.searchParams.set("code", Buffer.from(concesso).toString("base64url"));
      ritorno.searchParams.set("state", url.searchParams.get("state") ?? "");
      res.writeHead(302, { Location: ritorno.toString() });
      return res.end();
    }
    if (p === "/token") {
      const form = new URLSearchParams(dati.toString("utf8"));
      const scope = form.get("grant_type") === "refresh_token" ? stato.token[form.get("refresh_token") ?? ""] : Buffer.from(form.get("code") ?? "", "base64url").toString("utf8");
      if (scope === undefined) return rispondi(400, { error: "invalid_grant" });
      const access = id("accesso-");
      const refresh = id("rinnovo-");
      stato.token[access] = scope;
      stato.token[refresh] = scope;
      return rispondi(200, { access_token: access, refresh_token: refresh, expires_in: 3600, scope, token_type: "Bearer" });
    }

    // tutto il resto richiede un token valido
    const token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
    const scope = stato.token[token];
    if (scope === undefined) return errore(401, "Token non valido");
    const serve = (s: string) => scope.split(" ").includes(s);

    if (p === "/userinfo") return rispondi(200, { sub: "finto-1", email: stato.email, email_verified: true, name: "Utente Finto" });

    // --- Calendar
    if (p.startsWith("/calendar/v3/")) {
      if (!serve("https://www.googleapis.com/auth/calendar")) return errore(403, "Permesso Calendar mancante");
      const m = /^\/calendar\/v3\/calendars(?:\/([^/]+))?(?:\/events(?:\/([^/]+))?)?$/.exec(p);
      if (!m) return errore(404, "Non trovato");
      const [, cal, ev] = m;
      const haEventi = p.includes("/events");
      if (!cal && metodo === "POST") {
        const c = { id: id("cal-") + "@group.calendar.finto", ...json() };
        stato.calendari[c.id] = c;
        return rispondi(200, c);
      }
      if (cal && !haEventi) return cal === "primary" || stato.calendari[cal] ? rispondi(200, { id: cal }) : errore(404, "Calendario non trovato");
      if (cal !== "primary" && !stato.calendari[cal]) return errore(404, "Calendario non trovato");
      if (haEventi && !ev && metodo === "POST") {
        const b = json();
        const e = { ...b, id: id("ev"), calendario: cal, status: "confirmed", htmlLink: `https://calendar.google.com/calendar/event?eid=${n}` } as Stato["eventi"][string];
        if (b.conferenceData && url.searchParams.get("conferenceDataVersion") === "1") e.hangoutLink = `https://meet.google.com/fin-to${n}-abc`;
        stato.eventi[e.id] = e;
        return rispondi(200, e);
      }
      if (haEventi && !ev && metodo === "GET") {
        const min = url.searchParams.get("timeMin");
        const max = url.searchParams.get("timeMax");
        const filtro = url.searchParams.get("privateExtendedProperty");
        const quando = (e: Json) => {
          const s = e.start as { date?: string; dateTime?: string } | undefined;
          return new Date(s?.dateTime ?? `${s?.date}T00:00:00`).getTime();
        };
        const items = Object.values(stato.eventi)
          .filter((e) => e.calendario === cal)
          .filter((e) => (!min || quando(e) >= new Date(min).getTime() - 86_400_000) && (!max || quando(e) < new Date(max).getTime()))
          .filter((e) => {
            if (!filtro) return true;
            const [k, v] = filtro.split("=");
            return ((e.extendedProperties as { private?: Record<string, string> } | undefined)?.private ?? {})[k] === v;
          })
          .sort((a, b) => quando(a) - quando(b));
        return rispondi(200, { items });
      }
      if (ev) {
        const e = stato.eventi[ev];
        if (!e || e.calendario !== cal) return errore(404, "Evento non trovato");
        if (metodo === "DELETE") {
          delete stato.eventi[ev];
          return rispondi(204);
        }
        if (metodo === "PATCH") {
          Object.assign(e, json());
          return rispondi(200, e);
        }
        return rispondi(200, e);
      }
    }

    // --- Gmail
    if (p.startsWith("/gmail/v1/users/me/")) {
      const resto = p.slice("/gmail/v1/users/me/".length);
      if (resto === "messages/send") {
        if (!serve("https://www.googleapis.com/auth/gmail.send")) return errore(403, "Permesso di invio mancante");
        const b = json();
        const m = { id: id("msg"), threadId: (b.threadId as string) ?? id("thr"), mime: Buffer.from(String(b.raw), "base64url").toString("utf8") };
        stato.inviate.push(m);
        return rispondi(200, { id: m.id, threadId: m.threadId, labelIds: ["SENT"] });
      }
      if (!serve("https://www.googleapis.com/auth/gmail.readonly")) return errore(403, "Permesso di lettura mancante");
      if (resto === "profile") return rispondi(200, { emailAddress: stato.email, historyId: String(stato.storia) });
      if (resto === "messages") return rispondi(200, { messages: stato.posta.map((m) => ({ id: m.messaggio.id, threadId: m.messaggio.threadId })), resultSizeEstimate: stato.posta.length });
      if (resto === "history") {
        const da = Number(url.searchParams.get("startHistoryId") ?? 0);
        const nuovi = stato.posta.filter((m) => m.storia > da);
        return rispondi(200, { history: nuovi.map((m) => ({ id: String(m.storia), messagesAdded: [{ message: { id: m.messaggio.id, threadId: m.messaggio.threadId } }] })), historyId: String(stato.storia) });
      }
      const allegato = /^messages\/([^/]+)\/attachments\/(.+)$/.exec(resto);
      if (allegato) {
        const dato = stato.allegati[allegato[2]];
        return dato ? rispondi(200, { data: dato, size: Buffer.from(dato, "base64url").length }) : errore(404, "Allegato non trovato");
      }
      if (resto.startsWith("messages/")) {
        const consegnato = stato.posta.find((m) => m.messaggio.id === resto.slice(9));
        if (consegnato) return rispondi(200, consegnato.messaggio);
        return rispondi(200, { id: resto.slice(9), payload: { headers: [{ name: "Message-ID", value: "<originale@finto.test>" }] } });
      }
      return errore(404, "Non trovato");
    }

    // --- Drive
    if (p.startsWith("/drive/v3/") || p.startsWith("/upload/drive/v3/")) {
      if (!serve("https://www.googleapis.com/auth/drive.file")) return errore(403, "Permesso Drive mancante");
      const genitoriValidi = (b: Json) => ((b.parents as string[] | undefined) ?? []).every((g) => stato.file[g] && !stato.file[g].trashed);
      if (p === "/drive/v3/files" && metodo === "POST") {
        const b = json();
        if (!genitoriValidi(b)) return errore(404, "Cartella non trovata");
        const f = { ...b, id: id("file") };
        stato.file[f.id] = f;
        return rispondi(200, { id: f.id });
      }
      if (p === "/upload/drive/v3/files" && metodo === "POST") {
        const b = json();
        if (!genitoriValidi(b)) return errore(404, "Cartella non trovata");
        const sessione = id("sessione");
        stato.caricamenti[sessione] = { ...b, mimeType: req.headers["x-upload-content-type"], attesi: Number(req.headers["x-upload-content-length"]) };
        return rispondi(200, {}, { Location: `${BASE}/upload/drive/v3/sessione/${sessione}` });
      }
      const sess = /^\/upload\/drive\/v3\/sessione\/(.+)$/.exec(p);
      if (sess && metodo === "PUT") {
        const meta = stato.caricamenti[sess[1]];
        if (!meta) return errore(404, "Sessione non trovata");
        if (meta.attesi !== dati.length) return errore(400, "Dimensione diversa da quella dichiarata");
        const f = { ...meta, id: id("file"), size: dati.length };
        stato.file[f.id] = f;
        delete stato.caricamenti[sess[1]];
        return rispondi(200, { id: f.id });
      }
      const perm = /^\/drive\/v3\/files\/([^/]+)\/permissions$/.exec(p);
      if (perm && metodo === "POST") {
        if (!stato.file[perm[1]]) return errore(404, "File non trovato");
        stato.permessi.push({ file: perm[1], ...json() });
        return rispondi(200, { id: id("perm") });
      }
      const uno = /^\/drive\/v3\/files\/([^/]+)$/.exec(p);
      if (uno && metodo === "PATCH") {
        if (!stato.file[uno[1]]) return errore(404, "File non trovato");
        Object.assign(stato.file[uno[1]], json());
        return rispondi(200, { id: uno[1] });
      }
      return errore(404, "Non trovato");
    }

    // --- Contatti (People API)
    if (p.startsWith("/people/v1/")) {
      if (!serve("https://www.googleapis.com/auth/contacts")) return errore(403, "Permesso Contatti mancante");
      const resto = p.slice("/people/v1/".length);
      if (resto === "contactGroups" && metodo === "POST") {
        const nome = String((json().contactGroup as Json | undefined)?.name ?? "");
        if (Object.values(stato.gruppi).includes(nome)) return errore(409, "Etichetta già esistente");
        const rn = `contactGroups/${id("g")}`;
        stato.gruppi[rn] = nome;
        return rispondi(200, { resourceName: rn, name: nome });
      }
      if (resto === "contactGroups") return rispondi(200, { contactGroups: Object.entries(stato.gruppi).map(([resourceName, name]) => ({ resourceName, name })) });
      if (resto === "people:createContact" && metodo === "POST") {
        const rn = `people/${id("c")}`;
        stato.contatti[rn] = { ...json(), resourceName: rn, etag: "v1" };
        return rispondi(200, stato.contatti[rn]);
      }
      const m = /^(people\/[^:/]+)(?::(updateContact|deleteContact))?$/.exec(resto);
      if (m) {
        const c = stato.contatti[m[1]];
        if (!c) return errore(404, "Contatto non trovato");
        if (m[2] === "deleteContact") {
          delete stato.contatti[m[1]];
          return rispondi(200, {});
        }
        if (m[2] === "updateContact") {
          const b = json();
          if (b.etag !== c.etag) return errore(400, "etag non aggiornato");
          Object.assign(c, b, { etag: `v${n++}` });
          return rispondi(200, c);
        }
        return rispondi(200, c);
      }
    }
    return errore(404, `Non gestito: ${metodo} ${p}`);
  } catch (e) {
    console.error("[google finto]", e);
    return errore(500, e instanceof Error ? e.message : "errore");
  }
});

server.listen(PORTA, "127.0.0.1", () => console.log(`Google finto in ascolto su ${BASE} (account ${stato.email})`));
