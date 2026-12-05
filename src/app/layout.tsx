import type { Metadata, Viewport } from "next";
import { Inter, Inter_Tight, JetBrains_Mono, Playfair_Display, Poppins, Montserrat, Plus_Jakarta_Sans, Lora, DM_Sans, Nunito, Oswald, Space_Grotesk } from "next/font/google";
import { brandConfig } from "@/config/brand";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const interTight = Inter_Tight({ variable: "--font-display", subsets: ["latin"], weight: ["500", "600", "700", "800"], display: "swap", preload: false });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], display: "swap", preload: false });
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["300", "400", "500", "600", "700", "800"], display: "swap", preload: false });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], display: "swap", preload: false });
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], display: "swap", preload: false });
const lora = Lora({ variable: "--font-lora", subsets: ["latin"], display: "swap", preload: false });
const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], display: "swap", preload: false });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"], display: "swap", preload: false });
const oswald = Oswald({ variable: "--font-oswald", subsets: ["latin"], display: "swap", preload: false });
const spaceGrotesk = Space_Grotesk({ variable: "--font-space-grotesk", subsets: ["latin"], display: "swap", preload: false });

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: {
    default: `${brandConfig.name} — Plateforme COD pour vendeurs africains`,
    template: `%s · ${brandConfig.name}`,
  },
  description: brandConfig.description,
  icons: {
    icon: brandConfig.paths.favicon,
    shortcut: brandConfig.paths.favicon,
    apple: "/icons/apple-touch-icon.png",
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: brandConfig.colors.navy900,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${inter.variable} ${interTight.variable} ${jetbrainsMono.variable} ${playfair.variable} ${poppins.variable} ${montserrat.variable} ${jakarta.variable} ${lora.variable} ${dmSans.variable} ${nunito.variable} ${oswald.variable} ${spaceGrotesk.variable} font-sans h-full`} suppressHydrationWarning>
      <body className="min-h-full font-sans antialiased bg-[#F8F7F2] text-[#0B0B0F]" suppressHydrationWarning>{children}</body>
    </html>
  );
}
