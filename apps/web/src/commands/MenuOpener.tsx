import { copy } from "@nextrole/shared";
import { SearchIcon } from "lucide-react";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { Kbd } from "../components/Kbd";
import { fieldButton } from "../components/picker/PickerTrigger";
import { navButton } from "../shell/nav";
import { ariaKeys, onMac } from "@/lib/chord";
import { menuChord } from "./keys";
import { menuOpen } from "./open";

const title = copy.app.commands.title;

const open = () => menuOpen.set(true);

export function MenuOpener({ look, className }: { look: "sidebar" | "bar" | "icon" | "tab"; className?: string }) {
  const keys = ariaKeys(menuChord, onMac());
  if (look === "icon") return <IconButton label={title} icon={SearchIcon} variant="outline" size="icon" aria-keyshortcuts={keys} onClick={open} className={className} />;
  if (look === "tab") {
    return (
      <button type="button" aria-label={title} aria-keyshortcuts={keys} onClick={open} className={className}>
        <span className="flex size-tab-search items-center justify-center rounded-full bg-primary text-primary-foreground">
          <SearchIcon aria-hidden />
        </span>
      </button>
    );
  }
  if (look === "bar") {
    return (
      <button
        type="button"
        aria-label={title}
        aria-keyshortcuts={keys}
        onClick={open}
        className={cn(fieldButton, "@container/bar-search px-field-icon-x text-muted-foreground hover:bg-row-hover hover:text-accent-foreground", className)}
      >
        <SearchIcon aria-hidden className="size-icon shrink-0" />
        <span className="min-w-0 flex-1 truncate @bar-search-center/main:hidden">{title}</span>
        <span className="hidden min-w-0 flex-1 truncate @bar-search-center/main:block">{copy.app.commands.placeholder}</span>
        <Kbd aria-hidden chord={menuChord} className="@max-bar-search-key/bar-search:hidden" />
      </button>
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
