import { copy, type Width, widthChoices } from "@nextrole/shared";
import { Columns2Icon, Columns3Icon, SettingsIcon, SquareIcon, Trash2Icon } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { Switch } from "@/components/ui/switch";
import { IconButton } from "../components/IconButton";
import { PickerChoiceItem, PickerCommand, PickerFooterAction, PickerItemName, PickerList, pickerGroup, pickerItem } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { useDialogStack } from "../components/ResponsiveDialog";
import type { CardMenu } from "./board/WidgetCard";
import { isPickOption, isQueryOption, isWindowOption, type WidgetBodyProps, type WidgetOption, type WidgetOptionValues, type WidgetPickOption, type WidgetQueryOption } from "./kind";
import type { ShownWidget } from "./kinds";
import { SubViewItem } from "../lists/SubViews";
import type { WindowPick } from "./WidgetFrame";
import { WidgetPicker } from "./WidgetPicker";

export interface HideEmpty {
  on: boolean;
  set: (on: boolean) => void;
}

interface WidgetOptionsMenuProps {
  shown: ShownWidget;
  parts: WidgetBodyProps;
  pick: WindowPick;
  card: CardMenu;
  hideEmpty: HideEmpty | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const words = copy.dashboard.edit;

const widthIcons = { 1: SquareIcon, 2: Columns2Icon, 3: Columns3Icon };

const itemValue = (key: string, value: unknown) => `${key}:${String(value)}`;

const queryValue = (key: string) => `query:${key}`;

export function WidgetOptionsMenu({ shown, parts, pick, card, hideEmpty, open, onOpenChange }: WidgetOptionsMenuProps) {
  const name = copy.dashboard.settings(parts.title);
  const removing = useRef(false);
  const close = () => onOpenChange(false);
  return (
    <PickerSurface
      open={open}
      onOpenChange={onOpenChange}
      title={name}
      slot="widget-options"
      align="end"
      className="w-filter-menu"
      afterClose={() => {
        pick.afterClose();
        if (!removing.current) return;
        removing.current = false;
        card.remove();
      }}
      trigger={<IconButton label={name} icon={SettingsIcon} data-edit-control="options" />}
    >
      {(inSheet) => (
        <OptionsBody
          shown={shown}
          parts={parts}
          pick={pick}
          inSheet={inSheet}
          close={close}
          cardItems={<CardItems card={card} hideEmpty={hideEmpty} touch={inSheet} />}
          cardFooter={
            <PickerFooterAction
              label={words.removeWidget}
              icon={Trash2Icon}
              touch={inSheet}
              destructive
              onSelect={() => {
                removing.current = true;
                close();
              }}
            />
          }
        />
      )}
    </PickerSurface>
  );
}

function CardItems({ card, hideEmpty, touch }: { card: CardMenu; hideEmpty: HideEmpty | undefined; touch: boolean }) {
  return (
    <>
      {card.columns > 1 && (
        <CommandGroup heading={words.width} className={pickerGroup}>
          {widthChoices.slice(0, card.columns).map((width: Width) => {
            const Icon = widthIcons[width];
            return (
              <PickerChoiceItem
                key={width}
                value={`width:${width}`}
                checked={width === card.width}
                lead={<Icon className="size-icon opacity-menu-icon" />}
                name={words.widths[width]}
                touch={touch}
                onSelect={() => card.setWidth(width)}
              />
            );
          })}
        </CommandGroup>
      )}
      {hideEmpty && (
        <CommandGroup className={pickerGroup}>
          <CommandItem value="hideEmpty" aria-checked={hideEmpty.on} onSelect={() => hideEmpty.set(!hideEmpty.on)} className={pickerItem(touch)}>
            <PickerItemName name={words.hideEmpty} />
            <Switch checked={hideEmpty.on} tabIndex={-1} aria-hidden className="pointer-events-none ml-auto" />
          </CommandItem>
        </CommandGroup>
      )}
    </>
  );
}

interface OptionsBodyProps {
  shown: ShownWidget;
  parts: WidgetBodyProps;
  pick: WindowPick;
  inSheet: boolean;
  close: () => void;
  cardItems: ReactNode;
  cardFooter: ReactNode;
}

function OptionsBody({ shown: { kind }, parts, pick, inSheet, close, cardItems, cardFooter }: OptionsBodyProps) {
  const { title, options, save, openMenu } = parts;
  const stack = useDialogStack();
  const name = copy.dashboard.settings(title);
  const all: readonly [string, WidgetOption][] = Object.entries(kind.options);
  const picks = all.flatMap(([key, option]) => (isPickOption(option) ? [[key, option] as const] : []));
  const queries = all.flatMap(([key, option]) => (isQueryOption(option) ? [[key, option] as const] : []));
  const { Menu } = kind;

  function change(key: string, value: unknown) {
    void save({ [key]: value });
  }

  function openOption(key: string) {
    const option = all.find(([one]) => one === key)?.[1];
    if (!inSheet || !stack || !option || !isWindowOption(option)) {
      close();
      openMenu(key);
      return;
    }
    stack.push({
      title: option.title,
      content: <WidgetPicker name={key} option={option} value={options[key]} {...pick.picker(key, close)} />,
    });
  }

  return Menu ? (
    <Menu {...parts} save={save} touch={inSheet} close={close} openOption={openOption} cardItems={cardItems} cardFooter={cardFooter} />
  ) : (
    <PickLists name={name} picks={picks} options={options} touch={inSheet} onPick={change} first={queries[0] && queryValue(queries[0][0])} after={cardItems} footer={cardFooter}>
      {queries.map(([key, option]) => (
        <QueryItem key={key} name={key} option={option} value={options[key]} touch={inSheet} onOpen={() => openOption(key)} />
      ))}
    </PickLists>
  );
}

interface QueryItemProps {
  name: string;
  option: WidgetQueryOption<unknown>;
  value: unknown;
  touch: boolean;
  onOpen: () => void;
}

function QueryItem({ name, option, value, touch, onOpen }: QueryItemProps) {
  const query = option.useChoices();
  const chosen = query.data?.flatMap((group) => group.choices).find((choice) => choice.value === value);
  const ChoiceIcon = chosen?.icon;
  const shown = chosen ? (
    <>
      {ChoiceIcon && <ChoiceIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />}
      <PickerItemName name={chosen.label} />
    </>
  ) : (
    query.data && <NoChoice value={value} />
  );
  return <SubViewItem id={queryValue(name)} label={option.label} keywords={[option.label]} value={shown || undefined} touch={touch} onOpen={onOpen} />;
}

export function NoChoice({ value }: { value: unknown }) {
  return <span className="text-faint">{value == null ? copy.common.none : copy.records.page.notFoundTitle}</span>;
}

interface PickListsProps {
  name: string;
  picks: readonly (readonly [string, WidgetPickOption<unknown>])[];
  options: Readonly<Record<string, unknown>>;
  touch: boolean;
  onPick: (key: string, value: unknown) => void;
  first?: string | undefined;
  after: ReactNode;
  footer: ReactNode;
  children?: ReactNode;
}

function PickLists({ name, picks, options, touch, onPick, first, after, footer, children }: PickListsProps) {
  const [pick] = picks;
  return (
    <PickerCommand defaultValue={first ?? (pick && itemValue(pick[0], options[pick[0]]))}>
      <PickerList label={name} touch={touch}>
        {children}
        {picks.map(([key, option]) => (
          <PickGroup key={key} name={key} option={option} options={options} touch={touch} onPick={onPick} />
        ))}
        {after}
      </PickerList>
      {footer}
    </PickerCommand>
  );
}

interface PickGroupProps {
  name: string;
  option: WidgetPickOption<unknown>;
  options: WidgetOptionValues;
  touch: boolean;
  onPick: (key: string, value: unknown) => void;
}

const noWords = () => undefined;

export function PickGroup({ name, option, options, touch, onPick }: PickGroupProps) {
  const useWords = option.useWords ?? noWords;
  const wordOf = useWords(options);
  return (
    <CommandGroup heading={option.label} className={pickerGroup}>
      {option.choices.map((choice) => {
        return (
          <PickerChoiceItem
            key={itemValue(name, choice.value)}
            value={itemValue(name, choice.value)}
            checked={choice.value === options[name]}
            name={wordOf ? wordOf(choice.value) : choice.label}
            touch={touch}
            onSelect={() => onPick(name, choice.value)}
          />
        );
      })}
    </CommandGroup>
  );
}
