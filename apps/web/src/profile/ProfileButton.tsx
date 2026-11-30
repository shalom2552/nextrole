import { copy } from "@nextrole/shared";
import { Link, useLocation } from "@tanstack/react-router";
import { UserIcon } from "lucide-react";
import { useId } from "react";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Avatar } from "../components/Avatar";
import { currentItem, type NavItem, sidebarButton } from "../shell/nav";
import { useProfile } from "./api";
import { profileNavItem } from "./nav";

const buttonClasses = cn(sidebarButton, "h-profile px-profile-x group-data-[collapsible=icon]:h-nav-item! group-data-[collapsible=icon]:px-profile-x!");

export function ProfileButton({ allItems }: { allItems: readonly NavItem[] }) {
  const { data, isPending, failureReason } = useProfile();
  const { pathname } = useLocation();
  const headlineId = useId();
  const loading = isPending && !failureReason;
  const name = data?.fullName ?? null;
  const headline = data?.headline ?? null;
  const shown = name ?? profileNavItem.label;
  return (
    <SidebarMenu className="border-t pt-nav-group-top">
      <SidebarMenuItem>
        <SidebarMenuButton asChild isActive={currentItem(allItems, pathname) === profileNavItem} tooltip={shown} className={buttonClasses}>
          <Link
            to={profileNavItem.path}
            aria-label={name ? copy.app.nav.profileOf(name) : profileNavItem.label}
            aria-describedby={headline ? headlineId : undefined}
          >
            {loading ? <Skeleton aria-hidden className="size-avatar shrink-0 rounded-full" /> : <Avatar name={name} icon={UserIcon} />}
            {!loading && (
              <span data-sidebar-fade className="flex min-w-0 flex-col group-data-[collapsible=icon]:opacity-0">
                <span className="truncate text-nav text-foreground">{shown}</span>
                {headline && (
                  <span id={headlineId} className="truncate text-caption text-muted-foreground group-data-[active=true]/menu-button:text-sidebar-accent-foreground">
                    {headline}
                  </span>
                )}
              </span>
            )}
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
