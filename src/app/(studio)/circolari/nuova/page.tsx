import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/guards";
import { MAX_PAGINE_PDF } from "@/lib/leggi-pdf";
import { getMaxUploadBytes } from "@/lib/storage";
import { PageHeader } from "@/components/ui/PageHeader";
import { CaricaCircolare } from "@/modules/circolari/CaricaCircolare";

export const metadata: Metadata = { title: "Nuova circolare" };

export default async function NuovaCircolarePage() {
  await requireStaff();
  return (
    <>
      <PageHeader title="Nuova circolare dal PDF" description="La piattaforma legge il PDF e ne ricava il testo dell'articolo. Tu lo controlli, poi lo pubblichi sul sito con il PDF allegato." backHref="/circolari" backLabel="Circolari" />
      <CaricaCircolare massimo={getMaxUploadBytes()} pagine={MAX_PAGINE_PDF} />
    </>
  );
}
