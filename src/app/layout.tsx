import type { Metadata, Viewport } from "next";
// Il carattere è nel pacchetto dell'applicazione: la compilazione non scarica nulla da Internet
import "@fontsource-variable/hanken-grotesk";
import "./globals.css";
import { PwaRegister } from "@/components/pwa/PwaRegister";

export const metadata: Metadata = {
  title: { default: "Studio EMVAS", template: "%s · Studio EMVAS" },
  description: "Area riservata dello Studio EMVAS: clienti, adempimenti, email, chat e documenti.",
  applicationName: "Studio EMVAS",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Studio EMVAS" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
