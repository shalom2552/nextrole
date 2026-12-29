import { copy, type EntityType, shownTypes } from "@nextrole/shared";
import { ArchiveIcon } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { archivedPath, archivePagePath } from "./paths";

const archivePage = (type: EntityType): PageRoute => ({
  path: archivedPath(type),
  load: () =>
    import("./ArchivePage").then(({ ArchivePage }) => () => <ArchivePage type={type} />),
});
const [first, ...rest] = shownTypes;

export const archiveNavItem: NavItem = {
  path: archivePagePath,
  label: copy.app.nav.archive,
  icon: ArchiveIcon,
  pages: [archivePage(first), ...rest.map(archivePage)],
};
