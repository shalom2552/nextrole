import { copy } from "@nextrole/shared";
import { ArrowUpRightIcon } from "lucide-react";
import { useState } from "react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { inputName } from "../components/native-input";
import { matchesName, PickerCommand, PickerEmpty, PickerError, PickerItemName, PickerList, PickerLoading, PickerRetry, pickerGroup, pickerItem } from "../components/picker/PickerMenu";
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
  const groups = query.data ?? [];
  const current = groups.find((group) => group.choices.some((choice) => choice.value === value));
  const item = pickerItem(touch);

  return (
    <PickerCommand filter={matchesName} defaultValue={current && itemValue(current, value)}>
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
        {groups.map((group) => {
          const { icon: Icon } = group;
          return (
            <CommandGroup
              key={group.key}
              heading={
                <span className="flex min-w-0 items-center gap-icon-label">
                  {Icon && <Icon aria-hidden className="size-icon shrink-0" />}
                  <span className="min-w-0 truncate">{group.heading}</span>
                </span>
              }
              className={pickerGroup}
            >
              {group.choices.map((choice) => {
                const checked = choice.value === value;
                const { icon: ChoiceIcon } = choice;
                return (
                  <CommandItem
                    key={itemValue(group, choice.value)}
                    value={itemValue(group, choice.value)}
                    keywords={[choice.label, group.heading]}
                    data-checked={checked}
                    aria-checked={checked}
                    onSelect={() => onPick(choice.value)}
                    className={item}
                  >
                    {ChoiceIcon && <ChoiceIcon aria-hidden className="size-icon opacity-menu-icon" />}
                    <PickerItemName name={choice.label} />
                  </CommandItem>
                );
              })}
              {group.choices.length === 0 && group.empty && (
                <CommandItem value={`${group.key}:empty`} keywords={[group.empty.label, group.heading]} onSelect={() => group.empty && onLeave(group.empty.to)} className={item}>
                  <ArrowUpRightIcon aria-hidden className="size-icon opacity-menu-icon" />
                  <span className="min-w-0 truncate text-muted-foreground">{group.empty.label}</span>
                </CommandItem>
              )}
            </CommandGroup>
          );
        })}
      </PickerList>
    </PickerCommand>
  );
}
