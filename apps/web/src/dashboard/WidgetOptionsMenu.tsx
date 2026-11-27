import { copy } from "@nextrole/shared";
import { useNavigate } from "@tanstack/react-router";
import { SettingsIcon } from "lucide-react";
import { useId } from "react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { IconButton } from "../components/IconButton";
import { MenuRule, PickerCommand, PickerList, pickerGroup, pickerItem } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { PickerTrigger } from "../components/picker/PickerTrigger";
import { SubViewHeader, SubViews, subViewRow } from "../lists/SubViews";
import { useOptionsSave } from "./api";
import { isPickOption, isQueryOption, type WidgetBodyProps, type WidgetOption, type WidgetPickOption, type WidgetQueryOption } from "./kind";
import type { ShownWidget } from "./kinds";
import { WidgetChoiceList } from "./WidgetChoiceList";

interface WidgetOptionsMenuProps {
  shown: ShownWidget;
  parts: WidgetBodyProps;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const itemValue = (key: string, value: unknown) => `${key}:${String(value)}`;

export function WidgetOptionsMenu({ shown: { widget, kind }, parts, open, onOpenChange }: WidgetOptionsMenuProps) {
  const save = useOptionsSave(widget.id, copy.dashboard.editError);
  const navigate = useNavigate();
  const { title, options } = parts;
  const name = copy.dashboard.settings(title);
  const all: readonly [string, WidgetOption][] = Object.entries(kind.options);
  const picks = all.flatMap(([key, option]) => (isPickOption(option) ? [[key, option] as const] : []));
  const queries = all.flatMap(([key, option]) => (isQueryOption(option) ? [[key, option] as const] : []));
  const { Menu } = kind;

  function change(key: string, value: unknown) {
    if (widget.options[key] !== value) void save({ [key]: value });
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
            list={(openView) => (
              <>
                <div className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-picker-x gap-y-buttons px-picker-item-x">
                  {queries.map(([key, option]) => (
                    <QueryRow key={key} option={option} value={options[key]} onOpen={() => openView(key)} {...subViewRow(key)} />
                  ))}
                </div>
                {picks.length > 0 && (
                  <>
                    <MenuRule />
                    <PickLists name={name} picks={picks} options={options} touch={touch} onPick={change} />
                  </>
                )}
              </>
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

interface QueryRowProps {
  option: WidgetQueryOption<unknown>;
  value: unknown;
  onOpen: () => void;
}

function QueryRow({ option, value, onOpen, ...row }: QueryRowProps) {
  const query = option.useChoices();
  const chosen = query.data?.flatMap((group) => group.choices).find((choice) => choice.value === value);
  const id = useId();
  return (
    <>
      <span id={`${id}-label`} className="text-field-label text-faint">
        {option.label}
      </span>
      <PickerTrigger
        {...row}
        id={id}
        aria-labelledby={`${id}-label ${id}`}
        text={chosen?.label}
        placeholder={option.title}
        loading={query.data === undefined && !query.error}
        onClick={onOpen}
      />
    </>
  );
}

interface PickListsProps {
  name: string;
  picks: readonly (readonly [string, WidgetPickOption<unknown>])[];
  options: Readonly<Record<string, unknown>>;
  touch: boolean;
  onPick: (key: string, value: unknown) => void;
}

function PickLists({ name, picks, options, touch, onPick }: PickListsProps) {
  const [first] = picks;
  return (
    <PickerCommand defaultValue={first && itemValue(first[0], options[first[0]])}>
      <PickerList label={name} touch={touch}>
        {picks.map(([key, option]) => (
          <CommandGroup key={key} heading={option.label} className={pickerGroup}>
            {option.choices.map((choice) => {
              const checked = choice.value === options[key];
              return (
                <CommandItem
                  key={itemValue(key, choice.value)}
                  value={itemValue(key, choice.value)}
                  data-checked={checked}
                  aria-checked={checked}
                  onSelect={() => onPick(key, choice.value)}
                  className={pickerItem(touch)}
                >
                  <span className="min-w-0 truncate">{choice.label}</span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        ))}
      </PickerList>
    </PickerCommand>
  );
}
