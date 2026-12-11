"use client";

import Link from "next/link";
import { type ComponentProps, useEffect, useId, useRef, useState } from "react";
import { Bell, Menu, X } from "lucide-react";
import { FavoritesBadge } from "./favorites-badge";
import { Logo } from "./logo";
import { SocialLinks } from "./social-links";
import { ThemeToggle } from "./theme-toggle";

const NAV_ITEMS = [
  { href: "/jobs", label: "Jobs" },
  { href: "/recruitment", label: "Recruitment" },
  { href: "/salaries", label: "Salaries" },
  { href: "/news", label: "Guides" },
  { href: "/employers", label: "Employers" },
  { href: "/saved", label: "Saved" },
  { href: "/alerts", label: "Create alert" },
] as const;

const NEWS_HREF = "/news";
const ALERT_HREF = "/alerts";

export function HeaderClient({
  showNews,
  showAlerts = false,
  socialLinks,
}: {
  showNews: boolean;
  showAlerts?: boolean;
  socialLinks?: ComponentProps<typeof SocialLinks>["links"];
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Closes and returns focus to the button (Esc, backdrop, button); links only close, because they navigate.
  function closeMenu() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  // Menu open: lock page scroll (no jump: compensate for the scrollbar) and focus the first link.
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const { overflow, paddingRight } = html.style;
    const gap = window.innerWidth - html.clientWidth;
    html.style.overflow = "hidden";
    if (gap > 0) html.style.paddingRight = `${gap}px`;
    panelRef.current?.querySelector<HTMLElement>("a")?.focus();
    return () => {
      html.style.overflow = overflow;
      html.style.paddingRight = paddingRight;
    };
  }, [open]);
  // Without published guides the link would lead to an empty page; the alerts link only shows when alerts are on.
  const navItems = NAV_ITEMS.filter(
    (item) => (showNews || item.href !== NEWS_HREF) && (showAlerts || item.href !== ALERT_HREF),
  );

  // Menu aberto: o resto da página fica «inert» para o Tab não sair do menu para o que está por
  // trás (WCAG 2.4.11). O aviso de cookies (role=dialog) fica de fora: está por cima do menu.
  useEffect(() => {
    if (!open) return;
    const header = panelRef.current?.closest("header");
    if (!header) return;
    const made: Element[] = [];
    for (let node: Element = header; node.parentElement && node !== document.body; node = node.parentElement) {
      for (const sibling of Array.from(node.parentElement.children)) {
        if (sibling === node || sibling.hasAttribute("inert") || sibling.matches("script, [role='dialog']")) continue;
        sibling.setAttribute("inert", "");
        made.push(sibling);
      }
    }
    return () => made.forEach((el) => el.removeAttribute("inert"));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") closeMenu();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    function onResize() {
      if (window.matchMedia("(min-width: 768px)").matches) setOpen(false);
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 shadow-[0_2px_12px_rgb(15_23_42/0.05)] dark:shadow-[0_2px_12px_rgb(0_0_0/0.35)] bg-background/90 backdrop-blur-lg">
      <div className="page-container flex h-16 items-center justify-between">
        <Logo />

        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-8 text-sm font-semibold md:flex"
        >
          {navItems
            .filter((item) => item.href !== ALERT_HREF)
            .map((item) => (
              <Link
                key={item.href}
                // At 768-1023 px six links overlap the logo and the alert button: Saved shows from lg
                // (the favourites badge links to /saved when there are saved jobs), Employers from xl
                // (also in the footer). As on schooljobs.ng.
                className={
                  item.href === "/saved"
                    ? "nav-link hidden lg:inline"
                    : item.href === "/employers"
                      ? "nav-link hidden xl:inline"
                      : "nav-link"
                }
                href={item.href}
                prefetch={false}
              >
                {item.label}
              </Link>
            ))}
        </nav>

        <div className="flex items-center gap-2">
          {showAlerts ? (
            <Link href={ALERT_HREF} prefetch={false} className="header-cta hidden md:inline-flex">
              <Bell size={16} aria-hidden="true" />
              Create alert
            </Link>
          ) : null}
          <FavoritesBadge />
          <ThemeToggle />
          <button
            ref={buttonRef}
            type="button"
            className="icon-button md:hidden"
            aria-label={open ? "Close the menu" : "Open the menu"}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {open ? <div className="mobile-nav-backdrop md:hidden" aria-hidden="true" onClick={closeMenu} /> : null}
      <div
        id={panelId}
        ref={panelRef}
        className={open ? "mobile-nav is-open md:hidden" : "mobile-nav md:hidden"}
        hidden={!open}
      >
        <nav
          aria-label="Mobile navigation"
          className="page-container flex flex-col gap-1 py-3"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="mobile-nav-link"
              onClick={() => setOpen(false)}
            >
              {item.label}
            </Link>
          ))}
          <SocialLinks className="mt-2 border-t border-border px-0.5 pt-4 pb-1" links={socialLinks} />
        </nav>
      </div>
    </header>
  );
}
