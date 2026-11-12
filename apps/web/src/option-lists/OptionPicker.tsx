import type { OptionListDefinition } from "@jobtracker/shared";
import { CheckIcon, ChevronsUpDownIcon, PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { ResponsiveDialog, useDialogStack } from "../components/ResponsiveDialog";
import { useAddOption, useOptionList } from "./api";
import { useOptionHex } from "./colors";
import { OptionBadge } from "./OptionBadge";
import { OptionListDialogView } from "./OptionListEditor";

interface PickerBase {
  definition: OptionListDefinition;
  label: string;
  // Shown while nothing is chosen.
  placeholder?: string;
  className?: string;
}

interface SinglePickerProps extends PickerBase {
  multiple?: false;
  value: string | null;
  onChange: (value: string | null) => void;
}

interface MultiPickerProps extends PickerBase {
  multiple: true;
  value: readonly string[];
  onChange: (value: string[]) => void;
}

export type OptionPickerProps = SinglePickerProps | MultiPickerProps;

// Options are found by name only; cmdk's default would also match the id each item is keyed by.
function matchesName(_value: string, search: string, keywords?: string[]): number {
  const term = search.trim().toLowerCase();
  return keywords?.some((keyword) => keyword.toLowerCase().includes(term)) ? 1 : 0;
}

export function OptionPicker(props: OptionPickerProps) {
  const { definition, label, placeholder = "Choose...", className } = props;
  const list = useOptionList(definition);
  const addOption = useAddOption(definition);
  const hexOf = useOptionHex(definition);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const stack = useDialogStack();
  const [search, setSearch] = useState("");

  const options = list.data ?? [];
  const selected = props.multiple ? props.value : props.value ? [props.value] : [];
  const chosen = options.filter((option) => selected.includes(option.id));
  const typed = search.trim();
  const canCreate = typed !== "" && !options.some((option) => option.name.toLowerCase() === typed.toLowerCase());
  const plural = definition.labels.plural.toLowerCase();

  function choose(id: string) {
    if (props.multiple) {
      props.onChange(props.value.includes(id) ? props.value.filter((other) => other !== id) : [...props.value, id]);
      return;
    }
    props.onChange(id);
    setOpen(false);
  }

  // Inside a dialog, the editor is pushed on top of the form, which keeps its draft; elsewhere it opens in its own.
  function editList() {
    if (stack) stack.push({ title: definition.title, content: <OptionListDialogView definition={definition} /> });
    else setEditing(true);
  }

  async function create() {
    try {
      const { data } = await addOption.mutateAsync(typed);
      setSearch("");
      choose(data.id);
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : "Could not add it.");
    }
  }

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setSearch("");
        }}
      >
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-label={label}
            aria-expanded={open}
            className={cn("h-auto min-h-picker w-full justify-between gap-icon-label py-picker-y text-body", className)}
          >
            <span className="flex min-w-0 flex-wrap gap-chips">
              {chosen.length === 0 && <span className="text-muted-foreground">{placeholder}</span>}
              {chosen.map((option) => (
                <OptionBadge key={option.id} name={option.name} hex={hexOf(option.color)} />
              ))}
            </span>
            <ChevronsUpDownIcon className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) min-w-picker-menu p-0" align="start">
          <Command filter={matchesName}>
            <CommandInput placeholder={`Search ${plural}`} value={search} onValueChange={setSearch} />
            <CommandList>
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem key={option.id} value={option.id} keywords={[option.name]} onSelect={() => choose(option.id)}>
                    <CheckIcon className={cn(!selected.includes(option.id) && "invisible")} />
                    <OptionBadge name={option.name} hex={hexOf(option.color)} />
                  </CommandItem>
                ))}
              </CommandGroup>
              {canCreate && (
                <CommandGroup forceMount>
                  <CommandItem value="create" onSelect={create} disabled={addOption.isPending}>
                    <PlusIcon />
                    Create "{typed}"
                  </CommandItem>
                </CommandGroup>
              )}
              <CommandSeparator alwaysRender />
              <CommandGroup forceMount>
                <CommandItem
                  value="edit-list"
                  onSelect={() => {
                    setOpen(false);
                    editList();
                  }}
                >
                  <PencilIcon />
                  Edit {definition.title}...
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {!stack && (
        <ResponsiveDialog open={editing} onOpenChange={setEditing} title={definition.title}>
          <OptionListDialogView definition={definition} />
        </ResponsiveDialog>
      )}
    </>
  );
}
