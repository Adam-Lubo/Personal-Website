import type { Metadata } from "next";
import { IBM_Plex_Mono } from "next/font/google";
import { AsciiCanvas } from "@/components/canvas/AsciiCanvas";
import { Nav } from "@/components/nav/Nav";
import { Credits } from "@/components/site/Credits";
import { Hint } from "@/components/site/Hint";
import { themeBootScript } from "@/lib/theme";
import "./globals.css";

const mono = IBM_Plex_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "Adam Lubomirski",
  description: "Personal website of Adam Lubomirski.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The boot script sets data-theme on <html> before hydration.
    <html lang="en" className={mono.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript() }} />
      </head>
      <body>
        <a className="skip-link" href="#content">
          Skip to content
        </a>
        <AsciiCanvas />
        <Nav />
        <main id="content">{children}</main>
        <Hint />
        <Credits />
      </body>
    </html>
  );
}
