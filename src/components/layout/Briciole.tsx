"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { voceDelPercorso } from "@/components/layout/nav";

/** Parole fisse che possono seguire la sezione nel percorso. */
const PASSI: Record<string, string> = { nuovo: "Nuovo", nuova: "Nuova", modifica: "Modifica", assenze: "Assenze", cliente: "Per cliente", avanzamento: "Tabella dei clienti", comunicazioni: "Comunicazioni", categorie: "Categorie", collegamenti: "Collegamenti" };

/**
 * Il percorso in alto a sinistra: «STUDIO EMVAS / Clienti / Scheda». Dice dove ci si trova e riporta
 * alla sezione con un clic; il nome del cliente o dell'attività resta nel titolo della pagina.
 */
export function Briciole() {
  const pathname = usePathname();
  const voce = voceDelPercorso(pathname);
  if (!voce) return null;
  const resto = pathname.slice(voce.href.length).split("/").filter(Boolean);
  const passi = resto.map((p) => PASSI[p] ?? "Scheda").filter((p, i, a) => a.indexOf(p) === i);
  const inSezione = passi.length === 0;
  return (
    <nav aria-label="Percorso" className="etichetta flex min-w-0 items-center gap-1.5 whitespace-nowrap">
      <span className="text-slate-500">Studio EMVAS</span>
      <span className="text-slate-300" aria-hidden="true">
        /
      </span>
      {inSezione ? (
        <span className="truncate text-slate-900" aria-current="page">
          {voce.label}
        </span>
      ) : (
        <Link href={voce.href} className="truncate text-slate-500 hover:text-slate-900">
          {voce.label}
        </Link>
      )}
      {passi.map((p, i) => (
        <span key={p} className="flex min-w-0 items-center gap-1.5">
          <span className="text-slate-300" aria-hidden="true">
            /
          </span>
          <span className={i === passi.length - 1 ? "truncate text-slate-900" : "truncate text-slate-500"} aria-current={i === passi.length - 1 ? "page" : undefined}>
            {p}
          </span>
        </span>
      ))}
    </nav>
  );
}
