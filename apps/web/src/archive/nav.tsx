import { copy, type EntityType, entityTypes } from "@nextrole/shared";
import { ArchiveIcon } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { ArchivePage, archivedPath, archivePagePath } from "./ArchivePage";

const archivePage = (type: EntityType): PageRoute => ({ path: archivedPath(type), page: () => <ArchivePage type={type} /> });
const [first, ...rest] = entityTypes;

export const archiveNavItem: NavItem = {
  path: archivePagePath,
  label: copy.app.nav.archive,
  icon: ArchiveIcon,
  pages: [archivePage(first), ...rest.map(archivePage)],
};
