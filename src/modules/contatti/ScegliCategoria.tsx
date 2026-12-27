"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";

const NUOVA = "+nuova";

/** Un menu che agisce appena si sceglie; «Nuova categoria…» fa comparire il campo per scriverne il nome. */
export function ScegliCategoria({
  etichetta,
  categorie,
  conNuova,
  disabled,
  onScegli,
}: {
  etichetta: string;
  categorie: { id: string; nome: string }[];
  conNuova?: boolean;
  disabled?: boolean;
  onScegli: (c: { id: string } | { nome: string }) => void;
}) {
  const [nuova, setNuova] = useState(false);
  if (nuova) {
    return (
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const nome = String(new FormData(e.currentTarget).get("categoria") ?? "").trim();
          if (nome) onScegli({ nome });
          setNuova(false);
        }}
      >
        <Input name="categoria" aria-label="Nome della nuova categoria" placeholder="Nome della categoria" maxLength={60} autoFocus required className="w-48" />
        <Button type="submit" variant="outline" size="sm" disabled={disabled}>
          Aggiungi
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setNuova(false)}>
          Annulla
        </Button>
      </form>
    );
  }
  return (
    <Select
      aria-label={etichetta}
      className="w-auto max-w-64"
      value=""
      disabled={disabled}
      onChange={(e) => {
        if (e.target.value === NUOVA) setNuova(true);
        else if (e.target.value) onScegli({ id: e.target.value });
      }}
    >
      <option value="">{etichetta}</option>
      {categorie.map((c) => (
        <option key={c.id} value={c.id}>
          {c.nome}
        </option>
      ))}
      {conNuova && <option value={NUOVA}>Nuova categoria…</option>}
    </Select>
  );
}
