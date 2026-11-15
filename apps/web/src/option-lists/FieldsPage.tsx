import { type EntityType, entityTypes, type FieldDefinition, paletteList } from "@jobtracker/shared";
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { ListIcon, type LucideIcon, PaletteIcon, PlusIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { FieldRows } from "../custom-fields/FieldRows";
import { BuiltInFieldSheet, CustomFieldSheet } from "../custom-fields/FieldSheet";
import type { Action } from "../components/Actions";
import { Page, PageSection } from "../components/Page";
import { webEntityParts } from "../entities/parts";
import { OptionListEditor } from "./OptionListEditor";
import { ListsIndex } from "./ListsIndex";

export interface FieldsSection {
  slug: string;
  label: string;
  icon: LucideIcon;
  content: (context: { creating: boolean; onCreatingChange: (creating: boolean) => void }) => ReactElement;
}

export const fieldsBasePath = "/fields";

declare module "@tanstack/history" {
  interface HistoryState {
    fieldSheet?: boolean;
  }
}

function TypeSection({ type }: { type: EntityType }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [builtIn, setBuiltIn] = useState<FieldDefinition | null>(null);
  const router = useRouter();
  const navigate = useNavigate();
  const openedHere = useLocation({ select: (location) => location.state.fieldSheet === true });
  // The sheet pushes a history entry so phone Back closes it; closing steps back over that entry.
  const open = (field: FieldDefinition | { id: string }) => {
    if ("id" in field) setOpenId(field.id);
    else setBuiltIn(field);
    void navigate({ to: ".", state: { fieldSheet: true }, resetScroll: false });
  };
  const close = () => {
    if (openedHere) router.history.back();
  };
  return (
    <PageSection id={type.slug} title={type.labels.plural} description="Fields on every record.">
      <FieldRows type={type} onOpen={open} />
      <CustomFieldSheet type={type} fieldId={openedHere ? openId : null} onClose={close} />
      <BuiltInFieldSheet field={openedHere ? builtIn : null} onClose={close} />
    </PageSection>
  );
}

const typeSections = entityTypes.map(
  (type): FieldsSection => ({
    slug: type.slug,
    label: type.labels.plural,
    icon: webEntityParts[type.slug].icon,
    content: () => <TypeSection type={type} />,
  }),
);

export const fieldsSections: readonly [FieldsSection, ...FieldsSection[]] = [
  ...(typeSections as [FieldsSection, ...FieldsSection[]]),
  { slug: "lists", label: "Lists", icon: ListIcon, content: (context) => <ListsIndex {...context} /> },
  { slug: "colors", label: "Colors", icon: PaletteIcon, content: () => <ColorsSection /> },
];

export function fieldsSectionPath(section: FieldsSection): string {
  return `${fieldsBasePath}/${section.slug}`;
}

export const fieldsNav = { label: "Fields & lists sections", items: fieldsSections.map((section) => ({ label: section.label, icon: section.icon, to: fieldsSectionPath(section) })) };

export function FieldsPage({ section }: { section: FieldsSection }) {
  const [creating, setCreating] = useState(false);
  const actions: Action[] = section.slug === "lists" ? [{ label: "New list", icon: PlusIcon, primary: true, onClick: () => setCreating(true) }] : [];
  return (
    <Page title="Fields & lists" layout="config" nav={fieldsNav} section={{ title: section.label, index: fieldsBasePath }} actions={actions}>
      {section.content({ creating, onCreatingChange: setCreating })}
    </Page>
  );
}

function ColorsSection() {
  return (
    <PageSection id="colors" title="Colors" description="Colors that lists pick from.">
      <OptionListEditor definition={paletteList} />
    </PageSection>
  );
}
