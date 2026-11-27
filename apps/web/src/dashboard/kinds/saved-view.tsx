import {
  cardSetup,
  copy,
  type EntityRecord,
  type EntitySlug,
  type EntityType,
  entityTitle,
  entityTypeOf,
  groupHidesColumn,
  type ListContext,
  type ListField,
  type ListState,
  listFieldsOf,
  type OptionListDefinition,
  type OptionListRef,
  type ResolvedEntityType,
  recordOrder,
  type SavedView,
  shownCardFields,
  type ViewCut,
  viewState,
  visibleFields,
} from "@nextrole/shared";
import { ArrowUpRightIcon, KanbanSquareIcon, ListFilterIcon, TableIcon } from "lucide-react";
import { type ReactNode, type RefObject, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { storedValue, storeValue } from "@/lib/stored";
import { cn } from "@/lib/utils";
import { allLoaded, isGone, type LoadingQuery } from "../../api/query-client";
import { pipelinePath } from "../../applications/PipelinePage";
import { DataTable } from "../../components/DataTable";
import { IconButton } from "../../components/IconButton";
import { Loaded } from "../../components/LoadError";
import { OptionSources } from "../../entities/fields/cells";
import { entityIcon, entityLooks } from "../../entities/look";
import { listPath, recordPath } from "../../entities/paths";
import { useBelow } from "../../hooks/use-below";
import { tokenWidth } from "../../hooks/use-main-reaches";
import { useToday } from "../../hooks/use-today";
import { useResolvedType } from "../../custom-fields/api";
import { boardColumns, movedCut } from "../../lists/board-columns";
import { EntityKanban } from "../../lists/EntityKanban";
import { entityColumns, optionSourceOf, rowDays, tableGroups } from "../../lists/entity-columns";
import { useCardMoves } from "../../lists/use-card-moves";
import { listDefinitionOf, useListOptions } from "../../lists/use-list-data";
import { useListDefinitionOf, useOptionLists } from "../../option-lists/api";
import { useOptionColors } from "../../option-lists/colors";
import { useEverySavedView, useViewCut } from "../../views/api";
import { defineWidgetKind, type WidgetBodyProps, type WidgetChoiceGroup } from "../kind";
import { useLiveTitle } from "../kinds";
import { showOption } from "../show";
import { WidgetEmpty } from "../WidgetEmpty";
import { WidgetMore } from "../WidgetList";

const words = copy.dashboard.kinds.savedView;

interface ViewOptions extends Record<string, unknown> {
  view: string | null;
  show: number;
}

const builtInPaths: Readonly<Record<string, string>> = { pipeline: pipelinePath };

const viewIcon = (view: SavedView) => (viewState(view).viewType === "kanban" ? KanbanSquareIcon : TableIcon);

function useViewChoices(): LoadingQuery<WidgetChoiceGroup<string | null>[]> {
  const every = useEverySavedView();
  const data = useMemo(
    () =>
      every.data?.map(({ type, views }) => ({
        key: type.slug,
        heading: type.labels.title.many,
        icon: entityIcon(type),
        choices: views.map((view) => ({ value: view.id, label: view.name, icon: viewIcon(view) })),
        empty: { label: words.saveOne(type.labels.title.many), to: listPath(type) },
      })),
    [every.data],
  );
  return { ...every, data };
}

function opening(view: SavedView, type: EntityType) {
  const path = view.key === null ? undefined : builtInPaths[view.key];
  if (path) return { to: path, place: view.name };
  return { to: listPath(type), search: { view: view.id }, place: type.labels.title.many };
}

function OpenView({ title, options: { view, show } }: WidgetBodyProps<ViewOptions>) {
  const cut = useViewCut(view, show);
  const type = cut.data && entityTypeOf(cut.data.view.entityType);
  if (!cut.data || !type || isGone(cut.error)) return null;
  const { to, search, place } = opening(cut.data.view, type);
  return <IconButton label={words.open(title)} tooltip={words.openIn(place)} icon={ArrowUpRightIcon} to={to} search={search} />;
}

function useNarrow(box: RefObject<HTMLElement | null>): boolean {
  const phone = useBelow("md");
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const update = () => setNarrow(element.clientWidth < tokenWidth("--container-widget-table"));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [box]);
  return phone || narrow;
}

const heightKey = (widgetId: string, narrow: boolean) => `saved-view-height:${widgetId}:${narrow ? "rows" : "table"}`;

function useKeptHeight(box: RefObject<HTMLElement | null>, key: string): number | undefined {
  const kept = useMemo(() => Number(storedValue(key)) || undefined, [key]);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const keep = () => {
      if (element.querySelector("[data-slot=saved-view-loading]")) return;
      const height = String(Math.round(element.offsetHeight));
      if (storedValue(key) !== height) storeValue(key, height);
    };
    keep();
    const observer = new ResizeObserver(keep);
    observer.observe(element);
    return () => observer.disconnect();
  }, [box, key]);
  return kept;
}

function SavedViewBody({ widgetId, options: { view, show }, openMenu }: WidgetBodyProps<ViewOptions>) {
  const box = useRef<HTMLDivElement>(null);
  const narrow = useNarrow(box);
  const height = useKeptHeight(box, heightKey(widgetId, narrow));
  const definitionOf = useListDefinitionOf();
  const colorOf = useOptionColors();
  const looks = useMemo(() => ({ definitionOf, colorOf }), [definitionOf, colorOf]);
  return (
    <div ref={box} data-slot="saved-view" className="flex min-w-0 flex-col">
      {view === null ? (
        <Choose widgetId={widgetId} state={words.noView} action={words.choose} openMenu={openMenu} />
      ) : (
        <ViewRows widgetId={widgetId} id={view} show={show} narrow={narrow} height={height} looks={looks} openMenu={openMenu} />
      )}
    </div>
  );
}

interface ChooseProps {
  widgetId: string;
  state: { title: string; description: string };
  action: string;
  openMenu: () => void;
}

function Choose({ widgetId, state, action, openMenu }: ChooseProps) {
  useLiveTitle(widgetId, undefined);
  return (
    <WidgetEmpty title={state.title} description={state.description}>
      <Button variant="outline" onClick={openMenu}>
        <ListFilterIcon />
        {action}
      </Button>
    </WidgetEmpty>
  );
}

interface ViewRowsProps {
  widgetId: string;
  id: string;
  show: number;
  narrow: boolean;
  height: number | undefined;
  looks: Looks;
  openMenu: () => void;
}

function ViewRows({ widgetId, id, show, narrow, height, looks, openMenu }: ViewRowsProps) {
  const cut = useViewCut(id, show);
  const gone = isGone(cut.error);
  useLiveTitle(widgetId, gone ? undefined : cut.data?.view.name);
  if (gone) return <Choose widgetId={widgetId} state={words.gone} action={words.chooseAnother} openMenu={openMenu} />;
  const loading = <RowsLoading show={show} narrow={narrow} height={height} />;
  return (
    <Loaded query={cut} title={words.loadError} inline className="p-card" loading={loading}>
      {(data) => {
        const type = entityTypeOf(data.view.entityType);
        return type && <CutRows type={type} cut={data} answeredAt={cut.dataUpdatedAt} show={show} narrow={narrow} looks={looks} loading={loading} />;
      }}
    </Loaded>
  );
}

const rowId = (record: EntityRecord) => record.id;

const noLinked: ListContext["linked"] = () => [];

interface Looks {
  definitionOf: (list: OptionListRef) => OptionListDefinition;
  colorOf: (list: OptionListRef, color: string) => string | undefined;
}

interface CutRowsProps {
  type: EntityType;
  cut: ViewCut;
  answeredAt: number;
  show: number;
  narrow: boolean;
  looks: Looks;
  loading: ReactNode;
}

interface CardsOf {
  field: ListField;
  cards: readonly string[];
  own: readonly string[];
}

function cardsOf(type: EntityType, resolved: ResolvedEntityType, fields: readonly ListField[], state: ListState): CardsOf | null {
  const field = state.viewType === "kanban" ? fields.find((one) => one.key === state.group) : undefined;
  if (!field) return null;
  const setup = cardSetup(resolved, fields, field.key, entityLooks[type.slug as EntitySlug]?.cardAge);
  return { field, cards: shownCardFields(state.cardFields, setup), own: setup.own };
}

const optionRefs = (fields: readonly ListField[]) => [
  ...new Set(fields.flatMap(({ field }) => (field?.kind === "singleOption" || field?.kind === "multiOption" ? [field.list] : []))),
];

function CutRows({ type, cut, answeredAt, show, narrow, looks, loading }: CutRowsProps) {
  const { definitionOf, colorOf } = looks;
  const { type: resolved, fields: definitions } = useResolvedType(type);
  const today = useToday();
  const { state } = cut;
  const fields = useMemo(() => listFieldsOf(resolved), [resolved]);
  const board = useMemo(() => cardsOf(type, resolved, fields, state), [type, resolved, fields, state]);
  const shownFields = useMemo(() => visibleFields(state.columns, fields), [state.columns, fields]);
  const listed = useMemo(
    () => (board ? fields.filter((field) => field === board.field || board.cards.includes(field.key)) : shownFields),
    [board, fields, shownFields],
  );
  const refs = useMemo(() => optionRefs(listed), [listed]);
  const lists = useOptionLists(useMemo(() => refs.map(listDefinitionOf), [refs]), { refetchOnMount: false });
  const options = useListOptions(
    refs,
    lists.map((list) => list.data),
  );
  const loaded = allLoaded<unknown>([definitions, ...lists]);
  const optionSource = useMemo(() => optionSourceOf(options, definitionOf, colorOf), [options, definitionOf, colorOf]);
  const groups = useMemo(() => tableGroups(cut.groups, colorOf), [cut.groups, colorOf]);
  const columns = useMemo(() => entityColumns(resolved, fields, shownFields.map((field) => field.key), today), [resolved, fields, shownFields, today]);
  const context = useMemo(() => ({ options, linked: noLinked }), [options]);
  const days = useMemo(() => rowDays(fields, [state.sort.field, state.group], context, today), [fields, state.sort.field, state.group, context, today]);
  const groupedBy = useMemo(() => groupHidesColumn(fields, state.group), [fields, state.group]);
  const rowLink = useCallback((record: EntityRecord) => recordPath(type, record.id), [type]);
  const shown = useMemo(() => new Set(cut.groups.flatMap((group) => group.rows.map(rowId))).size, [cut.groups]);
  const plural = type.labels.title.many;

  return (
    <Loaded query={loaded} title={words.loadError} inline className="p-card" loading={loading}>
      {() =>
        cut.total === 0 ? (
          <WidgetEmpty title={copy.lists.empty.none(plural)} description={copy.lists.empty.noneBody(plural)} adds={type} />
        ) : cut.matched === 0 ? (
          <WidgetEmpty {...words.noMatches(type.labels.sentence.many, cut.view.name)} />
        ) : board ? (
          <OptionSources value={optionSource}>
            <CutBoard type={type} resolved={resolved} fields={fields} board={board} cut={cut} answeredAt={answeredAt} show={show} context={context} looks={looks} />
          </OptionSources>
        ) : (
          <OptionSources value={optionSource}>
            <DataTable
              groups={{ data: groups, error: null, isFetching: false, refetch: loaded.refetch }}
              columns={columns}
              rowId={rowId}
              rowLink={rowLink}
              errorTitle={words.loadError}
              empty={null}
              groupedBy={groupedBy}
              days={days}
              stacked={narrow}
              windowed={false}
            />
            <WidgetMore shown={shown} total={cut.matched} />
          </OptionSources>
        )
      }
    </Loaded>
  );
}

interface CutBoardProps {
  type: EntityType;
  resolved: ResolvedEntityType;
  fields: readonly ListField[];
  board: CardsOf;
  cut: ViewCut;
  answeredAt: number;
  show: number;
  context: ListContext;
  looks: Looks;
}

const cutBoard = { more: words.columnMore };

const settled = { error: null, isFetching: false, refetch: () => Promise.resolve() };

function CutBoard({ type, resolved, fields, board: { field, cards, own }, cut, answeredAt, show, context, looks: { definitionOf, colorOf } }: CutBoardProps) {
  const today = useToday();
  const { state } = cut;
  const sent = useMemo(() => cut.groups.flatMap((group) => group.rows), [cut.groups]);
  const moves = useCardMoves(type, sent, answeredAt);
  const moved = useMemo(() => new Map((moves.records ?? []).flatMap((record, at) => (record === sent[at] ? [] : [[record.id, record] as const]))), [moves.records, sent]);
  const keyOf = useCallback((record: EntityRecord) => field.grouping?.keysOf(record, context)[0] ?? null, [field, context]);
  const order = useMemo(() => recordOrder(state.sort, fields, context), [state.sort, fields, context]);
  const groups = useMemo(() => movedCut(tableGroups(cut.groups, colorOf), { moved, keyOf, order, show }), [cut.groups, colorOf, moved, keyOf, order, show]);
  const columns = useMemo(() => boardColumns(groups, { type: resolved, field, state, context, today }), [groups, resolved, field, state, context, today]);
  const shown = columns.columns.reduce((sum, column) => sum + (column.hidden ? 0 : column.rows.length), 0);
  const list = field.field?.kind === "singleOption" ? definitionOf(field.field.list) : undefined;
  const rowLink = useCallback((record: EntityRecord) => recordPath(type, record.id), [type]);
  const name = useCallback((record: EntityRecord) => entityTitle(resolved, record), [resolved]);
  const allHidden = <WidgetEmpty title={copy.lists.board.allHidden(list ? list.title : field.label)} description={copy.lists.board.allHiddenBody} />;
  return (
    <>
      <EntityKanban
        type={resolved}
        field={field}
        columns={{ ...settled, data: columns.columns }}
        rowLink={rowLink}
        name={name}
        move={moves.move}
        errorTitle={words.loadError}
        allHidden={allHidden}
        cards={cards}
        own={own}
        cut={cutBoard}
      />
      {!columns.columns.every((column) => column.hidden) && (
        <WidgetMore shown={shown} total={cut.matched} note={columns.hidden > 0 ? words.hiddenColumns(columns.hidden) : undefined} />
      )}
    </>
  );
}

function RowsLoading({ show, narrow, height }: { show: number; narrow: boolean; height: number | undefined }) {
  const rows = Array.from({ length: show }, (_, at) => at);
  return (
    <div role="status" aria-label={copy.common.loadingLabel} data-slot="saved-view-loading" style={{ height }} className="flex flex-col overflow-hidden">
      {!narrow && <div className="h-table-head shadow-table-head" />}
      {rows.map((row) => (
        <div key={row} className={cn("flex items-center gap-stacked-gap border-b px-card last:border-b-0", narrow ? "py-stacked-y" : "h-table-row")}>
          {narrow ? (
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex h-stacked-line items-center">
                <Skeleton className="h-inbox-skeleton-title w-loading-name max-w-full" />
              </div>
              <div className="flex h-stacked-line items-center">
                <Skeleton className="h-inbox-skeleton-detail w-loading-short" />
              </div>
            </div>
          ) : (
            <Skeleton className="h-loading-line w-loading-name max-w-full" />
          )}
        </div>
      ))}
    </div>
  );
}

export default defineWidgetKind<ViewOptions>({
  slug: "savedView",
  icon: ListFilterIcon,
  words,
  span: 2,
  several: true,
  options: {
    view: {
      label: words.options.view,
      title: words.choose,
      search: words.search,
      loadError: words.choicesError,
      ask: true,
      useChoices: useViewChoices,
      read: (stored) => (typeof stored === "string" ? stored : null),
    },
    show: showOption(words.shown),
  },
  Action: OpenView,
  Body: SavedViewBody,
});
