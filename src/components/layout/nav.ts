import {
  Bell,
  Briefcase,
  CalendarDays,
  ClipboardList,
  ContactRound,
  FolderOpen,
  History,
  House,
  ListChecks,
  Mail,
  Megaphone, MessageSquare,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

/** Contatori mostrati accanto alle voci del menu (vedi /api/nav/contatori). */
export type ChiaveContatore = "attivita" | "email" | "chat" | "notifiche";

export interface NavItem {
  href: string;
  /** nome completo: ricerca, percorso in alto, menu su telefono */
  label: string;
  /** nome corto sotto l'icona nella colonna di navigazione */
  breve: string;
  icon: LucideIcon;
  /** solo per amministratori */
  adminOnly?: boolean;
  contatore?: ChiaveContatore;
  /** false: la voce non sta nella colonna (ci si arriva dalla barra in alto o dal fondo della colonna) */
  colonna?: boolean;
}

/** Tutte le voci, nell'ordine in cui compaiono. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Home", breve: "Home", icon: House },
  { href: "/attivita", label: "Attività", breve: "Attività", icon: ListChecks, contatore: "attivita" },
  { href: "/scadenzario", label: "Scadenzario", breve: "Scadenze", icon: CalendarDays },
  { href: "/clienti", label: "Clienti", breve: "Clienti", icon: Briefcase },
  { href: "/contatti", label: "Contatti", breve: "Contatti", icon: ContactRound },
  { href: "/email", label: "Posta", breve: "Posta", icon: Mail, contatore: "email" },
  { href: "/documenti", label: "Documenti", breve: "Documenti", icon: FolderOpen },
  { href: "/chat", label: "Chat", breve: "Chat", icon: MessageSquare, contatore: "chat" },
  { href: "/team", label: "Team e assenze", breve: "Team", icon: Users },
  { href: "/adempimenti", label: "Adempimenti", breve: "Adempimenti", icon: ClipboardList },
  { href: "/circolari", label: "Circolari", breve: "Circolari", icon: Megaphone },
  { href: "/registro", label: "Registro operazioni", breve: "Registro", icon: History, adminOnly: true },
  { href: "/notifiche", label: "Notifiche", breve: "Notifiche", icon: Bell, contatore: "notifiche", colonna: false },
  { href: "/impostazioni", label: "Impostazioni", breve: "Impostazioni", icon: Settings, colonna: false },
];

/** Voci mostrate nella barra inferiore su mobile (le altre finiscono nel menu "Altro"). */
export const MOBILE_PRIMARY = ["/dashboard", "/clienti", "/attivita", "/chat"];

export type Contatori = Record<ChiaveContatore, number> & { attivitaScadute: number };
export const CONTATORI_VUOTI: Contatori = { attivita: 0, attivitaScadute: 0, email: 0, chat: 0, notifiche: 0 };

/** La voce a cui appartiene un percorso (per evidenziarla e per il percorso in alto). */
export function voceDelPercorso(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((i) => pathname === i.href || pathname.startsWith(i.href + "/"));
}
