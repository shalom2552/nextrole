import type { Option } from "@jobtracker/shared";
import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router";
import { ListIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "../components/EmptyState";
import { LineInput } from "../components/LineInput";
import { LinkRows } from "../components/LinkRows";
import { LoadError } from "../components/LoadError";
import { loadFailure } from "../api/query-client";
import { PageSection } from "../components/Page";
import { inputName, nativeInput } from "../components/native-input";
import { useListDefinitions, useOptionLists } from "./api";
import { ListSheet } from "./ListSheet";
import { NewListDialog } from "./NewListDialog";
import { listPagePath, listsPath } from "./paths";

declare module "@tanstack/history" {
  interface HistoryState {
    listSheet?: boolean;
  }
}

export function ListsIndex() {
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const searchId = useId();
  const navigate = useNavigate();
  const { slug } = useParams({ strict: false }) as { slug?: string };
  const { definitions, userLists } = useListDefinitions();
  const lists = useOptionLists(definitions);
  const needle = query.trim().toLowerCase();
  const userListsFailure = loadFailure(userLists);

  // A list whose options are not in has no count to show, and none of its options can match.
  const rows = definitions.flatMap((definition, index) => {
    const options: Option[] | undefined = lists[index]?.data;
    const matches = needle ? (options ?? []).filter((option) => option.name.toLowerCase().includes(needle)) : [];
    if (needle && !definition.title.toLowerCase().includes(needle) && matches.length === 0) return [];
    return [{ definition, count: options?.length }];
  });
  const failed = lists.flatMap((list, index) => {
    const failure = loadFailure(list);
    return failure ? [{ title: definitions[index]?.title, failure, retry: list.refetch }] : [];
  });

  const router = useRouter();
  const openedHere = useLocation({ select: (location) => location.state.listSheet === true });
  // Closing steps back over the entry the sheet pushed, so Back never reopens it.
  const close = () => (openedHere ? router.history.back() : navigate({ to: listsPath, replace: true, resetScroll: false }));
  const open = (id: string) => navigate({ to: listPagePath(id), state: { listSheet: true }, resetScroll: false });

  const known = slug !== undefined && definitions.some((definition) => definition.slug === slug);
  // Only once the user's lists are in: before that, or when they failed, a user list's address is not yet known.
  const unknown = slug !== undefined && userLists.isSuccess && !known;

  useEffect(() => {
    if (unknown) void navigate({ to: listsPath, replace: true, resetScroll: false });
  }, [unknown, navigate]);

  return (
    <PageSection id="lists" title="Lists" description="Choices for list fields. A rename shows on every record.">
      <LineInput
        id={searchId}
        {...nativeInput.text}
        name={inputName("lists", "search")}
        aria-label="Search lists and options"
        placeholder="Search lists and options"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {userListsFailure && <LoadError title="Couldn't load your lists" error={userListsFailure} onRetry={() => void userLists.refetch()} />}
      {failed.length > 0 && (
        <LoadError
          title={failed.length === 1 ? `Couldn't load ${failed[0]?.title}` : "Couldn't load some lists"}
          error={failed[0]?.failure}
          onRetry={() => {
            for (const { retry } of failed) void retry();
          }}
          inline
        />
      )}
      {rows.length === 0 ? (
        lists.some((list) => list.isPending) || (userLists.data === undefined && !userListsFailure) ? (
          <Skeleton className="h-loading-list" />
        ) : (
          <EmptyState
            icon={ListIcon}
            title={needle ? "No lists found" : "No lists yet"}
            description={needle ? `No list or option matches “${query.trim()}”.` : "Lists hold the choices for list fields."}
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
            note: count === undefined ? undefined : String(count),
            // Switching to another list replaces the open one's history entry, so closing still steps back over a single entry.
            link: { state: { listSheet: slug === undefined || openedHere }, replace: slug !== undefined, resetScroll: false },
          }))}
          add={{ label: "New list", onClick: () => setCreating(true) }}
        />
      )}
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
