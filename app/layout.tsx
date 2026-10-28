import type { Metadata } from "next";
import { Cormorant_Garamond, Jost } from "next/font/google";
import { PaintCanvas } from "@/components/canvas/PaintCanvas";
import { LightDriver } from "@/components/light/LightDriver";
import { Nav } from "@/components/nav/Nav";
import { lightBootScript } from "@/lib/light-boot";
import "./globals.css";

const display = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const body = Jost({
  variable: "--font-body",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Adam Lubomirski",
  description: "Personal website of Adam Lubomirski — a pond that follows your local light.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The boot script sets colour tokens on <html> before hydration.
    <html lang="en" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: lightBootScript() }} />
      </head>
      <body>
        <a className="skip-link" href="#content">
          Skip to content
        </a>
        <LightDriver />
        <PaintCanvas />
        <Nav />
        <main id="content">{children}</main>
      </body>
    </html>
  );
}
