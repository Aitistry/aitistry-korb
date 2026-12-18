import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { PwaSetup } from "@/components/pwa";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Korb – Haushalts-Einkaufswagen",
  description: "Gemeinsame Einkaufsliste in Echtzeit – mit „Bin im Laden“-Status, Kassensperre und Preisvergleich.",
  applicationName: "Korb",
  appleWebApp: { capable: true, title: "Korb", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#059669",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: Die Klasse "dark" setzt das Skript schon vor React
    <html lang="de" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full bg-stone-50 text-stone-900">
        {children}
        <PwaSetup />
      </body>
    </html>
  );
}
