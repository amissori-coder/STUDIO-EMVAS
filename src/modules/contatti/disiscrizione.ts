"use server";
import { audit } from "@/lib/audit";
import { disiscrivi } from "@/lib/contatti";
import { emailDaCodice } from "@/lib/segreti";

/** Azione pubblica: chi la chiama dimostra di avere ricevuto l'email con il codice firmato che c'era dentro. */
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
