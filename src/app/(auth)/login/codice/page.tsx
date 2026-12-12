import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/guards";
import { leggiSecondoPasso } from "@/lib/auth/secondo-passo";
import { AuthShell } from "@/components/layout/AuthShell";
import { CodiceForm } from "./CodiceForm";

export const metadata: Metadata = { title: "Codice di verifica" };

export default async function CodicePage() {
  const utente = await getCurrentUser();
  if (utente) redirect(utente.ruolo === "CLIENTE" ? "/portale" : "/dashboard");
  const passo = await leggiSecondoPasso();
  if (!passo) redirect("/login?errore=codice-scaduto");
  const user = await prisma.user.findUnique({ where: { id: passo.sub }, select: { nome: true, attivo: true } });
  if (!user?.attivo) redirect("/login?errore=codice-scaduto");

  return (
    <AuthShell titolo="Codice di verifica" sottotitolo="Ultimo passaggio prima di entrare">
      <CodiceForm nome={user.nome.split(" ")[0] ?? user.nome} />
    </AuthShell>
  );
}
