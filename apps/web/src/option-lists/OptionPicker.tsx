import type { Option, OptionListDefinition } from "@jobtracker/shared";
import { Command as CommandPrimitive } from "cmdk";
import { ChevronDownIcon, PlusIcon, SlidersHorizontalIcon } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, useState } from "react";
import { toast } from "sonner";
import { Command, CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { ResponsiveDialog, useDialogStack } from "../components/ResponsiveDialog";
import { useBelow } from "../hooks/use-below";
import { useAddOption, useOptionList } from "./api";
import { OptionListDialogView } from "./OptionListEditor";

interface PickerBase {
  definition: OptionListDefinition;
  label: string;
  placeholder?: string;
  id?: string;
  describedBy?: string;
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

type OptionPickerProps = SinglePickerProps | MultiPickerProps;

// Options are found by name only; cmdk's default would also match the id each item is keyed by.
function matchesName(_value: string, search: string, keywords?: string[]): number {
  const term = search.trim().toLowerCase();
  return keywords?.some((keyword) => keyword.toLowerCase().includes(term)) ? 1 : 0;
}

export function OptionPicker(props: OptionPickerProps) {
  const { definition, label, placeholder = `Set ${props.label.toLowerCase()}`, id, describedBy, className } = props;
  const list = useOptionList(definition);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const stack = useDialogStack();
  const mobile = useBelow("md");
  // Inside a dialog the menu stays a popover: a sheet would stack a second overlay on the first.
  const sheet = mobile && !stack;

  const options = list.data ?? [];
  const selected = props.multiple ? props.value : props.value ? [props.value] : [];
  const names = options
    .filter((option) => selected.includes(option.id))
    .map((option) => option.name)
    .join(", ");

  const menu = (inSheet: boolean) => <PickerMenu {...props} options={options} touch={mobile} close={() => setOpen(false)} onEdit={inSheet ? undefined : openEditor} />;

  // Inside a dialog, the editor is pushed on top of the form, which keeps its draft; elsewhere it opens in its own.
  function openEditor() {
    setOpen(false);
    if (stack) stack.push({ title: definition.title, content: <OptionListDialogView definition={definition} /> });
    else setEditing(true);
  }

  const trigger = (
    <button
      type="button"
      onClick={sheet ? () => setOpen(true) : undefined}
      role="combobox"
      data-slot="option-picker-trigger"
      id={id}
      aria-label={label}
      aria-describedby={describedBy}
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
  );

  return (
    <>
      {sheet ? (
        <>
          {trigger}
          <ResponsiveDialog open={open} onOpenChange={setOpen} title={label}>
            <div className="flex min-h-0 flex-1 flex-col p-menu-pad">{menu(true)}</div>
          </ResponsiveDialog>
        </>
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent
            data-slot="option-picker"
            align="start"
            collisionPadding={pageGutter()}
            className="w-[clamp(var(--spacing-picker-menu),var(--radix-popover-trigger-width),var(--spacing-picker-menu-max))] max-w-(--radix-popover-content-available-width) max-h-(--radix-popover-content-available-height) gap-0 rounded-menu p-menu-pad ring-0"
          >
            {menu(false)}
          </PopoverContent>
        </Popover>
      )}
      {!stack && !sheet && (
        <ResponsiveDialog open={editing} onOpenChange={setEditing} title={definition.title}>
          <OptionListDialogView definition={definition} />
        </ResponsiveDialog>
      )}
    </>
  );
}

type PickerMenuProps = OptionPickerProps & {
  options: Option[];
  touch: boolean;
  close: () => void;
  // Absent in the phone's sheet, which is its own dialog and so pushes the editor onto its own stack.
  onEdit?: () => void;
};

function PickerMenu(props: PickerMenuProps) {
  const { definition, label, options, touch, close, onEdit } = props;
  const addOption = useAddOption(definition);
  const stack = useDialogStack();
  const [search, setSearch] = useState("");
  const item = cn(pickerItem, touch && "min-h-picker-item-phone");

  const selected = props.multiple ? props.value : props.value ? [props.value] : [];
  const typed = search.trim();
  const searchable = options.length > searchFrom;
  const canCreate = searchable && typed !== "" && !options.some((option) => option.name.toLowerCase() === typed.toLowerCase());

  function choose(id: string | null) {
    if (props.multiple) {
      if (id === null) return;
      props.onChange(props.value.includes(id) ? props.value.filter((other) => other !== id) : [...props.value, id]);
      return;
    }
    props.onChange(id);
    close();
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

  // LineInput always prevents Enter and cmdk skips prevented keys, so cmdk never sees it. Preventing it here also keeps
  // LineInput from submitting a form around the picker.
  function pickActive(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    event.currentTarget.closest("[cmdk-root]")?.querySelector<HTMLElement>('[cmdk-item][aria-selected="true"]')?.click();
  }

  function edit() {
    if (onEdit) onEdit();
    else stack?.push({ title: definition.title, content: <OptionListDialogView definition={definition} /> });
  }

  return (
    <Command filter={matchesName} className="min-h-0 rounded-none! bg-transparent p-0">
      {searchable && (
        <CommandPrimitive.Input asChild value={search} onValueChange={setSearch}>
          <LineInput
            {...nativeInput.search}
            name={inputName(definition.slug, "search")}
            aria-label={`Search ${label}`}
            placeholder="Search or create"
            onKeyDown={pickActive}
            style={{ "--line-box": touch ? "var(--spacing-picker-item-phone)" : "var(--spacing-picker)" } as CSSProperties}
            className={cn("shrink-0 md:text-body", touch ? "m-menu-pad w-auto" : "mb-menu-pad")}
          />
        </CommandPrimitive.Input>
      )}
      <CommandList className={cn("min-h-0 scroll-py-0", !touch && "max-h-picker-list")}>
        {searchable && !canCreate && <CommandEmpty className="px-picker-item-x py-picker-x text-left text-menu-note text-faint">No matches</CommandEmpty>}
        {!props.multiple && search === "" && (
          <CommandItem value="none" data-checked={props.value === null} onSelect={() => choose(null)} className={item}>
            <span className="min-w-0 truncate text-faint">None</span>
          </CommandItem>
        )}
        {options.map((option) => (
          <CommandItem
            key={option.id}
            value={option.id}
            keywords={[option.name]}
            data-checked={selected.includes(option.id)}
            onSelect={() => choose(option.id)}
            className={item}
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
            className={cn(item, "text-primary-ink data-selected:text-primary-ink")}
          >
            <PlusIcon className="size-icon opacity-menu-icon" />
            <span className="min-w-0 truncate">Create “{typed}”</span>
          </CommandItem>
        )}
      </CommandList>
      <div className="-mx-menu-pad my-menu-pad h-px bg-border" />
      <button
        type="button"
        onClick={edit}
        className={cn(item, "flex w-full items-center text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted")}
      >
        <SlidersHorizontalIcon className="size-icon opacity-menu-icon" />
        <span className="min-w-0 truncate">Edit list</span>
      </button>
    </Command>
  );
}

// Radix takes the gap kept from the screen's edge in pixels, so it is read from the page's own padding.
function pageGutter(): number {
  const root = getComputedStyle(document.documentElement);
  return (parseFloat(root.getPropertyValue("--spacing-page")) || 0) * (parseFloat(root.fontSize) || 0);
}

const searchFrom = 6;
const pickerItem = "min-h-picker-item gap-icon-label rounded-item px-picker-item-x py-picker-item-y";
