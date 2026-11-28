import { Link } from "@tanstack/react-router";
import { UserIcon } from "lucide-react";
import { useId } from "react";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { Avatar } from "../components/Avatar";
import { useProfile } from "./api";
import { profileNavItem } from "./nav";

const buttonClasses =
  "h-profile gap-nav-gap rounded-item px-profile-x py-0 hover:bg-row-hover group-data-[collapsible=icon]:size-auto! group-data-[collapsible=icon]:h-profile! group-data-[collapsible=icon]:p-0! group-data-[collapsible=icon]:px-profile-x!";

export function ProfileButton() {
  const { data } = useProfile();
  const headlineId = useId();
  const name = data?.fullName ?? null;
  const headline = data?.headline ?? null;
  const label = name ?? profileNavItem.label;
  return (
    <SidebarMenu className="border-t pt-nav-group-top">
      <SidebarMenuItem>
        <SidebarMenuButton asChild tooltip={label} className={buttonClasses}>
          <Link to={profileNavItem.path} aria-label={label} aria-describedby={headline ? headlineId : undefined}>
            <Avatar name={name} icon={UserIcon} />
            <span data-sidebar-fade className="flex min-w-0 flex-col group-data-[collapsible=icon]:opacity-0">
              <span className="truncate text-nav text-foreground">{label}</span>
              {headline && (
                <span id={headlineId} className="truncate text-caption text-muted-foreground">
                  {headline}
                </span>
              )}
            </span>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
