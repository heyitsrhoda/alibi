import type { Metadata, Viewport } from "next";
import { Inter, Special_Elite } from "next/font/google";
import { getSiteUrl } from "@/lib/site-url";
import "./globals.css";

const body = Inter({ variable: "--font-body", subsets: ["latin"] });
const typewriter = Special_Elite({
  variable: "--font-typewriter",
  weight: "400",
  subsets: ["latin"],
});

const title = "Alibi: the murder mystery that makes networking easy";
const description =
  "A live AI murder mystery for networking events, office parties and game night. Everyone's a suspect. No prep, no kits, ready in 30 seconds.";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: { default: title, template: "%s · Alibi" },
  description,
  openGraph: {
    title,
    description,
    siteName: "Alibi",
    type: "website",
    url: "/",
  },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = {
  themeColor: "#0B0B0B",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${typewriter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-ink text-paper">{children}</body>
    </html>
  );
}
