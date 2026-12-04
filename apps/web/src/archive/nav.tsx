import { copy, entityTypes } from "@nextrole/shared";
import { ArchiveIcon } from "lucide-react";
import type { NavItem } from "../shell/nav";
import { ArchivePage, archivedPath, archivePath, finishedPath } from "./ArchivePage";

export const archiveNavItem: NavItem = {
  path: archivePath,
  label: copy.app.nav.archive,
  icon: ArchiveIcon,
  pages: [{ path: finishedPath, page: () => <ArchivePage /> }, ...entityTypes.map((type) => ({ path: archivedPath(type), page: () => <ArchivePage type={type} /> }))],
};
