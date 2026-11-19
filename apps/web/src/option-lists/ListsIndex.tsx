import { countText, type Option } from "@nextrole/shared";
import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router";
import { ListIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "../components/EmptyState";
import { LinkRows } from "../components/LinkRows";
import { LoadError } from "../components/LoadError";
import { loadFailure } from "../api/query-client";
import { PageSection } from "../components/Page";
import { useHeldWhileDocked } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SearchField } from "../lists/SearchField";
import { useListDefinitions, useOptionLists } from "./api";
import { ListSheet } from "./ListSheet";
import { NewListDialog } from "./NewListDialog";
import { listPagePath, listsPath } from "./paths";

declare module "@tanstack/history" {
  interface HistoryState {
    listSheet?: boolean;
  }
}

const optionLabels = { singular: "option", plural: "options" };

export function ListsIndex() {
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const { slug } = useParams({ strict: false }) as { slug?: string };
  const { definitions, userLists } = useListDefinitions();
  const lists = useOptionLists(definitions);
  const needle = query.trim().toLowerCase();
  // One failure stands for the whole index: a list missing or a count left out would read as fewer lists or options.
  const failures = [userLists, ...lists].flatMap((load) => {
    const failure = loadFailure(load);
    return failure ? [{ failure, retry: load.refetch }] : [];
  });

  // A list whose options are not in has no count to show, and none of its options can match.
  const rows = definitions.flatMap((definition, index) => {
    const options: Option[] | undefined = lists[index]?.data;
    const matches = needle ? (options ?? []).filter((option) => option.name.toLowerCase().includes(needle)) : [];
    if (needle && !definition.title.toLowerCase().includes(needle) && matches.length === 0) return [];
    return [{ definition, count: options?.length }];
  });

  const router = useRouter();
  const openedHere = useLocation({ select: (location) => location.state.listSheet === true });
  // Closing steps back over the entry the sheet pushed, so Back never reopens it.
  const close = () => (openedHere ? router.history.back() : navigate({ to: listsPath, replace: true, resetScroll: false }));
  const open = (id: string) => navigate({ to: listPagePath(id), state: { listSheet: true }, resetScroll: false });

  const known = slug !== undefined && definitions.some((definition) => definition.slug === slug);
  const marked = useHeldWhileDocked(known ? slug : undefined);
  // Only once the user's lists are in: before that, or when they failed, a user list's address is not yet known.
  const unknown = slug !== undefined && userLists.isSuccess && !known;

  useEffect(() => {
    if (unknown) void navigate({ to: listsPath, replace: true, resetScroll: false });
  }, [unknown, navigate]);

  return (
    <PageSection id="lists" title="Lists" description="Choices for Select fields. Renaming one updates every record.">
      <RowGroup
        control={<SearchField value={query} onChange={setQuery} />}
      >
        {failures[0] ? (
          <LoadError
            title="Couldn't load lists"
            error={failures[0].failure}
            onRetry={() => {
              for (const { retry } of failures) void retry();
            }}
          />
        ) : rows.length === 0 ? (
          lists.some((list) => list.isPending) || userLists.data === undefined ? (
            <Skeleton className="h-loading-list" />
          ) : (
            <EmptyState
              icon={ListIcon}
              title={needle ? "No matches" : "No lists yet"}
              description={needle ? `No list or option matches “${query.trim()}”.` : "Lists hold the choices for Select fields."}
            >
              <Button variant="outline" onClick={() => setCreating(true)}>
                New list
              </Button>
            </EmptyState>
          )
        ) : (
          <LinkRows
            rows={rows.map(({ definition, count }) => ({
              key: definition.slug,
              to: listPagePath(definition.slug),
              label: definition.title,
              note: count === undefined ? undefined : countText(count, optionLabels),
              // Switching to another list replaces the open one's history entry, so closing still steps back over a single entry.
              link: { state: { listSheet: slug === undefined || openedHere }, replace: slug !== undefined, resetScroll: false },
            }))}
            icon={ListIcon}
            add={{ label: "New list", onClick: () => setCreating(true) }}
            marked={marked}
          />
        )}
      </RowGroup>
      <ListSheet listRef={known ? (slug ?? null) : null} onClose={() => void close()} />
      <NewListDialog
        open={creating}
        initialName={query.trim()}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setQuery("");
          void open(id);
        }}
      />
    </PageSection>
  );
}
