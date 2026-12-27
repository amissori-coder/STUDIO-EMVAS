import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Send } from "lucide-react";
import { isAdmin, requireStaff } from "@/lib/auth/guards";
import { STATI_COMUNICAZIONE, type StatoComunicazione } from "@/lib/contatti-regole";
import { formatDateTime } from "@/lib/utils";
import { Badge, type BadgeColor } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { elencoComunicazioni } from "@/modules/contatti/queries";
import { Schede } from "@/modules/contatti/Schede";

export const metadata: Metadata = { title: "Comunicazioni" };

const COLORI: Record<StatoComunicazione, BadgeColor> = { BOZZA: "slate", PROGRAMMATA: "blue", IN_INVIO: "blue", INVIATA: "green", ANNULLATA: "orange" };

export default async function ComunicazioniPage() {
  const admin = isAdmin(await requireStaff());
  const elenco = await elencoComunicazioni();
  const nuova = (
    <Button href="/contatti/comunicazioni/nuova">
      <Plus className="h-4 w-4" /> Nuova email
    </Button>
  );
  return (
    <>
      <PageHeader title="Comunicazioni" description="Le email mandate a gruppi di contatti, quelle programmate e le bozze." actions={elenco.length > 0 ? nuova : undefined} />
      <Schede attiva="comunicazioni" admin={admin} />
      {elenco.length === 0 ? (
        <EmptyState icon={<Send />} title="Nessuna comunicazione" description="Scrivi un'email a un gruppo di contatti: parte subito o nel giorno che scegli." action={nuova} />
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {elenco.map((c) => (
              <li key={c.id} className="px-4 py-2.5">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <Badge color={COLORI[c.stato]}>{STATI_COMUNICAZIONE[c.stato]}</Badge>
                  <span className="tabular">{c.stato === "PROGRAMMATA" ? (c.quando ? `parte ${formatDateTime(c.quando)}` : "parte fra poco") : formatDateTime(c.inviataIl ?? c.updatedAt)}</span>
                  {c.stato === "INVIATA" && c.aggiungiDopo && <Badge color="teal">aperta a chi si aggiunge</Badge>}
                </p>
                <Link href={`/contatti/comunicazioni/${c.id}`} className="block py-0.5 text-[13.5px] font-medium text-slate-900 hover:underline">
                  {c.oggetto}
                </Link>
                <p className="text-xs text-slate-500">
                  {c.aChi}
                  {c.esito && <span className={c.errori ? "text-red-700" : undefined}> · {c.esito}</span>}
                </p>
                {c.problema && <p className="mt-0.5 text-xs text-red-700">{c.problema}</p>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
