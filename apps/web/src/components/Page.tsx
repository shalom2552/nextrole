import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { type Action, Actions } from "./Actions";
import { PageNav, type PageNavProps } from "./PageNav";
import { sectionAnchor } from "./section-anchor";

// One layout per page kind; below `lg` every layout is the same single column.
//   collection: lists, boards, calendars; as wide as the screen allows.
//   record: one record's page; wide enough for two columns of fields.
//   config: Lists, Settings; a nav rail beside cards at their stock width.
type PageLayout = { layout: "collection" | "record"; nav?: never } | { layout: "config"; nav: Omit<PageNavProps, "className"> };

// The page one level up (a record's list): an arrow before the title.
export interface BackTo {
  to: string;
  label: string;
}

type PageProps = PageLayout & {
  title: string;
  back?: BackTo;
  actions?: readonly Action[];
  children: ReactNode;
};

const column = "mx-auto flex w-full max-w-3xl flex-col gap-10 p-4 sm:p-6";

export function Page({ title, back, actions = [], children, ...layout }: PageProps) {
  return (
    <>
      <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b bg-background px-2 md:px-6">
        <SidebarTrigger className="md:hidden" />
        {back && <BackLink {...back} />}
        <h1 className="min-w-0 truncate text-lg font-semibold">{title}</h1>
        {actions.length > 0 && <Actions actions={actions} className="ml-auto" />}
      </header>
      {layout.layout === "config" ? (
        <div className="w-full lg:mx-auto lg:grid lg:max-w-6xl lg:grid-cols-[12rem_minmax(0,48rem)] lg:justify-center lg:gap-8 lg:px-6">
          <PageNav
            {...layout.nav}
            className="sticky top-12 z-10 border-b bg-background px-4 sm:px-6 lg:self-start lg:border-0 lg:px-0 lg:py-6"
          />
          <div className={cn(column, "lg:px-0")}>{children}</div>
        </div>
      ) : (
        <div className={cn(column, layout.layout === "collection" ? "lg:max-w-(--breakpoint-2xl)" : "lg:max-w-6xl")}>{children}</div>
      )}
    </>
  );
}

function BackLink({ to, label }: BackTo) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="md:-ml-2" asChild>
          <Link to={to} aria-label={label}>
            <ArrowLeftIcon />
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

interface PageSectionProps {
  id: string;
  title: string;
  children: ReactNode;
}

// A titled group of cards.
export function PageSection({ id, title, children }: PageSectionProps) {
  const anchor = sectionAnchor(id);
  const headingId = `${anchor}-heading`;
  return (
    // Clears the page bar, and below `lg` the nav bar under it, when PageNav jumps here; PageNav also reads it.
    <section id={anchor} aria-labelledby={headingId} className="flex scroll-mt-28 flex-col gap-4 lg:scroll-mt-18">
      <h2 id={headingId} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}
