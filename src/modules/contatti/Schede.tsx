import { Tabs } from "@/components/ui/Tabs";

const VOCI = [
  { key: "rubrica", href: "/contatti", label: "Rubrica" },
  { key: "comunicazioni", href: "/contatti/comunicazioni", label: "Comunicazioni" },
  { key: "categorie", href: "/contatti/categorie", label: "Categorie" },
  { key: "collegamenti", href: "/contatti/collegamenti", label: "Collegamenti" },
] as const;

/** Le sezioni di Contatti, uguali in cima a ogni pagina. I collegamenti li vedono solo gli amministratori. */
export function Schede({ attiva, admin }: { attiva: (typeof VOCI)[number]["key"]; admin: boolean }) {
  return <Tabs className="mb-4" attiva={attiva} items={VOCI.filter((v) => admin || v.key !== "collegamenti").map((v) => ({ ...v }))} />;
}
