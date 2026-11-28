import { copy } from "@nextrole/shared";
import { Link, useLocation } from "@tanstack/react-router";
import { EllipsisIcon, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { useBackCloses } from "../components/history-layers";
import { useReturnFocus } from "../components/return-focus";
import { profileNavItem } from "../profile/nav";
import { isCurrent, type Nav, type NavItem, navLink, phoneNav } from "./nav";

const tabClasses =
  "group flex h-tab-bar min-w-0 flex-1 flex-col items-center justify-center gap-tab-gap rounded-tab text-tab text-muted-foreground outline-none aria-[current=page]:text-foreground aria-[expanded=true]:text-foreground [&_svg]:size-tab-icon";

export function PhoneNav({ nav }: { nav: Nav }) {
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const { tabs, more } = phoneNav(nav);
  const sheetItems = [...more, profileNavItem];
  const currentInSheet = sheetItems.filter((item) => isCurrent(item, pathname)).toSorted((a, b) => b.path.length - a.path.length)[0];
  const close = () => setMoreOpen(false);
  const focus = useReturnFocus(moreOpen);
  useBackCloses(moreOpen ? 1 : 0, close);

  return (
    <>
      <nav aria-label={copy.app.nav.main} data-slot="tab-bar" data-tab-bar="" className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-sidebar pr-tab-bar-right pl-tab-bar-left pt-tab-bar-y pb-tab-bar-bottom">
        {tabs.map((item) => (
          <Link key={item.path} {...navLink(item, pathname)} aria-current={isCurrent(item, pathname) ? "page" : undefined} className={tabClasses}>
            <TabLabel icon={item.icon} label={item.label} />
          </Link>
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          aria-current={more.some((item) => isCurrent(item, pathname)) ? "page" : undefined}
          className={tabClasses}
          onClick={() => setMoreOpen(true)}
        >
          <TabLabel icon={EllipsisIcon} label={copy.app.nav.more} />
        </button>
      </nav>
      <Drawer open={moreOpen} onOpenChange={setMoreOpen}>
        <DrawerContent className="px-more-x pt-more-y pb-more-bottom data-[vaul-drawer-direction=bottom]:rounded-t-sheet data-[vaul-drawer-direction=bottom]:border-t-0" onCloseAutoFocus={focus.onCloseAutoFocus}>
          <DrawerTitle className="sr-only">{copy.app.nav.moreTitle}</DrawerTitle>
          <ul className="mt-more-y grid min-h-0 grid-cols-3 gap-more-gap overflow-y-auto">
            {sheetItems.map((item) => (
              <li key={item.path}>
                <MoreLink item={item} pathname={pathname} current={item === currentInSheet} onClick={close} />
              </li>
            ))}
          </ul>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function TabLabel({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <>
      <span className="rounded-full px-tab-pill-x py-tab-pill-y group-aria-[current=page]:bg-sidebar-accent group-aria-[expanded=true]:bg-sidebar-accent">
        <Icon aria-hidden />
      </span>
      <span className="max-w-full truncate">{label}</span>
    </>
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
