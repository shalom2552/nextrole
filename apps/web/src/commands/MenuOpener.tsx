import { copy } from "@nextrole/shared";
import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { Kbd } from "../components/Kbd";
import { navButton } from "../shell/nav";
import { ariaKeys, onMac } from "@/lib/chord";
import { menuChord } from "./keys";
import { menuOpen } from "./open";

const title = copy.app.commands.title;

const open = () => menuOpen.set(true);

export function MenuOpener({ look, className }: { look: "sidebar" | "bar" | "icon"; className?: string }) {
  const keys = ariaKeys(menuChord, onMac());
  if (look === "icon") return <IconButton label={title} icon={SearchIcon} variant="outline" size="icon" aria-keyshortcuts={keys} onClick={open} className={className} />;
  if (look === "bar") {
    return (
      <Button variant="outline" aria-label={title} aria-keyshortcuts={keys} onClick={open} className={cn("@container/bar-search w-full min-w-0 justify-start gap-icon-label px-input-x text-nav", className)}>
        <SearchIcon aria-hidden className="size-icon text-faint" />
        <span className="min-w-0 flex-1 truncate text-start text-muted-foreground">{title}</span>
        <Kbd aria-hidden chord={menuChord} className="@max-bar-search-key/bar-search:hidden" />
      </Button>
    );
  }
  return (
    <SidebarMenu className={cn("px-sidebar-x", className)}>
      <SidebarMenuItem>
        <SidebarMenuButton
          variant="outline"
          tooltip={title}
          aria-label={title}
          aria-keyshortcuts={keys}
          onClick={open}
          className={cn(navButton, "text-muted-foreground group-data-[collapsible=icon]:w-full!")}
        >
          <SearchIcon />
          <span data-sidebar-fade className="min-w-0 flex-1 truncate group-data-[collapsible=icon]:text-clip group-data-[collapsible=icon]:opacity-0">
            {title}
          </span>
          <Kbd aria-hidden data-sidebar-fade chord={menuChord} className="group-data-[collapsible=icon]:opacity-0" />
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
