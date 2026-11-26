import { copy, count as countOf, type Option } from "@nextrole/shared";
import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router";
import { ListIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "../components/EmptyState";
import { IconMark } from "../components/IconMark";
import { LinkRows } from "../components/LinkRows";
import { LoadError } from "../components/LoadError";
import { loadFailure } from "../api/query-client";
import { PageSection } from "../components/Page";
import { useHeldWhileDocked } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SearchField } from "../lists/SearchField";
import { useListDefinitions, useOptionLists } from "./api";
import { isColored, useOptionColors } from "./colors";
import { ColorDot } from "./OptionBadge";
import { ListSheet } from "./ListSheet";
import { NewListDialog } from "./NewListDialog";
import { listPagePath, listsPath } from "./paths";

declare module "@tanstack/history" {
  interface HistoryState {
    listSheet?: boolean;
  }
}

const text = copy.optionLists.index;

const stripMax = 5;

export function ListsIndex() {
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const { slug } = useParams({ strict: false }) as { slug?: string };
  const { definitions, userLists } = useListDefinitions();
  const lists = useOptionLists(definitions);
  const colorOf = useOptionColors();
  const needle = query.trim().toLowerCase();
  const failures = [userLists, ...lists].flatMap((load) => {
    const failure = loadFailure(load);
    return failure ? [{ failure, retry: load.refetch }] : [];
  });

  const rows = definitions.flatMap((definition, index) => {
    const options: Option[] | undefined = lists[index]?.data;
    const matches = needle ? (options ?? []).filter((option) => option.name.toLowerCase().includes(needle)) : [];
    if (needle && !definition.title.toLowerCase().includes(needle) && matches.length === 0) return [];
    return [{ definition, options }];
  });

  const router = useRouter();
  const openedHere = useLocation({ select: (location) => location.state.listSheet === true });
  const close = () => (openedHere ? router.history.back() : navigate({ to: listsPath, replace: true, resetScroll: false }));
  const open = (id: string) => navigate({ to: listPagePath(id), state: { listSheet: true }, resetScroll: false });

  const known = slug !== undefined && definitions.some((definition) => definition.slug === slug);
  const marked = useHeldWhileDocked(known ? slug : undefined);
  const unknown = slug !== undefined && userLists.isSuccess && !known;

  useEffect(() => {
    if (unknown) void navigate({ to: listsPath, replace: true, resetScroll: false });
  }, [unknown, navigate]);

  return (
    <PageSection id="lists" title={text.title} description={text.description}>
      <RowGroup
        control={<SearchField value={query} onChange={setQuery} />}
      >
        {failures[0] ? (
          <LoadError
            title={text.loadError}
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
              title={needle ? text.noMatchesTitle : text.emptyTitle}
              description={needle ? text.noMatchesDescription(query.trim()) : text.emptyDescription}
            >
              <Button variant="outline" onClick={() => setCreating(true)}>
                {text.newList}
              </Button>
            </EmptyState>
          )
        ) : (
          <LinkRows
            rows={rows.map(({ definition, options }) => ({
              key: definition.slug,
              to: listPagePath(definition.slug),
              label: definition.title,
              details:
                isColored(definition) && options && options.length > 0 ? (
                  <IconMark label={text.colorOn} className="justify-self-end gap-option-dot-gap">
                    {options.slice(0, stripMax).map((option) => (
                      <ColorDot key={option.id} hex={colorOf(definition.slug, option.color)} className="size-option-dot" />
                    ))}
                  </IconMark>
                ) : undefined,
              note: options === undefined ? undefined : countOf(options.length, copy.terms.option.sentence),
              link: { state: { listSheet: slug === undefined || openedHere }, replace: slug !== undefined, resetScroll: false },
            }))}
            icon={ListIcon}
            add={{ label: text.newList, onClick: () => setCreating(true) }}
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
