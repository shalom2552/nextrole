import type { Option, OptionListDefinition } from "@jobtracker/shared";
import { Link, useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router";
import { ChevronRightIcon, ListIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "../components/EmptyState";
import { LineInput } from "../components/LineInput";
import { PageSection } from "../components/Page";
import { inputName, nativeInput } from "../components/native-input";
import { useListDefinitions, useOptionLists } from "./api";
import { ListSheet } from "./ListSheet";
import { NewListDialog } from "./NewListDialog";

declare module "@tanstack/history" {
  interface HistoryState {
    listSheet?: boolean;
  }
}

const listsPath = "/fields/lists";
const listPath = (definition: OptionListDefinition) => `${listsPath}/${definition.slug}`;

export function ListsIndex({ creating, onCreatingChange }: { creating: boolean; onCreatingChange: (creating: boolean) => void }) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const navigate = useNavigate();
  const { slug } = useParams({ strict: false }) as { slug?: string };
  const { definitions, isPending: userListsPending } = useListDefinitions();
  const lists = useOptionLists(definitions);
  const needle = query.trim().toLowerCase();

  const rows = definitions.flatMap((definition, index) => {
    const options: Option[] = lists[index]?.data ?? [];
    const matches = needle ? options.filter((option) => option.name.toLowerCase().includes(needle)) : [];
    if (needle && !definition.title.toLowerCase().includes(needle) && matches.length === 0) return [];
    const shown = [...matches, ...options.filter((option) => !matches.includes(option))];
    return [{ definition, options: shown }];
  });

  const router = useRouter();
  const openedHere = useLocation({ select: (location) => location.state.listSheet === true });
  // Closing steps back over the entry the sheet pushed, so Back never reopens it.
  const close = () => (openedHere ? router.history.back() : navigate({ to: listsPath, replace: true, resetScroll: false }));
  const open = (id: string) => navigate({ to: `${listsPath}/${id}`, state: { listSheet: true }, resetScroll: false });

  const known = slug !== undefined && definitions.some((definition) => definition.slug === slug);
  const unknown = slug !== undefined && !userListsPending && !known;

  useEffect(() => {
    if (unknown) void navigate({ to: listsPath, replace: true, resetScroll: false });
  }, [unknown, navigate]);

  return (
    <PageSection id="lists" title="Lists" description="Choices for list fields. A rename shows on every record.">
      <div className="flex items-center">
        <LineInput
          id={searchId}
          {...nativeInput.text}
          name={inputName("lists", "search")}
          aria-label="Search lists and options"
          placeholder="Search lists and options"
          className="max-md:min-h-picker-item-phone max-md:py-2.5"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {rows.length === 0 ? (
        lists.some((list) => list.isPending) || userListsPending ? (
          <Skeleton className="h-loading-list" />
        ) : (
          <EmptyState icon={ListIcon} title={needle ? "No lists found" : "No lists yet"}>
            <Button variant="outline" onClick={() => onCreatingChange(true)}>
              Create list
            </Button>
          </EmptyState>
        )
      ) : (
        <ul className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          {rows.map(({ definition, options }) => (
            <li key={definition.slug} className="border-b last:border-b-0">
              <Link
                to={listPath(definition)}
                state={{ listSheet: true }}
                resetScroll={false}
                className="flex min-h-picker-item-phone items-center gap-nav-gap px-nav-item-x text-nav outline-none hover:bg-row-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
              >
                <span className="min-w-0 flex-1 truncate">{definition.title}</span>
                <span className="shrink-0 text-help text-muted-foreground">{options.length}</span>
                <ChevronRightIcon aria-hidden className="size-icon shrink-0 text-faint" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ListSheet listRef={known ? (slug ?? null) : null} onClose={() => void close()} />
      <NewListDialog open={creating} onClose={() => onCreatingChange(false)} onCreated={(id) => void open(id)} />
    </PageSection>
  );
}
