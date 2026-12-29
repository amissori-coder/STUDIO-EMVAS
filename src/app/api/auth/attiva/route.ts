import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { apriSessione } from "@/lib/auth/accesso";
import { deveAttivareDuePassaggi } from "@/lib/auth/protezioni";
import { destinazioneDopoAccesso } from "@/lib/auth/redirect";
import { chiudiSecondoPasso, leggiSecondoPasso } from "@/lib/auth/secondo-passo";
import { generaCodiciRecupero, impronta, verificaTotp } from "@/lib/auth/totp";
import { MESSAGGI_CODICE } from "@/lib/auth/verifica-codice";
import { checkRateLimit, clientIpFromHeaders, recordAttempt, resetRateLimit } from "@/lib/auth/rate-limit";
import { notify } from "@/lib/notifications";

export const runtime = "nodejs";

const QUINDICI_MINUTI = 15 * 60 * 1000;
const SENZA_MEMORIA = { "Cache-Control": "no-store" };
const RICOMINCIA = { ok: false, ricomincia: true, messaggio: "La richiesta di accesso è scaduta o non è più valida: inserisci di nuovo email e password." };

/**
 * Attivazione obbligatoria della verifica in due passaggi, durante l'accesso (pagina /login/attiva): la password è
 * già stata controllata (cookie del passaggio intermedio), qui arriva il primo codice letto dall'app. Solo se è giusto
 * la verifica diventa attiva e la sessione si apre; la risposta porta i codici di recupero, mostrati una volta sola.
 *
 * È una chiamata dalla pagina e non una Server Action: una action che apre la sessione fa ridisegnare la pagina, che a
 * quel punto rimanda dentro, e i codici di recupero non si vedrebbero mai. Il corpo JSON e l'intestazione propria
 * fanno sì che un altro sito non possa inviarla (il browser chiederebbe prima il permesso, che qui non c'è).
 */
export async function POST(request: NextRequest) {
  if (request.headers.get("x-emvas-richiesta") !== "attiva" || !(request.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json({ ok: false, messaggio: "Richiesta non valida." }, { status: 400, headers: SENZA_MEMORIA });
  }
  const passo = await leggiSecondoPasso();
  if (!passo) return NextResponse.json(RICOMINCIA, { status: 401, headers: SENZA_MEMORIA });
  let codice = "";
  try {
    codice = String(((await request.json()) as { codice?: unknown }).codice ?? "").trim().slice(0, 12);
  } catch {
    // corpo non leggibile: resta vuoto e si risponde come a un codice mancante
  }
  if (!codice) return NextResponse.json({ ok: false, messaggio: "Inserisci il codice di 6 cifre mostrato dall'app." }, { status: 400, headers: SENZA_MEMORIA });

  const ip = clientIpFromHeaders(request.headers);
  const limiti = [
    { k: `totp:conferma:${passo.sub}`, max: 5 },
    { k: `attiva:ip:${ip}`, max: 30 },
  ];
  const bloccati = limiti.map((l) => checkRateLimit(l.k, l.max, QUINDICI_MINUTI)).filter((r) => !r.ok);
  if (bloccati.length) {
    const minuti = Math.max(1, Math.ceil(Math.max(...bloccati.map((b) => b.retryAfterSec)) / 60));
    return NextResponse.json({ ok: false, messaggio: `Troppi codici errati. Riprova tra ${minuti === 1 ? "1 minuto" : `${minuti} minuti`}.` }, { status: 429, headers: SENZA_MEMORIA });
  }

  const user = await prisma.user.findUnique({ where: { id: passo.sub } });
  // password reimpostata, persona disattivata, verifica già attivata altrove o obbligo tolto nel frattempo: si ricomincia
  if (!user || !user.attivo || user.sessionVersion !== passo.sv || !user.totpSecret || !deveAttivareDuePassaggi(user)) {
    await chiudiSecondoPasso();
    return NextResponse.json(RICOMINCIA, { status: 401, headers: SENZA_MEMORIA });
  }

  const v = verificaTotp(user.totpSecret, codice);
  if (!v.ok) {
    if (v.motivo === "errato") for (const l of limiti) recordAttempt(l.k, QUINDICI_MINUTI);
    return NextResponse.json({ ok: false, messaggio: v.motivo === "formato" ? "Inserisci le 6 cifre mostrate dall'app." : MESSAGGI_CODICE[v.motivo] }, { status: 400, headers: SENZA_MEMORIA });
  }

  const codici = generaCodiciRecupero();
  const attivata = await prisma.user.updateMany({
    // la stessa chiave e la stessa versione lette sopra: se nel frattempo è cambiato qualcosa, il codice non vale
    where: { id: user.id, totpAttivo: false, totpSecret: user.totpSecret, sessionVersion: passo.sv },
    data: { totpAttivo: true, totpConfermato: new Date(), totpUltimoPasso: v.passo, totpRecupero: codici.map(impronta).join(","), sessionVersion: { increment: 1 } },
  });
  if (attivata.count === 0) {
    await chiudiSecondoPasso();
    return NextResponse.json(RICOMINCIA, { status: 401, headers: SENZA_MEMORIA });
  }

  resetRateLimit(limiti[0]!.k);
  resetRateLimit(`login:email:${user.email}`);
  await apriSessione(user);
  await audit({ userId: user.id, azione: "TOTP_ATTIVATA", entita: "User", entitaId: user.id, dettagli: { quando: "al primo accesso", metodo: passo.metodo } });
  await audit({ userId: user.id, azione: "LOGIN_CON_CODICE", entita: "User", entitaId: user.id, dettagli: { metodo: passo.metodo, ip } });
  // se a collegare l'app è stato qualcuno che conosce la password di un altro, il titolare dell'account lo viene a sapere
  await notify({
    userId: user.id,
    tipo: "SISTEMA",
    titolo: "Verifica in due passaggi attivata",
    corpo: "Da ora per entrare servono la password e il codice dell'app sul telefono. Se non sei stato tu ad attivarla, avvisa subito un amministratore dello studio.",
    link: "/impostazioni#verifica-due-passaggi",
    email: true,
  }).catch(() => null);

  return NextResponse.json({ ok: true, codici, dopo: destinazioneDopoAccesso(passo.next, user.ruolo) }, { headers: SENZA_MEMORIA });
}
