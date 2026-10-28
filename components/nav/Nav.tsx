"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LightToggle } from "@/components/light/LightToggle";
import styles from "./Nav.module.css";

const LINKS = [
  { href: "/", label: "pond" },
  { href: "/projects", label: "projects" },
  { href: "/gallery", label: "gallery" },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <nav className={styles.nav} aria-label="Main">
      <ul>
        {LINKS.map(({ href, label }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined}>
                {label}
              </Link>
            </li>
          );
        })}
        <li>
          <LightToggle />
        </li>
      </ul>
    </nav>
  );
}
