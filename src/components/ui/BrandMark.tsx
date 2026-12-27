import Image from "next/image";
import { cn } from "@/lib/utils";
import logo from "./logo-emvas.png";

/**
 * Il logo dello studio, lo stesso del sito www.emvas.it: riquadro blu e grigio con le lettere vuote, da usare
 * solo su fondo bianco. La versione quadrata (la «E» su fondo blu) serve per le icone: public/icons/icona.svg.
 */
export function Logo({ className }: { className?: string }) {
  return <Image src={logo} alt="EMVAS" unoptimized priority className={cn("h-7 w-auto shrink-0 select-none", className)} />;
}

/** Il logo con accanto una riga descrittiva, separata da un filetto. */
export function BrandLockup({ sub, className }: { sub?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <Logo />
      {sub && <span className="whitespace-nowrap border-l border-slate-200 py-1 pl-3 text-[12.5px] leading-none text-slate-500">{sub}</span>}
    </span>
  );
}
