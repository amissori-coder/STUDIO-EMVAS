"use server";
import { audit } from "@/lib/audit";
import { disiscrivi, iscrivi } from "@/lib/contatti";
import { emailDaCodice, iscrizioneDaCodice } from "@/lib/segreti";

// Azioni pubbliche: chi le chiama dimostra di avere ricevuto l'email con il codice firmato che c'era dentro.

export async function disiscriviAction(codice: string): Promise<{ ok: boolean }> {
  const email = typeof codice === "string" ? emailDaCodice(codice) : null;
  if (!email) return { ok: false };
  try {
    await disiscrivi(email);
    await audit({ userId: null, azione: "DISISCRIZIONE", entita: "Contatto", dettagli: { email } });
    return { ok: true };
  } catch (e) {
    console.error("[disiscrizione]", e);
    return { ok: false };
  }
}

export async function confermaIscrizioneAction(codice: string): Promise<{ ok: boolean }> {
  const i = typeof codice === "string" ? iscrizioneDaCodice(codice) : null;
  if (!i) return { ok: false };
  try {
    if (await iscrivi(i.email, i.nome)) await audit({ userId: null, azione: "ISCRIZIONE", entita: "Contatto", dettagli: { email: i.email } });
    return { ok: true };
  } catch (e) {
    console.error("[iscrizione]", e);
    return { ok: false };
  }
}
