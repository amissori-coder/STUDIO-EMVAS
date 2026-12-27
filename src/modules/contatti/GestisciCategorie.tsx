"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { conta } from "@/lib/utils";
import { Alert } from "@/components/ui/Alert";
import { avvisa } from "@/components/ui/avvisi";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { eliminaCategoriaAction, nuovaCategoriaAction, rinominaCategoriaAction, type EsitoAzione } from "./actions";

export function NuovaCategoria() {
  const [stato, invia] = useActionState<EsitoAzione, FormData>(nuovaCategoriaAction, {});
  return (
    <form action={invia} className="mb-3 space-y-2">
      <div className="flex max-w-md gap-2">
        <Input name="nome" aria-label="Nome della nuova categoria" placeholder="Nome della nuova categoria" maxLength={60} required />
        <SubmitButton pendingText="Creo…">Crea</SubmitButton>
      </div>
      {stato.error && <Alert kind="error">{stato.error}</Alert>}
    </form>
  );
}

export function RigaCategoria({ id, nome, persone, inUso, admin }: { id: string; nome: string; persone: number; inUso: boolean; admin: boolean }) {
  const [modifica, setModifica] = useState(false);
  const [pending, avvia] = useTransition();
  const esegui = (lavoro: () => Promise<EsitoAzione>) =>
    avvia(async () => {
      const r = await lavoro();
      avvisa(r.error ?? r.message ?? "");
      if (r.ok) setModifica(false);
    });
  if (modifica) {
    return (
      <li className="px-4 py-2">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const nuovo = String(new FormData(e.currentTarget).get("nome") ?? "");
            esegui(() => rinominaCategoriaAction(id, nuovo));
          }}
        >
          <Input name="nome" defaultValue={nome} aria-label="Nome" maxLength={60} required autoFocus className="w-64" />
          <Button type="submit" variant="outline" size="sm" disabled={pending}>
            Salva
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setModifica(false)}>
            Annulla
          </Button>
        </form>
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-1.5">
      <Link href={`/contatti?categoria=${id}`} className="flex min-h-10 items-center gap-2 text-[13.5px] font-medium text-slate-900 hover:underline">
        {nome}
        <span className="font-normal text-slate-500">{persone === 0 ? "nessuno" : conta(persone, "persona", "persone")}</span>
      </Link>
      <span className="flex gap-1">
        <Button variant="ghost" size="sm" onClick={() => setModifica(true)}>
          Rinomina
        </Button>
        {admin && (
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => {
              const uso = inUso ? " C'è un'email programmata o ancora aperta per questa categoria: senza la categoria non arriverà a nessuno per suo tramite." : "";
              if (window.confirm(`Eliminare la categoria «${nome}»? Le persone restano in rubrica.${uso}`)) esegui(() => eliminaCategoriaAction(id));
            }}
          >
            Elimina
          </Button>
        )}
      </span>
    </li>
  );
}
