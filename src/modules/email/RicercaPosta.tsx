"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input, Select } from "@/components/ui/Input";
import { cn, parseDateInput } from "@/lib/utils";
import { nuovaRicerca, scriviRicerca } from "./ricerca";

/** I campi della finestra «Opzioni di ricerca», ricavati dal testo cercato (li prepara la pagina). */
export interface CampiRicerca {
  parole: string;
  da: string;
  a: string;
  oggetto: string;
  conAllegati: boolean;
  /** yyyy-MM-dd */
  dal: string;
  /** yyyy-MM-dd, ultimo giorno compreso */
  al: string;
}

/**
 * Il campo di ricerca della Posta. Si scrive come in Gmail (`from:rossi has:attachment`) oppure si
 * compilano le «Opzioni», che riscrivono il testo con gli stessi operatori.
 */
export function RicercaPosta({
  vista,
  q,
  cliente,
  casella,
  clienti,
  caselle,
  campi,
  resto,
}: {
  vista: string;
  q: string;
  cliente?: string;
  casella?: string;
  clienti: { id: string; denominazione: string }[];
  caselle: { id: string; googleEmail: string }[];
  campi: CampiRicerca;
  /** la parte della ricerca che la finestra non modifica (es. `is:unread`, `cliente:`): si conserva */
  resto: string;
}) {
  const router = useRouter();
  const [testo, setTesto] = useState(q);
  const [opzioni, setOpzioni] = useState(false);

  function vai(nuovo: { q: string; cliente?: string; casella?: string }) {
    const p = new URLSearchParams({ vista });
    if (nuovo.q.trim()) p.set("q", nuovo.q.trim());
    if (nuovo.cliente) p.set("cliente", nuovo.cliente);
    if (nuovo.casella) p.set("casella", nuovo.casella);
    router.push(`/email?${p.toString()}`);
  }

  function daOpzioni(fd: FormData) {
    const v = (k: string) => String(fd.get(k) ?? "").trim();
    const r = nuovaRicerca();
    if (v("da")) r.da.push(v("da"));
    if (v("a")) r.a.push(v("a"));
    if (v("oggetto")) r.oggetto.push(v("oggetto"));
    if (fd.get("conAllegati")) r.conAllegati = true;
    const dal = parseDateInput(v("dal"));
    const al = parseDateInput(v("al"));
    if (dal) r.dal = dal;
    // «al» è compreso, `before:` di Gmail no: si passa al giorno dopo
    if (al) r.al = new Date(al.getFullYear(), al.getMonth(), al.getDate() + 1);
    const nuovo = [scriviRicerca(r), resto, v("parole")].filter(Boolean).join(" ");
    setTesto(nuovo);
    setOpzioni(false);
    vai({ q: nuovo, cliente: v("cliente") || undefined, casella: v("casella") || undefined });
  }

  const filtriAttivi = !!(q || cliente || casella);

  return (
    <div className="relative">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setOpzioni(false);
          vai({ q: testo, cliente, casella });
        }}
        className="flex h-10 items-center gap-1 rounded-full border border-slate-300 bg-white pl-3.5 pr-1 focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10"
      >
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          data-cerca
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          placeholder="Cerca nella posta"
          aria-label="Cerca nella posta"
          autoComplete="off"
          spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent px-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        {filtriAttivi && (
          <button
            type="button"
            onClick={() => {
              setTesto("");
              setOpzioni(false);
              vai({ q: "" });
            }}
            title="Azzera la ricerca"
            aria-label="Azzera la ricerca"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpzioni((v) => !v)}
          aria-expanded={opzioni}
          title="Opzioni di ricerca"
          aria-label="Opzioni di ricerca"
          className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-slate-100 hover:text-slate-900", opzioni || cliente || casella ? "bg-slate-100 text-slate-900" : "text-slate-500")}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      </form>

      {opzioni && (
        <form
          // i campi partono dalla ricerca in corso: cambiando ricerca la finestra si rifà da capo
          key={`${q}|${cliente ?? ""}|${casella ?? ""}`}
          onSubmit={(e) => {
            e.preventDefault();
            daOpzioni(new FormData(e.currentTarget));
          }}
          className="absolute inset-x-0 top-full z-20 mt-1.5 rounded-xl border border-slate-200 bg-white p-4 shadow-md"
          aria-label="Opzioni di ricerca"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Da" htmlFor="rp-da">
              <Input id="rp-da" name="da" defaultValue={campi.da} placeholder="Nome o indirizzo del mittente" />
            </Field>
            <Field label="A" htmlFor="rp-a">
              <Input id="rp-a" name="a" defaultValue={campi.a} placeholder="Nome o indirizzo del destinatario" />
            </Field>
            <Field label="Oggetto" htmlFor="rp-oggetto">
              <Input id="rp-oggetto" name="oggetto" defaultValue={campi.oggetto} />
            </Field>
            <Field label="Contiene le parole" htmlFor="rp-parole">
              <Input id="rp-parole" name="parole" defaultValue={campi.parole} />
            </Field>
            <Field label="Cliente" htmlFor="rp-cliente">
              <Select id="rp-cliente" name="cliente" defaultValue={cliente ?? ""}>
                <option value="">Tutti i clienti</option>
                {clienti.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.denominazione}
                  </option>
                ))}
              </Select>
            </Field>
            {caselle.length > 1 && (
              <Field label="Casella" htmlFor="rp-casella">
                <Select id="rp-casella" name="casella" defaultValue={casella ?? ""}>
                  <option value="">Tutte le caselle</option>
                  {caselle.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.googleEmail}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Dal" htmlFor="rp-dal">
              <Input id="rp-dal" name="dal" type="date" defaultValue={campi.dal} />
            </Field>
            <Field label="Al" htmlFor="rp-al">
              <Input id="rp-al" name="al" type="date" defaultValue={campi.al} />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <Checkbox name="conAllegati" defaultChecked={campi.conAllegati} label="Con allegati" />
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setOpzioni(false)}>
                Chiudi
              </Button>
              <Button type="submit" variant="secondary">
                <Search className="h-4 w-4" /> Cerca
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
