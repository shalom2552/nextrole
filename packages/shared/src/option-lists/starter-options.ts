import { copy } from "../copy/index.js";
import type { StageCategory } from "../fixed-lists.js";
import type { OptionListParts, OptionListSlug } from "./registry.js";

const { palette: colors, organizationKinds, contactKinds, roles, stages, hiringRoles, mediums } = copy.starter.options;

type ColorName = (typeof colors)[keyof typeof colors];

type StarterColor = { name: ColorName; hex: string };

export type StarterOption = { name: string; color: ColorName; extras?: Readonly<Record<string, string>> };

type StarterStage = StarterOption & { extras: { category: StageCategory } };

type StarterOptions = { palette: readonly StarterColor[]; stages: readonly StarterStage[] } & OptionListParts<
  readonly StarterOption[],
  Exclude<OptionListSlug, "palette" | "stages">
>;

export const starterOptions: StarterOptions = {
  palette: [
    { name: colors.gray, hex: "#6b7280" },
    { name: colors.red, hex: "#ef4444" },
    { name: colors.orange, hex: "#f97316" },
    { name: colors.amber, hex: "#f59e0b" },
    { name: colors.yellow, hex: "#eab308" },
    { name: colors.lime, hex: "#84cc16" },
    { name: colors.green, hex: "#22c55e" },
    { name: colors.teal, hex: "#14b8a6" },
    { name: colors.cyan, hex: "#06b6d4" },
    { name: colors.blue, hex: "#3b82f6" },
    { name: colors.indigo, hex: "#6366f1" },
    { name: colors.violet, hex: "#8b5cf6" },
    { name: colors.pink, hex: "#ec4899" },
  ],
  "organization-kinds": [
    { name: organizationKinds.employer, color: colors.blue },
    { name: organizationKinds.academy, color: colors.green },
    { name: organizationKinds.course, color: colors.teal },
    { name: organizationKinds.association, color: colors.amber },
    { name: organizationKinds.agency, color: colors.violet },
  ],
  "contact-kinds": [
    { name: contactKinds.friend, color: colors.pink },
    { name: contactKinds.recruiter, color: colors.blue },
    { name: contactKinds.hr, color: colors.teal },
    { name: contactKinds.engineer, color: colors.green },
    { name: contactKinds.hiringManager, color: colors.violet },
  ],
  locations: [],
  roles: [
    { name: roles.engineer, color: colors.blue },
    { name: roles.manager, color: colors.violet },
    { name: roles.recruiter, color: colors.teal },
    { name: roles.founder, color: colors.amber },
  ],
  stages: [
    { name: stages.wishlist, color: colors.gray, extras: { category: "open" } },
    { name: stages.applied, color: colors.blue, extras: { category: "active" } },
    { name: stages.interviewing, color: colors.indigo, extras: { category: "active" } },
    { name: stages.offer, color: colors.violet, extras: { category: "active" } },
    { name: stages.accepted, color: colors.green, extras: { category: "won" } },
    { name: stages.rejected, color: colors.red, extras: { category: "lost" } },
  ],
  "hiring-roles": [
    { name: hiringRoles.recruiter, color: colors.blue },
    { name: hiringRoles.hiringManager, color: colors.violet },
    { name: hiringRoles.interviewer, color: colors.green },
  ],
  mediums: [
    { name: mediums.email, color: colors.blue },
    { name: mediums.linkedin, color: colors.indigo },
    { name: mediums.whatsapp, color: colors.green },
    { name: mediums.phone, color: colors.teal },
    { name: mediums.inPerson, color: colors.amber },
  ],
};
