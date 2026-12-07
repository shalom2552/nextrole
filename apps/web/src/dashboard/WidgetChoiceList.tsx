import { copy } from "@nextrole/shared";
import { ArrowUpRightIcon } from "lucide-react";
import { useState } from "react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { inputName } from "../components/native-input";
import { matchesName, PickerChoiceItem, PickerCommand, PickerEmpty, PickerError, PickerList, PickerLoading, PickerRetry, pickerGroup, pickerItem } from "../components/picker/PickerMenu";
import { PickerSearch } from "../components/picker/PickerSearch";
import type { WidgetChoiceGroup, WidgetQueryOption } from "./kind";

interface WidgetChoiceListProps {
  name: string;
  option: WidgetQueryOption<unknown>;
  value: unknown;
  touch: boolean;
  onPick: (value: unknown) => void;
  onLeave: (to: string) => void;
}

const itemValue = (group: WidgetChoiceGroup<unknown>, value: unknown) => `${group.key}:${String(value)}`;

export function WidgetChoiceList({ name, option, value, touch, onPick, onLeave }: WidgetChoiceListProps) {
  const query = option.useChoices();
  const [search, setSearch] = useState("");
  const [active, setActive] = useState<string>();
  const groups = query.data ?? [];
  const current = groups.find((group) => group.choices.some((choice) => choice.value === value));
  const iconSlot = groups.some((group) => group.choices.some((choice) => choice.icon));
  const matches = (group: WidgetChoiceGroup<unknown>, label: string) => matchesName("", search, [label, group.heading]) > 0;
  const shown = groups.map((group) => ({
    group,
    choices: group.choices.filter((choice) => matches(group, choice.label)),
    leave: group.choices.length === 0 && group.empty !== undefined && matches(group, group.empty.label),
  }));
  const none = !shown.some(({ choices, leave }) => choices.length > 0 || leave);

  return (
    <PickerCommand shouldFilter={false} value={active ?? (current ? itemValue(current, value) : "")} onValueChange={setActive}>
      <PickerSearch value={search} onValueChange={setSearch} name={inputName("widget-choices", name)} label={option.search} placeholder={copy.common.search} />
      <PickerList label={option.title} touch={touch}>
        {query.error ? (
          <>
            <PickerError error={query.error} title={option.loadError} />
            <PickerRetry touch={touch} onRetry={() => void query.refetch()} />
          </>
        ) : (
          query.data === undefined && <PickerLoading label={copy.common.loading} />
        )}
        {query.data && <PickerEmpty />}
        {shown.map(
          ({ group, choices, leave }) =>
            (none ? group.empty !== undefined : choices.length > 0 || leave) && (
              <CommandGroup key={group.key} forceMount={none} heading={group.heading} className={pickerGroup}>
                {choices.map((choice) => {
                  const { icon: ChoiceIcon } = choice;
                  return (
                    <PickerChoiceItem
                      key={itemValue(group, choice.value)}
                      value={itemValue(group, choice.value)}
                      checked={choice.value === value}
                      lead={iconSlot ? ChoiceIcon ? <ChoiceIcon className="size-icon opacity-menu-icon" /> : null : undefined}
                      name={choice.label}
                      touch={touch}
                      onSelect={() => onPick(choice.value)}
                    />
                  );
                })}
                {(none || leave) && <LeaveItem group={group} touch={touch} onLeave={onLeave} />}
              </CommandGroup>
            ),
        )}
      </PickerList>
    </PickerCommand>
  );
}

interface LeaveItemProps {
  group: WidgetChoiceGroup<unknown>;
  touch: boolean;
  onLeave: (to: string) => void;
}

function LeaveItem({ group, touch, onLeave }: LeaveItemProps) {
  const { empty } = group;
  if (!empty) return null;
  return (
    <CommandItem value={`${group.key}:leave`} onSelect={() => onLeave(empty.to)} className={pickerItem(touch)}>
      <ArrowUpRightIcon aria-hidden className="size-icon opacity-menu-icon" />
      <span className="min-w-0 truncate text-muted-foreground">{empty.label}</span>
    </CommandItem>
  );
}
