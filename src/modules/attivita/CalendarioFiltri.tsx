"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Select } from "@/components/ui/Input";
import { cn } from "@/lib/utils";

/** I due menu dello Scadenzario (di chi, di quale cliente): cambiano solo il proprio parametro e lasciano gli altri. */
export function CalendarioFiltri({
  parametri,
  utenti,
  clienti,
  userId,
}: {
  /** i parametri della pagina così come sono (vista, giorno, mese, filtri…) */
  parametri: Record<string, string>;
  utenti: { id: string; nome: string }[];
  clienti: { id: string; denominazione: string }[];
  userId: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function applica(chiave: "assegnatario" | "cliente", valore: string) {
    const p = new URLSearchParams(parametri);
    if (valore) p.set(chiave, valore);
    else p.delete(chiave);
    startTransition(() => router.push(`/scadenzario?${p.toString()}`));
  }

  return (
    <div className={cn("grid grid-cols-2 gap-2", pending && "opacity-70")}>
      <Select value={parametri.assegnatario ?? ""} onChange={(e) => applica("assegnatario", e.target.value)} aria-label="Assegnatario">
        <option value="">Tutti gli assegnatari</option>
        <option value={userId}>Le mie attività</option>
        {utenti
          .filter((u) => u.id !== userId)
          .map((u) => (
            <option key={u.id} value={u.id}>
              {u.nome}
            </option>
          ))}
      </Select>
      <Select value={parametri.cliente ?? ""} onChange={(e) => applica("cliente", e.target.value)} aria-label="Cliente">
        <option value="">Tutti i clienti</option>
        {clienti.map((c) => (
          <option key={c.id} value={c.id}>
            {c.denominazione}
          </option>
        ))}
      </Select>
    </div>
  );
}
