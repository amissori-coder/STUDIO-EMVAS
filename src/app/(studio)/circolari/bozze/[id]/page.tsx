import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAdmin, requireStaff } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { sitoCollegato } from "@/lib/sito";
import { formatDateTime } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { EditorCircolare } from "@/modules/circolari/EditorCircolare";

export const metadata: Metadata = { title: "Circolare dal PDF" };

export default async function BozzaCircolarePage(props: PageProps<"/circolari/bozze/[id]">) {
  const user = await requireStaff();
  const { id } = await props.params;
  const b = await prisma.bozzaCircolare.findUnique({ where: { id }, include: { creataDa: { select: { nome: true } } } });
  if (!b) notFound();
  const stato = b.pubblicataIl ? `Pubblicata ${formatDateTime(b.pubblicataIl)}` : b.wpId ? "In bozza sul sito" : `Preparata da «${b.pdfNome}»`;
  return (
    <>
      <PageHeader title={b.pubblicataIl ? "Circolare pubblicata" : "Controlla e pubblica"} description={stato} backHref="/circolari" backLabel="Circolari" />
      <EditorCircolare
        bozza={{ id: b.id, titolo: b.titolo, numero: b.numero, introduzione: b.introduzione, html: b.html, link: b.link, sulSito: b.wpId !== null, pubblicata: b.pubblicataIl !== null, mancanti: b.mancanti ? (JSON.parse(b.mancanti) as string[]) : [] }}
        admin={isAdmin(user)}
        collegato={(await sitoCollegato()) !== null}
        puoEliminare={isAdmin(user) || b.creataDaId === user.id}
      />
    </>
  );
}
