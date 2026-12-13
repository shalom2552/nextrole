import { applicationStageField, applicationType, type EntityRecord, type FieldDefinition, type ResolvedEntityType, type ResolvedField, copy } from "@nextrole/shared";
import { KanbanIcon, type LucideIcon, PencilLineIcon } from "lucide-react";
import { useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { inputName } from "../../components/native-input";
import { matchesName, PickerCommand, PickerEmpty, PickerList, pickerItem } from "../../components/picker/PickerMenu";
import { PickerSearch } from "../../components/picker/PickerSearch";
import { PickerSurface, pickerStart } from "../../components/picker/PickerSurface";
import { useBulkUpdateEntities } from "../../entities/api";
import { useListDefinition } from "../../option-lists/api";
import { OptionPickerMenu } from "../../option-lists/OptionPicker";
import { showErrorToast } from "../../undo/undo";
import { searchPast } from "../filter-editors/filter-change";
import { SubViewHeader, SubViews } from "../SubViews";
import { BulkButton, useBulkSurface } from "./BulkBar";
import type { BulkAction, BulkActionProps } from "./registry";

type OptionField = ResolvedField & Extract<FieldDefinition, { kind: "singleOption" }>;

const optionFields = (type: ResolvedEntityType) => type.fields.filter((field): field is OptionField => field.kind === "singleOption");

function sharedValue(records: readonly EntityRecord[], key: string): string | null | undefined {
  const values = new Set(records.map((record) => record.values[key] ?? null));
  const [only] = values;
  return values.size === 1 && (only === null || typeof only === "string") ? only : undefined;
}

function useSetOption({ type, records, done }: BulkActionProps) {
  const update = useBulkUpdateEntities(type, "changed");
  return async (field: OptionField, value: string | null) => {
    try {
      await update.mutateAsync({ ids: records.map((record) => record.id), values: { [field.key]: value } });
      done();
    } catch (error) {
      showErrorToast(error, copy.lists.bulk.changeError(records.length, type.labels));
    }
  };
}

interface OneFieldProps extends BulkActionProps {
  field: OptionField;
  label: string;
  icon: LucideIcon;
}

function OneField({ field, label, icon, ...props }: OneFieldProps) {
  const definition = useListDefinition(field.list);
  const set = useSetOption(props);
  const { open, onOpenChange, opener } = useBulkSurface(props.launch, <BulkButton label={label} icon={icon} />);
  return (
    opener && (
      <PickerSurface open={open} onOpenChange={onOpenChange} title={field.label} slot="option-picker" {...opener}>
        {(touch) => (
          <OptionPickerMenu
            definition={definition}
            label={field.label}
            pickOnly
            required={field.required}
            value={sharedValue(props.records, field.key)}
            onChange={(value) => {
              onOpenChange(false);
              void set(field, value);
            }}
            touch={touch}
          />
        )}
      </PickerSurface>
    )
  );
}

const stageField = (type: ResolvedEntityType) => (type.slug === applicationType.slug ? optionFields(type).find((field) => field.key === applicationStageField.key) : undefined);

function MoveToStage(props: BulkActionProps) {
  const field = stageField(props.type);
  return field && <OneField {...props} field={field} label={copy.lists.bulk.moveToStage} icon={KanbanIcon} />;
}

export const moveToStage: BulkAction = { key: "move-to-stage", label: copy.lists.bulk.moveToStage, icon: KanbanIcon, available: (type) => stageField(type) !== undefined, Control: MoveToStage };

const setFieldLabel = copy.lists.bulk.setField;

const settable = (type: ResolvedEntityType) => optionFields(type).filter((field) => field !== stageField(type));

function SetField(props: BulkActionProps) {
  const fields = settable(props.type);
  const [only] = fields;
  if (fields.length === 1 && only) return <OneField {...props} field={only} label={setFieldLabel} icon={PencilLineIcon} />;
  return <FieldsMenu {...props} fields={fields} />;
}

export const setField: BulkAction = { key: "set-field", label: setFieldLabel, icon: PencilLineIcon, available: (type) => settable(type).length > 0, Control: SetField };

function FieldsMenu({ fields, ...props }: BulkActionProps & { fields: readonly OptionField[] }) {
  const { open, onOpenChange, opener } = useBulkSurface(props.launch, <BulkButton label={setFieldLabel} icon={PencilLineIcon} />);
  const set = useSetOption(props);
  return (
    opener && (
      <PickerSurface open={open} onOpenChange={onOpenChange} title={setFieldLabel} slot="option-picker" {...opener}>
        {(inSheet) => (
          <FieldList
            fields={fields}
            records={props.records}
            touch={inSheet}
            onPick={(field, value) => {
              onOpenChange(false);
              void set(field, value);
            }}
          />
        )}
      </PickerSurface>
    )
  );
}

interface FieldListProps {
  fields: readonly OptionField[];
  records: readonly EntityRecord[];
  touch: boolean;
  onPick: (field: OptionField, value: string | null) => void;
}

function FieldList({ fields, records, touch, onPick }: FieldListProps) {
  const [active, setActive] = useState(() => fields[0]?.key ?? "");
  const [search, setSearch] = useState("");
  const item = pickerItem(touch);
  return (
    <SubViews
      touch={touch}
      returnTo={touch ? "[cmdk-list]" : pickerStart}
      onBack={(key) => {
        setActive(key);
        setSearch("");
      }}
      list={(open) => (
        <PickerCommand filter={matchesName} value={active} onValueChange={setActive}>
          {fields.length > searchPast && (
            <PickerSearch value={search} onValueChange={setSearch} name={inputName("set-field", "search")} label={copy.lists.searchFields} placeholder={copy.common.search} />
          )}
          <PickerList label={setFieldLabel} touch={touch}>
            <PickerEmpty />
            {fields.map((field) => (
              <CommandItem key={field.key} value={field.key} keywords={[field.label]} onSelect={() => open(field.key)} className={item}>
                <span className="min-w-0 truncate">{field.label}</span>
              </CommandItem>
            ))}
          </PickerList>
        </PickerCommand>
      )}
    >
      {(key, back) => {
        const field = fields.find((candidate) => candidate.key === key);
        return field && <FieldOptions key={field.key} field={field} records={records} touch={touch} back={back} onPick={onPick} />;
      }}
    </SubViews>
  );
}

function FieldOptions({ field, records, touch, back, onPick }: Omit<FieldListProps, "fields"> & { field: OptionField; back: () => void }) {
  const definition = useListDefinition(field.list);
  return (
    <>
      <SubViewHeader title={field.label} onBack={back} />
      <OptionPickerMenu
        definition={definition}
        label={field.label}
        pickOnly
        required={field.required}
        value={sharedValue(records, field.key)}
        onChange={(value) => onPick(field, value)}
        touch={touch}
      />
    </>
  );
}
