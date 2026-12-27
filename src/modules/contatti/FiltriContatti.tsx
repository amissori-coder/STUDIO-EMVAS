"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { parametriDaFiltro, type FiltroContatti } from "@/lib/contatti-regole";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { CampiFiltro } from "./CampiFiltro";
import type { ScelteFiltro } from "./queries";

export function indirizzoElenco(f: FiltroContatti, q: string, pagina = 1) {
  const p = parametriDaFiltro(f);
  if (q) p.set("q", q);
  if (pagina > 1) p.set("pagina", String(pagina));
  const s = p.toString();
  return s ? `/contatti?${s}` : "/contatti";
}

/** Ricerca e condizioni sopra l'elenco: ogni scelta si applica da sola e resta nell'indirizzo della pagina. */
export function FiltriContatti({ filtro, q, scelte }: { filtro: FiltroContatti; q: string; scelte: ScelteFiltro }) {
  const router = useRouter();
  const [, avvia] = useTransition();
  const [attuale, setAttuale] = useState(filtro);
  const vai = (f: FiltroContatti, testo: string) => {
    setAttuale(f);
    avvia(() => router.push(indirizzoElenco(f, testo), { scroll: false }));
  };
  return (
    <div className="mb-3 space-y-2.5 rounded-lg border border-slate-200 bg-white p-2.5">
      <form
        role="search"
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          vai(attuale, String(new FormData(e.currentTarget).get("q") ?? "").trim());
        }}
      >
        <Input name="q" type="search" defaultValue={q} placeholder="Cerca per nome, email, azienda o telefono" aria-label="Cerca fra i contatti" maxLength={200} />
        <Button type="submit" variant="secondary" aria-label="Cerca">
          <Search className="h-4 w-4" />
        </Button>
      </form>
      <CampiFiltro filtro={attuale} onChange={(f) => vai(f, q)} scelte={scelte} />
    </div>
  );
}
