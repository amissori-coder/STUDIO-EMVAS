import {
  Bell,
  Briefcase,
  CalendarDays,
  ClipboardList,
  History,
  LayoutDashboard,
  ListChecks,
  Mail,
  MessageSquare,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

/** Contatori mostrati accanto alle voci del menu (vedi /api/nav/contatori). */
export type ChiaveContatore = "attivita" | "email" | "chat" | "notifiche";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** solo per amministratori */
  adminOnly?: boolean;
  contatore?: ChiaveContatore;
}

export interface NavGroup {
  titolo: string;
  voci: NavItem[];
}

/** Il menu a sezioni della barra laterale. */
export const NAV_GROUPS: NavGroup[] = [
  {
    titolo: "Lavoro",
    voci: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/attivita", label: "Attività", icon: ListChecks, contatore: "attivita" },
      { href: "/scadenzario", label: "Scadenzario", icon: CalendarDays },
    ],
  },
  {
    titolo: "Clienti",
    voci: [
      { href: "/clienti", label: "Clienti", icon: Briefcase },
      { href: "/email", label: "Email", icon: Mail, contatore: "email" },
      { href: "/chat", label: "Chat", icon: MessageSquare, contatore: "chat" },
    ],
  },
  {
    titolo: "Studio",
    voci: [
      { href: "/team", label: "Team e assenze", icon: Users },
      { href: "/adempimenti", label: "Adempimenti", icon: ClipboardList },
      { href: "/registro", label: "Registro operazioni", icon: History, adminOnly: true },
    ],
  },
  {
    titolo: "Account",
    voci: [
      { href: "/notifiche", label: "Notifiche", icon: Bell, contatore: "notifiche" },
      { href: "/impostazioni", label: "Impostazioni", icon: Settings },
    ],
  },
];

/** Tutte le voci in ordine (barra su telefono, ricerca). */
export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.voci);

/** Voci mostrate nella barra inferiore su mobile (le altre finiscono nel menu "Altro"). */
export const MOBILE_PRIMARY = ["/dashboard", "/clienti", "/attivita", "/chat"];

export type Contatori = Record<ChiaveContatore, number> & { attivitaScadute: number };
export const CONTATORI_VUOTI: Contatori = { attivita: 0, attivitaScadute: 0, email: 0, chat: 0, notifiche: 0 };
