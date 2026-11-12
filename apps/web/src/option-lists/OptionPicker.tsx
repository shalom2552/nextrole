import type { OptionListDefinition } from "@jobtracker/shared";
import { Command as CommandPrimitive } from "cmdk";
import { ChevronDownIcon, PlusIcon, SlidersHorizontalIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Command, CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { nativeInput } from "../components/native-input";
import { ResponsiveDialog, useDialogStack } from "../components/ResponsiveDialog";
import { useAddOption, useOptionList } from "./api";
import { OptionListDialogView } from "./OptionListEditor";

interface PickerBase {
  definition: OptionListDefinition;
  label: string;
  // Shown while nothing is chosen.
  placeholder?: string;
  // A name typed that is not in the list can be added on the spot.
  create?: boolean;
  // A row under the options opens the list's editor.
  editList?: boolean;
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

// A box that names the chosen options, opening a menu with a search field on top, the options with a check on the
// chosen ones, and the typed name to add. Edited in place (`InlineField`), the box reads as its value (`index.css`).
export function OptionPicker(props: OptionPickerProps) {
  const { definition, label, placeholder = "Choose...", create: canAdd = true, editList = false, className } = props;
  const list = useOptionList(definition);
  const addOption = useAddOption(definition);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const stack = useDialogStack();
  const [search, setSearch] = useState("");

  const options = list.data ?? [];
  const selected = props.multiple ? props.value : props.value ? [props.value] : [];
  const names = options
    .filter((option) => selected.includes(option.id))
    .map((option) => option.name)
    .join(", ");
  const typed = search.trim();
  const canCreate = canAdd && typed !== "" && !options.some((option) => option.name.toLowerCase() === typed.toLowerCase());
  const item = definition.labels.singular.toLowerCase();
  const hint = canAdd ? `Search or create ${item}` : `Search ${definition.labels.plural.toLowerCase()}`;

  function choose(id: string) {
    if (props.multiple) {
      props.onChange(props.value.includes(id) ? props.value.filter((other) => other !== id) : [...props.value, id]);
      return;
    }
    props.onChange(id);
    setOpen(false);
  }

  // Inside a dialog, the editor is pushed on top of the form, which keeps its draft; elsewhere it opens in its own.
  function openEditor() {
    setOpen(false);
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
          <button
            type="button"
            role="combobox"
            data-slot="option-picker-trigger"
            aria-label={label}
            aria-expanded={open}
            title={names || undefined}
            className={cn(
              "flex h-picker w-full min-w-0 items-center justify-between gap-icon-label rounded-item border border-input bg-background px-picker-x text-left text-body outline-none transition-colors hover:border-rule-strong focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary-tint",
              className,
            )}
          >
            <span className={cn("min-w-0 truncate", !names && "text-faint")}>{names || placeholder}</span>
            <ChevronDownIcon className="size-picker-chevron shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          data-slot="option-picker"
          align="start"
          collisionPadding={pageGutter()}
          className="w-max max-w-[min(var(--spacing-picker-menu-max),var(--radix-popover-content-available-width))] min-w-[max(var(--spacing-picker-menu),var(--radix-popover-trigger-width))] gap-0 rounded-menu p-menu-pad ring-0"
        >
          <Command filter={matchesName} className="rounded-none! bg-transparent p-0">
            {/* The hint, unseen, sizes the field so the menu fits it whole. */}
            <div className="mb-menu-pad grid">
              <span aria-hidden className={cn(searchBox, "invisible whitespace-pre")}>
                {hint}
              </span>
              <CommandPrimitive.Input
                {...nativeInput.search}
                value={search}
                onValueChange={setSearch}
                placeholder={hint}
                className={cn(searchBox, "min-w-0 outline-none transition-colors placeholder:text-faint focus:border-primary focus:ring-3 focus:ring-primary-tint")}
              />
            </div>
            <CommandList className="max-h-picker-list scroll-py-0">
              {!canCreate && <CommandEmpty className="px-picker-item-x py-picker-x text-left text-menu-note text-faint">No matches</CommandEmpty>}
              {options.map((option) => (
                <CommandItem
                  key={option.id}
                  value={option.id}
                  keywords={[option.name]}
                  data-checked={selected.includes(option.id)}
                  onSelect={() => choose(option.id)}
                  className={pickerItem}
                >
                  <span className="min-w-0 truncate">{option.name}</span>
                </CommandItem>
              ))}
              {canCreate && (
                <CommandItem
                  forceMount
                  value="create"
                  onSelect={create}
                  disabled={addOption.isPending}
                  className={cn(pickerItem, "text-primary-ink data-selected:text-primary-ink")}
                >
                  <PlusIcon className="size-icon opacity-menu-icon" />
                  <span className="min-w-0 truncate">
                    Create {item} “{typed}”
                  </span>
                </CommandItem>
              )}
            </CommandList>
            {editList && (
              <>
                <div className="-mx-menu-pad my-menu-pad h-px bg-border" />
                <button
                  type="button"
                  onClick={openEditor}
                  className={cn(pickerItem, "flex w-full items-center text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted")}
                >
                  <SlidersHorizontalIcon className="size-icon opacity-menu-icon" />
                  <span className="min-w-0 truncate">Edit {definition.title}</span>
                </button>
              </>
            )}
          </Command>
        </PopoverContent>
      </Popover>
      {editList && !stack && (
        <ResponsiveDialog open={editing} onOpenChange={setEditing} title={definition.title}>
          <OptionListDialogView definition={definition} />
        </ResponsiveDialog>
      )}
    </>
  );
}

// Radix takes the gap kept from the screen's edge in pixels, so it is read from the page's own padding.
function pageGutter(): number {
  const root = getComputedStyle(document.documentElement);
  return (parseFloat(root.getPropertyValue("--spacing-page")) || 0) * (parseFloat(root.fontSize) || 0);
}

const searchBox = "col-start-1 row-start-1 h-picker rounded-item border border-input bg-background px-picker-x text-base md:text-body";
const pickerItem = "min-h-picker-item gap-icon-label rounded-item px-picker-item-x py-picker-item-y";
