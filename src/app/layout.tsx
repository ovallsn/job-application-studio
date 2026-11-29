import type { Metadata } from "next";
import { Fira_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const firaSans = Fira_Sans({
  variable: "--font-fira-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "RoleKit · Espacio privado de candidaturas",
  description: "Prepara CV adaptados con requisitos y evidencias revisables.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={firaSans.variable}>
      <body>{children}</body>
    </html>
  );
}
