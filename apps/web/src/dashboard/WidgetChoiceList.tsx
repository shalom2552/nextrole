import { copy } from "@nextrole/shared";
import { useCommandState } from "cmdk";
import { ArrowUpRightIcon } from "lucide-react";
import { useState } from "react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { inputName } from "../components/native-input";
import { matchesName, PickerChoiceItem, PickerCommand, PickerEmpty, PickerError, PickerLead, PickerList, PickerLoading, PickerRetry, pickerGroup, pickerItem } from "../components/picker/PickerMenu";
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

  return (
    <PickerCommand filter={matchesName} value={active ?? (current ? itemValue(current, value) : "")} onValueChange={setActive}>
      <PickerSearch value={search} onValueChange={setSearch} name={inputName("widget-choices", name)} label={option.search} placeholder={copy.common.search} />
      <PickerList label={option.title} touch={touch}>
        {query.error ? (
          <>
            <PickerError error={query.error} fallback={option.loadError} />
            <PickerRetry touch={touch} onRetry={() => void query.refetch()} />
          </>
        ) : (
          query.data === undefined && <PickerLoading label={copy.common.loading} />
        )}
        {query.data && <PickerEmpty />}
        {query.data && <NoMatchLeaves groups={groups} touch={touch} onLeave={onLeave} />}
        {groups.map((group) => (
          <CommandGroup key={group.key} heading={group.heading} className={pickerGroup}>
            {group.choices.map((choice) => {
              const { icon: ChoiceIcon } = choice;
              return (
                <PickerChoiceItem
                  key={itemValue(group, choice.value)}
                  value={itemValue(group, choice.value)}
                  keywords={[choice.label, group.heading]}
                  checked={choice.value === value}
                  lead={iconSlot && <PickerLead>{ChoiceIcon && <ChoiceIcon className="size-icon opacity-menu-icon" />}</PickerLead>}
                  name={choice.label}
                  touch={touch}
                  onSelect={() => onPick(choice.value)}
                />
              );
            })}
            {group.choices.length === 0 && group.empty && <LeaveItem group={group} touch={touch} onLeave={onLeave} />}
          </CommandGroup>
        ))}
      </PickerList>
    </PickerCommand>
  );
}

interface LeaveItemProps {
  group: WidgetChoiceGroup<unknown>;
  forced?: boolean;
  touch: boolean;
  onLeave: (to: string) => void;
}

function LeaveItem({ group, forced = false, touch, onLeave }: LeaveItemProps) {
  const { empty } = group;
  if (!empty) return null;
  return (
    <CommandItem
      forceMount={forced}
      value={`${group.key}:${forced ? "leave" : "empty"}`}
      keywords={[empty.label, group.heading]}
      onSelect={() => onLeave(empty.to)}
      className={pickerItem(touch)}
    >
      <ArrowUpRightIcon aria-hidden className="size-icon opacity-menu-icon" />
      <span className="min-w-0 truncate text-muted-foreground">{empty.label}</span>
    </CommandItem>
  );
}

function NoMatchLeaves({ groups, touch, onLeave }: { groups: readonly WidgetChoiceGroup<unknown>[]; touch: boolean; onLeave: (to: string) => void }) {
  const none = useCommandState((state) => state.filtered.count === 0);
  if (!none) return null;
  return groups.map((group) => <LeaveItem key={group.key} group={group} forced touch={touch} onLeave={onLeave} />);
}
