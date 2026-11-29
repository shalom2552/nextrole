import { copy, currencyCodes, currencyKey, type Profile, type ProfileField, type ProfileFieldKey, parseProfilePatch, profileFields } from "@nextrole/shared";
import { UserIcon } from "lucide-react";
import { useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar } from "../components/Avatar";
import { ChoiceField } from "../components/ChoiceField";
import { Loaded } from "../components/LoadError";
import { inputName } from "../components/native-input";
import { RowGroup } from "../components/RowGroup";
import { SettingField } from "../components/SettingField";
import { SettingRow, type SettingRowLayout } from "../components/SettingRow";
import { WithUnit } from "../components/WithUnit";
import { sameFieldValue, webKindPart } from "../entities/fields/kinds";
import { useProfile, useUpdateProfile } from "./api";

const labels = copy.app.settings.profile;

type ProfileKey = ProfileFieldKey | typeof currencyKey;

const profileGroups: readonly { title: string; keys: readonly ProfileKey[] }[] = [
  { title: labels.aboutYou, keys: ["fullName", "headline", "location", "email", "phone", "pitch"] },
  { title: labels.links, keys: ["linkedin", "github", "website"] },
  {
    title: labels.lookingFor,
    keys: ["targetRoles", "targetLocations", "salaryMinimum", "salaryTarget", currencyKey, "noticePeriod", "availableFrom", "workAuthorization"],
  },
];

const fieldOf = Object.fromEntries(profileFields.map((field) => [field.key, field])) as Record<ProfileFieldKey, ProfileField>;

const perYear = copy.optionLists.fixed.salaryPeriods.sentence.year;

const units: Partial<Record<ProfileFieldKey, string>> = { salaryMinimum: perYear, salaryTarget: perYear };

const layoutOf = (field: ProfileField): SettingRowLayout => (field.kind === "longText" ? "under" : "fill");

function refusal(key: ProfileKey, value: unknown): string | null {
  const patch = parseProfilePatch({ [key]: value });
  return patch.ok ? null : (patch.errors[key] ?? patch.message);
}

type Save = (key: ProfileKey, value: unknown) => Promise<string | null>;

export function ProfileSection() {
  const profile = useProfile();
  const update = useUpdateProfile();

  async function save(key: ProfileKey, value: unknown) {
    const failure = refusal(key, value);
    if (failure) return failure;
    await update.mutateAsync({ [key]: value });
    return null;
  }

  return (
    <Loaded query={profile} title={labels.loadError} loading={<Skeleton className="h-loading-card" />}>
      {(values) => (
        <>
          <Avatar name={values.fullName} icon={UserIcon} className="size-tile text-page-title *:size-tile-icon" />
          {profileGroups.map((group) => (
            <RowGroup key={group.title} title={group.title}>
              {group.keys.map((key) =>
                key === currencyKey ? (
                  <CurrencyRow key={key} value={values.currency} onSave={save} />
                ) : (
                  <ProfileRow key={key} field={fieldOf[key]} value={values[key]} onSave={save} />
                ),
              )}
            </RowGroup>
          ))}
        </>
      )}
    </Loaded>
  );
}

function ProfileRow({ field, value, onSave }: { field: ProfileField; value: Profile[ProfileFieldKey]; onSave: Save }) {
  const { Control, saveOn, placeholder } = webKindPart(field);
  const unit = units[field.key];
  return (
    <SettingField<unknown>
      id={`profile-${field.key}`}
      label={field.label}
      layout={layoutOf(field)}
      value={value}
      saveOn={saveOn}
      equals={(a, b) => sameFieldValue(field, a, b)}
      check={(next) => refusal(field.key, next)}
      onSave={(next) => onSave(field.key, next)}
    >
      {(control) => {
        const box = (
          <Control
            id={control.id}
            name={inputName("profile", field.key)}
            field={field}
            value={control.value}
            invalid={control.invalid}
            describedBy={control.describedBy}
            placeholder={placeholder}
            inPlace
            onChange={control.onChange}
            onCommit={control.commit}
          />
        );
        return unit ? <WithUnit unit={unit}>{box}</WithUnit> : box;
      }}
    </SettingField>
  );
}

function currencyChoices() {
  const names = new Intl.DisplayNames(undefined, { type: "currency" });
  return currencyCodes.map((code) => ({ value: code, label: code, detail: names.of(code) }));
}

function CurrencyRow({ value, onSave }: { value: string | null; onSave: Save }) {
  const id = `profile-${currencyKey}`;
  const choices = useMemo(currencyChoices, []);
  return (
    <SettingRow label={labels.currency} htmlFor={id} layout="fill">
      <ChoiceField
        id={id}
        label={labels.currency}
        value={value}
        placeholder={copy.common.none}
        choices={choices}
        search={{ name: inputName("profile", "currency-search"), placeholder: copy.optionLists.picker.search }}
        onSave={(code) => onSave(currencyKey, code)}
        onClear={() => onSave(currencyKey, null)}
        className="w-full"
      />
    </SettingRow>
  );
}
