import { copy } from "@nextrole/shared";
import { SettingsIcon } from "lucide-react";
import type { ReactNode } from "react";
import { CommandGroup } from "@/components/ui/command";
import { IconButton } from "../components/IconButton";
import { PickerChoiceItem, PickerCommand, PickerItemName, PickerList, pickerGroup } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { useDialogStack } from "../components/ResponsiveDialog";
import { isPickOption, isQueryOption, isWindowOption, type WidgetBodyProps, type WidgetOption, type WidgetOptionValues, type WidgetPickOption, type WidgetQueryOption } from "./kind";
import type { ShownWidget } from "./kinds";
import { SubViewItem } from "../lists/SubViews";
import type { WindowPick } from "./WidgetFrame";
import { WidgetPicker } from "./WidgetPicker";

interface WidgetOptionsMenuProps {
  shown: ShownWidget;
  parts: WidgetBodyProps;
  pick: WindowPick;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const itemValue = (key: string, value: unknown) => `${key}:${String(value)}`;

const queryValue = (key: string) => `query:${key}`;

export function WidgetOptionsMenu({ shown, parts, pick, open, onOpenChange }: WidgetOptionsMenuProps) {
  const name = copy.dashboard.settings(parts.title);
  return (
    <PickerSurface
      open={open}
      onOpenChange={onOpenChange}
      title={name}
      slot="widget-options"
      align="end"
      className="w-filter-menu"
      afterClose={pick.afterClose}
      trigger={<IconButton label={name} icon={SettingsIcon} />}
    >
      {(inSheet) => <OptionsBody shown={shown} parts={parts} pick={pick} inSheet={inSheet} close={() => onOpenChange(false)} />}
    </PickerSurface>
  );
}

interface OptionsBodyProps {
  shown: ShownWidget;
  parts: WidgetBodyProps;
  pick: WindowPick;
  inSheet: boolean;
  close: () => void;
}

function OptionsBody({ shown: { kind }, parts, pick, inSheet, close }: OptionsBodyProps) {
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
      content: (
        <WidgetPicker
          name={key}
          option={option}
          value={options[key]}
          onPick={(value, made) => {
            pick.hold(key, value, made);
            close();
          }}
          onLeave={(to) => {
            close();
            pick.leave(to);
          }}
        />
      ),
    });
  }

  return Menu ? (
    <Menu {...parts} save={save} touch={inSheet} close={close} openOption={openOption} />
  ) : (
    <PickLists name={name} picks={picks} options={options} touch={inSheet} onPick={change} first={queries[0] && queryValue(queries[0][0])}>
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
  children?: ReactNode;
}

function PickLists({ name, picks, options, touch, onPick, first, children }: PickListsProps) {
  const [pick] = picks;
  return (
    <PickerCommand defaultValue={first ?? (pick && itemValue(pick[0], options[pick[0]]))}>
      <PickerList label={name} touch={touch}>
        {children}
        {picks.map(([key, option]) => (
          <PickGroup key={key} name={key} option={option} options={options} touch={touch} onPick={onPick} />
        ))}
      </PickerList>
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

function PickGroup({ name, option, options, touch, onPick }: PickGroupProps) {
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
