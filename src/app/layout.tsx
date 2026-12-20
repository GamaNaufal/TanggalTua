import type { Metadata } from "next";
import {
  Instrument_Serif,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { AuthProvider } from "@/components/auth/AuthContext";
import { PersistentAppChrome } from "@/components/shell/AppShell";
import { PageSplash } from "@/components/ui/PageSplash";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "TanggalTua | Cari Makan Murah & Sepi di Undip Tembalang",
  description:
    "Direktori tempat makan hemat, skor Worth It (harga dan porsi), peta harga kawasan, dan laporan kepadatan di sekitar kampus Undip Tembalang.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-surface-muted text-ink font-sans">
        <PageSplash />
        <AuthProvider>
          <PersistentAppChrome>{children}</PersistentAppChrome>
        </AuthProvider>
      </body>
    </html>
  );
}
