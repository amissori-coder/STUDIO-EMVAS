"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp } from "lucide-react";
import { cn, formatBytes } from "@/lib/utils";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";

export function CaricaCircolare({ massimo, pagine }: { massimo: number; pagine: number }) {
  const router = useRouter();
  const campo = useRef<HTMLInputElement>(null);
  const [lavoro, setLavoro] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [sopra, setSopra] = useState(false);

  async function carica(file: File | undefined) {
    if (!file || lavoro) return;
    setErrore(null);
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") return setErrore("Questo file non è un PDF.");
    if (file.size > massimo) return setErrore(`Il PDF supera il limite di ${formatBytes(massimo)}.`);
    setLavoro(file.name);
    try {
      const corpo = new FormData();
      corpo.set("file", file);
      const r = await fetch("/api/circolari/bozze", { method: "POST", body: corpo });
      const esito = (await r.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!esito.id) throw new Error(esito.error ?? "Il caricamento non è riuscito. Riprova.");
      router.push(`/circolari/bozze/${esito.id}`); // resta «Leggo…» finché non si apre la bozza
    } catch (e) {
      setErrore(e instanceof TypeError ? "La connessione si è interrotta. Riprova." : (e as Error).message);
      setLavoro(null);
    }
  }

  return (
    <div className="max-w-2xl space-y-3">
      {errore && <Alert kind="error">{errore}</Alert>}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setSopra(true);
        }}
        onDragLeave={() => setSopra(false)}
        onDrop={(e) => {
          e.preventDefault();
          setSopra(false);
          void carica(e.dataTransfer.files[0]);
        }}
        className={cn("flex min-h-52 flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed bg-white px-6 py-10 text-center", sopra ? "border-brand-600" : "border-slate-300")}
      >
        <input ref={campo} type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="PDF della circolare" tabIndex={-1} onChange={(e) => void carica(e.target.files?.[0])} />
        {lavoro ? (
          <p role="status" className="flex items-center gap-2 text-sm text-slate-700">
            <Spinner className="h-4 w-4" /> Leggo «{lavoro}»…
          </p>
        ) : (
          <>
            <Button onClick={() => campo.current?.click()}>
              <FileUp className="h-4 w-4" /> Scegli il PDF
            </Button>
            <p className="text-[13px] text-slate-500">oppure trascinalo qui. Fino a {formatBytes(massimo)} e {pagine} pagine.</p>
          </>
        )}
      </div>
    </div>
  );
}
