import { Link, useLocation } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pageScroller } from "./page-scroller";
import { sectionAnchor } from "./section-anchor";

// A sub-route of the page, or a `PageSection` on it (by the section's id).
export type PageNavItem = { label: string; icon?: LucideIcon } & ({ to: string; section?: never } | { section: string; to?: never });

export interface PageNavProps {
  label: string;
  items: readonly PageNavItem[];
  className?: string;
}

// The page's own nav, inside a config page: a rail on the left once the main panel has the room, else a bar on top that
// scrolls sideways.
export function PageNav({ label, items, className }: PageNavProps) {
  const { pathname } = useLocation();
  const sections = items.flatMap((item) => (item.section === undefined ? [] : [item.section]));
  const [shownSection, setShownSection] = useSectionInView(sections);

  return (
    <nav aria-label={label} className={className}>
      <ul className="flex h-bar items-center gap-rail-gap overflow-x-auto [scrollbar-width:none] @rail-beside/main:h-auto @rail-beside/main:flex-col @rail-beside/main:items-stretch @rail-beside/main:overflow-visible">
        {items.map((item) => {
          const current = item.to !== undefined ? pathname === item.to : item.section === shownSection;
          const classes = cn(
            buttonVariants({ variant: "ghost" }),
            "h-rail-item shrink-0 gap-rail-icon-gap px-rail-x text-nav @rail-beside/main:w-full @rail-beside/main:justify-start",
            current ? "bg-muted text-foreground" : "text-muted-foreground",
          );
          return (
            <li key={item.to ?? item.section}>
              {item.to !== undefined ? (
                <ScrollIntoViewWhen current={current}>
                  <Link to={item.to} aria-current={current ? "page" : undefined} className={classes}>
                    {item.icon && <item.icon />}
                    {item.label}
                  </Link>
                </ScrollIntoViewWhen>
              ) : (
                <ScrollIntoViewWhen current={current}>
                  <a
                    href={`#${sectionAnchor(item.section)}`}
                    aria-current={current ? "location" : undefined}
                    className={classes}
                    // Scrolls without a hash change, which the router would treat as leaving the page.
                    onClick={(event) => {
                      event.preventDefault();
                      document.getElementById(sectionAnchor(item.section))?.scrollIntoView({ behavior: "smooth", block: "start" });
                      setShownSection(item.section);
                    }}
                  >
                    {item.icon && <item.icon />}
                    {item.label}
                  </a>
                </ScrollIntoViewWhen>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// Keeps the current item visible in the sideways-scrolling bar.
function ScrollIntoViewWhen({ current, children }: { current: boolean; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (current) ref.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current]);
  return (
    <span ref={ref} className="contents">
      {children}
    </span>
  );
}

// A section counts as reached once its top is within this of where a jump to it lands it (its scroll margin, set on
// `PageSection`).
const reachedSlack = 16;

// The last section whose top has scrolled past the bars; the last one once the page is at its bottom.
function useSectionInView(ids: readonly string[]) {
  const [shown, setShown] = useState<string | undefined>(ids[0]);
  const key = ids.join(" ");

  useEffect(() => {
    const sectionIds = key === "" ? [] : key.split(" ");
    if (sectionIds.length === 0) return;
    let frame = 0;
    function update() {
      frame = 0;
      const { element: scroller, top: scrollerTop } = pageScroller();
      const atBottom = scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
      if (atBottom) return setShown(sectionIds.at(-1));
      let reached = sectionIds[0];
      for (const id of sectionIds) {
        const section = document.getElementById(sectionAnchor(id));
        if (!section) continue;
        const landsAt = Number.parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
        if (section.getBoundingClientRect().top - scrollerTop <= landsAt + reachedSlack) reached = id;
      }
      setShown(reached);
    }
    function schedule() {
      if (frame === 0) frame = requestAnimationFrame(update);
    }
    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      document.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, [key]);

  return [shown, setShown] as const;
}
