import { copy } from "@nextrole/shared";
import { Link, useLocation } from "@tanstack/react-router";
import { EllipsisIcon, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Separator } from "@/components/ui/separator";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { watchKeyboard } from "./keyboard";
import { currentItem, type Nav, type NavItem, navItems, navLink, phoneNav } from "./nav";

const tabClasses =
  "group flex h-tab-bar min-w-0 flex-1 flex-col items-center justify-center gap-tab-gap rounded-tab text-tab text-muted-foreground outline-none aria-[current=page]:text-foreground aria-[expanded=true]:text-foreground [&_svg]:size-tab-icon";

export function PhoneNav({ nav }: { nav: Nav }) {
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const { tabs, more } = phoneNav(nav);
  const current = currentItem(navItems(nav), pathname);
  const currentInSheet = current && more.flat().includes(current) ? current : undefined;
  const close = () => setMoreOpen(false);
  useEffect(() => watchKeyboard(window, document.documentElement), []);

  return (
    <>
      <nav
        aria-label={copy.app.nav.main}
        data-slot="tab-bar"
        data-tab-bar=""
        className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-sidebar pr-tab-bar-right pl-tab-bar-left pt-tab-bar-y pb-tab-bar-bottom"
      >
        {tabs.map((item) => (
          <Link key={item.path} {...navLink(item, pathname)} aria-current={item === current ? "page" : undefined} className={tabClasses}>
            <TabLabel icon={item.icon} label={item.label} />
          </Link>
        ))}
        <button type="button" aria-haspopup="dialog" aria-expanded={moreOpen} aria-current={currentInSheet ? "page" : undefined} className={tabClasses} onClick={() => setMoreOpen(true)}>
          <TabLabel icon={EllipsisIcon} label={copy.app.nav.more} />
        </button>
      </nav>
      <ResponsiveDialog open={moreOpen} onOpenChange={setMoreOpen} title={copy.app.nav.moreTitle}>
        <div className="flex min-h-0 flex-col gap-more-y overflow-y-auto overscroll-contain px-more-x py-more-y">
          {more.map((items, index) => (
            <MoreSection key={items[0]?.path} items={items} divided={index > 0} pathname={pathname} current={currentInSheet} onClick={close} />
          ))}
        </div>
      </ResponsiveDialog>
    </>
  );
}

function TabLabel({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <>
      <span className="rounded-full px-tab-pill-x py-tab-pill-y transition-colors group-aria-[current=page]:bg-sidebar-accent group-aria-[expanded=true]:bg-sidebar-accent">
        <Icon aria-hidden />
      </span>
      <span className="max-w-full truncate">{label}</span>
    </>
  );
}

function MoreSection({ items, divided, pathname, current, onClick }: { items: NavItem[]; divided: boolean; pathname: string; current: NavItem | undefined; onClick: () => void }) {
  return (
    <div className="flex flex-col gap-more-gap">
      {divided && <Separator />}
      <ul className="grid grid-cols-3 gap-more-gap">
        {items.map((item) => (
          <li key={item.path}>
            <MoreLink item={item} pathname={pathname} current={item === current} onClick={onClick} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function MoreLink({ item, pathname, current, onClick }: { item: NavItem; pathname: string; current: boolean; onClick: () => void }) {
  return (
    <Link
      {...navLink(item, pathname)}
      aria-current={current ? "page" : undefined}
      onClick={onClick}
      className="flex flex-col items-center gap-more-gap rounded-more-item border bg-background px-more-item-x py-more-item-y text-more-item outline-none aria-[current=page]:border-rule-strong aria-[current=page]:bg-muted [&_svg]:size-tab-icon"
    >
      <item.icon aria-hidden />
      <span className="max-w-full truncate">{item.label}</span>
    </Link>
  );
}
