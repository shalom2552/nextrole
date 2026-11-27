import { copy } from "@nextrole/shared";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRightIcon, SettingsIcon } from "lucide-react";
import type { ReactNode } from "react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { IconButton } from "../components/IconButton";
import { PickerCommand, PickerList, pickerGroup, pickerItem } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { cn } from "@/lib/utils";
import { SubViewHeader, SubViews } from "../lists/SubViews";
import { useOptionsSave } from "./api";
import { isPickOption, isQueryOption, savingChanges, type WidgetBodyProps, type WidgetOption, type WidgetOptionValues, type WidgetPickOption, type WidgetQueryOption } from "./kind";
import type { ShownWidget } from "./kinds";
import { WidgetChoiceList } from "./WidgetChoiceList";

interface WidgetOptionsMenuProps {
  shown: ShownWidget;
  parts: WidgetBodyProps;
  open: boolean;
  start?: string | undefined;
  onOpenChange: (open: boolean) => void;
}

const itemValue = (key: string, value: unknown) => `${key}:${String(value)}`;

const queryValue = (key: string) => `query:${key}`;

const listStart = "[cmdk-list]";

export function WidgetOptionsMenu({ shown: { widget, kind }, parts, open, start, onOpenChange }: WidgetOptionsMenuProps) {
  const { title, options } = parts;
  const save = savingChanges(widget.options, options, useOptionsSave(widget.id, copy.dashboard.editError));
  const navigate = useNavigate();
  const name = copy.dashboard.settings(title);
  const all: readonly [string, WidgetOption][] = Object.entries(kind.options);
  const picks = all.flatMap(([key, option]) => (isPickOption(option) ? [[key, option] as const] : []));
  const queries = all.flatMap(([key, option]) => (isQueryOption(option) ? [[key, option] as const] : []));
  const { Menu } = kind;

  function change(key: string, value: unknown) {
    void save({ [key]: value });
  }

  function leave(to: string) {
    onOpenChange(false);
    void navigate({ to });
  }

  return (
    <PickerSurface
      open={open}
      onOpenChange={onOpenChange}
      title={name}
      slot="widget-options"
      align="end"
      className="w-filter-menu"
      trigger={<IconButton label={name} icon={SettingsIcon} data-edge="end" />}
    >
      {(touch) =>
        Menu ? (
          <Menu {...parts} save={save} touch={touch} close={() => onOpenChange(false)} />
        ) : queries.length === 0 ? (
          <PickLists name={name} picks={picks} options={options} touch={touch} onPick={change} />
        ) : (
          <SubViews<string>
            touch={touch}
            initial={queries.some(([key]) => key === start) ? start : undefined}
            returnTo={listStart}
            list={(openView) => (
              <PickLists name={name} picks={picks} options={options} touch={touch} onPick={change} first={queries[0] && queryValue(queries[0][0])}>
                {queries.map(([key, option]) => (
                  <QueryItem key={key} name={key} option={option} value={options[key]} touch={touch} onOpen={() => openView(key)} />
                ))}
              </PickLists>
            )}
          >
            {(key, back) => {
              const option = queries.find(([one]) => one === key)?.[1];
              return (
                option && (
                  <>
                    <SubViewHeader title={option.title} onBack={back} />
                    <WidgetChoiceList
                      name={key}
                      option={option}
                      value={options[key]}
                      touch={touch}
                      onPick={(value) => {
                        back();
                        change(key, value);
                      }}
                      onLeave={leave}
                    />
                  </>
                )
              );
            }}
          </SubViews>
        )
      }
    </PickerSurface>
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
  return (
    <CommandGroup heading={option.label} className={pickerGroup}>
      <CommandItem value={queryValue(name)} keywords={[option.label]} onSelect={onOpen} className={pickerItem(touch)}>
        <span className={cn("min-w-0 flex-1 truncate", !chosen && "text-faint")}>{chosen?.label ?? option.title}</span>
        <ChevronRightIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
      </CommandItem>
    </CommandGroup>
  );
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
        const checked = choice.value === options[name];
        return (
          <CommandItem
            key={itemValue(name, choice.value)}
            value={itemValue(name, choice.value)}
            data-checked={checked}
            aria-checked={checked}
            onSelect={() => onPick(name, choice.value)}
            className={pickerItem(touch)}
          >
            <span className="min-w-0 truncate">{wordOf ? wordOf(choice.value) : choice.label}</span>
          </CommandItem>
        );
      })}
    </CommandGroup>
  );
}
