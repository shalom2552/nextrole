import {
  allViewKey,
  cardSetup,
  copy,
  dayGroupLabel,
  doneOf,
  type EntityRecord,
  type EntitySlug,
  type EntityType,
  entityTitle,
  entityTypeOf,
  groupHidesColumn,
  groupingFor,
  type ListContext,
  type ListField,
  type ListState,
  listDefinitionOf,
  listFieldsOf,
  type OptionListDefinition,
  type OptionListRef,
  optionListRefsIn,
  type ResolvedEntityType,
  recordOrder,
  type SavedView,
  shownCardFields,
  type ViewCut,
  viewState,
  viewTitle,
  visibleFields,
} from "@nextrole/shared";
import { ListFilterIcon } from "lucide-react";
import { type ReactNode, useCallback, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { allLoaded, isGone, type LoadingQuery, settledQuery } from "../../api/query-client";
import { pipelinePath } from "../../applications/paths";
import { DataTable } from "../../components/DataTable";
import { GroupBand } from "../../components/GroupBand";
import { SkeletonLines } from "../../components/SkeletonLines";
import { BoardLoading, type KanbanCut } from "../../components/Kanban";
import { Loaded } from "../../components/LoadError";
import { useResolvedType } from "../../custom-fields/api";
import { OptionSources } from "../../entities/fields/cells";
import { entityLooks } from "../../entities/look";
import { webEntityParts } from "../../entities/parts";
import { listPath, recordPath } from "../../entities/paths";
import { useBelow } from "../../hooks/use-below";
import { useReaches } from "../../hooks/use-main-reaches";
import { useToday } from "../../hooks/use-today";
import { boardColumns, movedCut } from "../../lists/board-columns";
import { EntityKanban } from "../../lists/EntityKanban";
import { AddedRows, useKeptPlaces } from "../../lists/kept-places";
import { entityColumns, optionSourceOf, rowDays, tableGroups } from "../../lists/entity-columns";
import { useCardMoves } from "../../lists/use-card-moves";
import { useListOptions } from "../../lists/use-list-data";
import { viewTypeIcons } from "../../lists/ViewTypeSwitch";
import { useListDefinitionOf, useOptionLists } from "../../option-lists/api";
import { useOptionColors } from "../../option-lists/colors";
import { useEverySavedView, useViewCut, useViewCutTicksForgotten } from "../../views/api";
import { defineWidgetKind, type WidgetBodyProps, type WidgetChoiceGroup, type WidgetOptionValues, type WidgetPickOption } from "../kind";
import { showOption } from "../show";
import { OpenButton } from "../OpenButton";
import { WidgetEmpty } from "../WidgetEmpty";
import { useKeepHeight } from "../landed";
import { WidgetLoadingBox } from "../WidgetLoading";
import { WidgetMore, WidgetMoreSpace } from "../WidgetList";

const words = copy.dashboard.kinds.savedView;

interface ViewOptions extends Record<string, unknown> {
  view: string | null;
  show: number;
}

const builtInPaths: Readonly<Record<string, string>> = { pipeline: pipelinePath };

const isBoard = (view: SavedView) => viewState(view).viewType === "kanban";

const viewIcon = (view: SavedView) => viewTypeIcons[viewState(view).viewType];

interface Found {
  view: SavedView;
  type: EntityType;
}

function useSavedView(id: string | null): Found | null | undefined {
  const every = useEverySavedView();
  return useMemo(() => {
    if (id === null) return null;
    if (!every.data) return undefined;
    for (const { type, views } of every.data) {
      const view = views.find((one) => one.id === id);
      if (view) return { view, type };
    }
    return null;
  }, [id, every.data]);
}

const allLast = (views: readonly SavedView[]) => [...views.filter((view) => view.key !== allViewKey), ...views.filter((view) => view.key === allViewKey)];

function useViewChoices(): LoadingQuery<WidgetChoiceGroup<string | null>[]> {
  const every = useEverySavedView();
  const data = useMemo(
    () =>
      every.data?.map(({ type, views }) => ({
        key: type.slug,
        heading: type.labels.title.many,
        choices: allLast(views).map((view) => ({ value: view.id, label: viewTitle(view), icon: viewIcon(view) })),
        empty: { label: words.saveOne(type.labels.title.many), to: listPath(type) },
      })),
    [every.data],
  );
  return { ...every, data };
}

function opening({ view, type }: Found) {
  if (view.key === allViewKey) return { to: listPath(type), place: type.labels.title.many };
  const path = view.key === null ? undefined : builtInPaths[view.key];
  if (path) return { to: path, place: view.name };
  return { to: listPath(type), search: { view: view.id }, place: type.labels.title.many };
}

function OpenView({ title, options: { view, show } }: WidgetBodyProps<ViewOptions>) {
  const found = useSavedView(view);
  const cut = useViewCut(view, show);
  if (!found || isGone(cut.error)) return null;
  const { to, search, place } = opening(found);
  return <OpenButton title={title} words={words} to={to} search={search} where={place} />;
}

function useViewIcon({ view }: ViewOptions) {
  const found = useSavedView(view);
  return found ? viewIcon(found.view) : undefined;
}

function useShowWords(options: WidgetOptionValues) {
  const found = useSavedView(typeof options.view === "string" ? options.view : null);
  return found && isBoard(found.view) ? (value: unknown) => words.shownCards(Number(value)) : undefined;
}

function SavedViewBody({ options: { view, show }, openMenu }: WidgetBodyProps<ViewOptions>) {
  const box = useRef<HTMLDivElement>(null);
  const wide = useReaches(box, "--container-widget-table");
  const narrow = useBelow("md") || !wide;
  const definitionOf = useListDefinitionOf();
  const colorOf = useOptionColors();
  const looks = useMemo(() => ({ definitionOf, colorOf }), [definitionOf, colorOf]);
  return (
    <div ref={box} data-slot="saved-view" className="flex min-w-0 flex-col">
      {view === null ? <Choose state={words.noView} action={words.choose} openMenu={openMenu} /> : <ViewRows id={view} show={show} narrow={narrow} looks={looks} openMenu={openMenu} />}
    </div>
  );
}

interface ChooseProps {
  state: { title: string; description: string };
  action: string;
  openMenu: (option?: string) => void;
}

function Choose({ state, action, openMenu }: ChooseProps) {
  return (
    <WidgetEmpty title={state.title} description={state.description}>
      <Button variant="outline" onClick={() => openMenu("view")}>
        <ListFilterIcon />
        {action}
      </Button>
    </WidgetEmpty>
  );
}

interface ViewRowsProps {
  id: string;
  show: number;
  narrow: boolean;
  looks: Looks;
  openMenu: (option?: string) => void;
}

function ViewRows({ id, show, narrow, looks, openMenu }: ViewRowsProps) {
  const found = useSavedView(id);
  const cut = useViewCut(id, show);
  useViewCutTicksForgotten();
  const shown = found?.view ?? cut.data?.view;
  const board = shown !== undefined && isBoard(shown);
  const keep = useKeepHeight();
  if (isGone(cut.error)) return <Choose state={words.gone} action={words.chooseAnother} openMenu={openMenu} />;
  const loading = (
    <WidgetLoadingBox>
      {board ? <BoardLoading cards={show} fitted={false} /> : <RowsLoading show={show} narrow={narrow} banded={shown !== undefined && viewState(shown).group !== null} />}
      <WidgetMoreSpace />
    </WidgetLoadingBox>
  );
  return (
    <Loaded query={cut} title={words.loadError} loading={loading}>
      {(data) => {
        const type = found?.type ?? entityTypeOf(data.view.entityType);
        return type && <CutRows type={type} cut={data} answeredAt={cut.dataUpdatedAt} show={show} narrow={narrow} looks={looks} loading={loading} keep={keep} />;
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
  keep: (node: HTMLElement | null) => void;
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

function bandWords(groups: ViewCut["groups"], field: ListField | undefined, today: string): ViewCut["groups"] {
  if (!field?.grouping?.byTime) return groups;
  return groups.map((group) => (group.key === null ? group : { ...group, label: dayGroupLabel(group.key, today) }));
}

function CutRows({ type, cut, answeredAt, show, narrow, looks, loading, keep }: CutRowsProps) {
  const { definitionOf, colorOf } = looks;
  const { type: resolved, fields: definitions } = useResolvedType(type);
  const today = useToday();
  const { state } = cut;
  const fields = useMemo(() => listFieldsOf(resolved), [resolved]);
  const board = useMemo(() => cardsOf(type, resolved, fields, state), [type, resolved, fields, state]);
  const shownFields = useMemo(() => visibleFields(state.columns, fields), [state.columns, fields]);
  const listed = useMemo(() => (board ? fields.filter((field) => field === board.field || board.cards.includes(field.key)) : shownFields), [board, fields, shownFields]);
  const refs = useMemo(() => optionListRefsIn(listed.map(({ field }) => field)), [listed]);
  const lists = useOptionLists(
    useMemo(() => refs.map(listDefinitionOf), [refs]),
    { refetchOnMount: false },
  );
  const options = useListOptions(
    refs,
    lists.map((list) => list.data),
  );
  const loaded = allLoaded<unknown>([definitions, ...lists]);
  const optionSource = useMemo(() => optionSourceOf(options, definitionOf, colorOf), [options, definitionOf, colorOf]);
  const groupField = useMemo(() => fields.find((field) => field.key === state.group), [fields, state.group]);
  const banded = useMemo(() => tableGroups(bandWords(cut.groups, groupField, today), colorOf), [cut.groups, groupField, today, colorOf]);
  const kept = useKeptPlaces(banded, rowId, JSON.stringify(state));
  const groups = kept.groups ?? banded;
  const columns = useMemo(
    () =>
      entityColumns(
        resolved,
        fields,
        shownFields.map((field) => field.key),
        today,
      ),
    [resolved, fields, shownFields, today],
  );
  const context = useMemo(() => ({ options, linked: noLinked }), [options]);
  const days = useMemo(() => rowDays(fields, [state.sort.field, state.group], context, today), [fields, state.sort.field, state.group, context, today]);
  const groupedBy = useMemo(() => groupHidesColumn(fields, state.group), [fields, state.group]);
  const rowLink = useCallback((record: EntityRecord) => recordPath(type, record.id), [type]);
  const shown = useMemo(() => new Set(cut.groups.flatMap((group) => group.rows.map(rowId))).size, [cut.groups]);
  const plural = type.labels.title.many;
  const part = webEntityParts[type.slug as EntitySlug];
  const doneRule = type.done;
  const done = useMemo(() => doneOf(doneRule), [doneRule]);
  const narrowed = state.filters.length > 0 || state.search.trim() !== "";
  const addRow = part?.addRow ? <AddedRows onAdded={kept.onAdded}>{part.addRow()}</AddedRows> : undefined;
  const empty =
    cut.total === 0 && !narrowed ? (
      <WidgetEmpty title={copy.lists.empty.none(plural)} description={copy.lists.empty.noneBody(plural)} adds={type} />
    ) : cut.matched === 0 ? (
      <WidgetEmpty {...words.noMatches(type.labels.sentence.many, viewTitle(cut.view))} />
    ) : null;

  return (
    <Loaded query={loaded} title={words.loadError} loading={loading}>
      {() => (
        <div ref={keep} className="flex min-w-0 flex-col">
          {board && addRow}
          {empty && (board || !addRow) ? (
            empty
          ) : board ? (
            <OptionSources value={optionSource}>
              <CutBoard
                type={type}
                resolved={resolved}
                fields={fields}
                board={board}
                cut={cut}
                answeredAt={answeredAt}
                show={show}
                context={context}
                looks={looks}
                rowLink={rowLink}
                lead={part?.rowLead}
                done={done}
              />
            </OptionSources>
          ) : (
            <OptionSources value={optionSource}>
              <DataTable
                groups={settledQuery(groups, loaded.refetch)}
                columns={columns}
                rowId={rowId}
                rowLink={rowLink}
                errorTitle={words.loadError}
                empty={empty}
                groupedBy={groupedBy}
                days={days}
                stacked={narrow}
                windowed={false}
                fitContent
                lead={part?.rowLead}
                done={done}
                addRow={addRow}
              />
              <WidgetMore shown={shown} total={cut.matched} />
            </OptionSources>
          )}
        </div>
      )}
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
  rowLink: (record: EntityRecord) => string;
  lead: ((record: EntityRecord) => ReactNode) | undefined;
  done: ((record: EntityRecord) => boolean) | undefined;
}

const turns = { previous: words.previousColumn, next: words.nextColumn };

function CutBoard({ type, resolved, fields, board: { field, cards, own }, cut, answeredAt, show, context, looks: { definitionOf, colorOf }, rowLink, lead, done }: CutBoardProps) {
  const today = useToday();
  const { state } = cut;
  const sent = useMemo(() => cut.groups.flatMap((group) => group.rows), [cut.groups]);
  const moves = useCardMoves(type, sent, answeredAt);
  const moved = useMemo(() => new Map((moves.records ?? []).flatMap((record, at) => (record === sent[at] ? [] : [[record.id, record] as const]))), [moves.records, sent]);
  const keyOf = useCallback((record: EntityRecord) => groupingFor(field, "kanban")?.keysOf(record, context, today)[0] ?? null, [field, context, today]);
  const order = useMemo(() => recordOrder(state.sort, fields, context), [state.sort, fields, context]);
  const groups = useMemo(() => movedCut(tableGroups(bandWords(cut.groups, field, today), colorOf), { moved, keyOf, order, show }), [cut.groups, field, today, colorOf, moved, keyOf, order, show]);
  const columns = useMemo(() => boardColumns(groups, { type: resolved, field, state, context, today }), [groups, resolved, field, state, context, today]);
  const shown = columns.columns.reduce((sum, column) => sum + (column.hidden ? 0 : column.rows.length), 0);
  const list = field.field?.kind === "singleOption" ? definitionOf(field.field.list) : undefined;
  const name = useCallback((record: EntityRecord) => entityTitle(resolved, record), [resolved]);
  const allHidden = <WidgetEmpty title={copy.lists.board.allHidden(list ? list.title : field.label)} description={copy.lists.board.allHiddenBody} />;
  const note = columns.hidden > 0 ? words.hiddenColumns(columns.hidden) : undefined;
  const open = useMemo(() => opening({ view: cut.view, type }), [cut.view, type]);
  const cutBoard = useMemo<KanbanCut>(
    () => ({ more: words.columnMore, open, turns, footer: (nav) => <WidgetMore shown={shown} total={cut.matched} note={note} end={nav} /> }),
    [open, shown, cut.matched, note],
  );
  return (
    <EntityKanban
      type={resolved}
      field={field}
      context={context}
      columns={settledQuery(columns.columns)}
      rowLink={rowLink}
      name={name}
      move={moves.move}
      errorTitle={words.loadError}
      allHidden={allHidden}
      cards={cards}
      own={own}
      cut={cutBoard}
      lead={lead}
      done={done}
    />
  );
}

function RowsLoading({ show, narrow, banded }: { show: number; narrow: boolean; banded: boolean }) {
  const rows = Array.from({ length: show }, (_, at) => at);
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className="flex flex-col">
      {!narrow && <div className="h-table-head shadow-rule-under" />}
      {banded && <GroupBand />}
      {rows.map((row) => (
        <div key={row} className={cn("flex items-center gap-stacked-gap border-b px-card last:border-b-0", narrow ? "py-stacked-y" : "h-table-row")}>
          {narrow ? <SkeletonLines stacked className="flex-1" /> : <Skeleton className="h-loading-line w-loading-name max-w-full" />}
        </div>
      ))}
    </div>
  );
}

const show: WidgetPickOption<number> = { ...showOption(words.shown), useWords: useShowWords };

export default defineWidgetKind<ViewOptions>({
  slug: "savedView",
  icon: ListFilterIcon,
  words,
  width: 2,
  several: true,
  rank: 4,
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
    show,
  },
  useIcon: useViewIcon,
  Action: OpenView,
  Body: SavedViewBody,
});
