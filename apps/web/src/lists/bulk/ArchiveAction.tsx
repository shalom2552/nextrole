import { copy, type EntityRecord } from "@nextrole/shared";
import { ArchiveIcon, ArchiveRestoreIcon } from "lucide-react";
import { useBulkArchiveEntities } from "../../entities/api";
import { showErrorToast } from "../../undo/undo";
import { BulkButton, useBulkStart } from "./BulkBar";
import type { BulkAction, BulkActionProps } from "./registry";

const isArchived = (record: EntityRecord) => record.archivedAt !== null;

const looks = {
  archive: { label: copy.lists.bulk.archive, icon: ArchiveIcon },
  restore: { label: copy.lists.bulk.restore, icon: ArchiveRestoreIcon },
};

function ArchiveControl({ type, records, done, launch, archived }: BulkActionProps & { archived: boolean }) {
  const write = useBulkArchiveEntities(type, archived);
  const ids = records.filter((record) => isArchived(record) !== archived).map((record) => record.id);
  const failed = (archived ? copy.lists.bulk.archiveError : copy.lists.bulk.restoreError)(ids.length, type.labels);
  const start = () => {
    write.mutateAsync(ids).then(done, (error: unknown) => showErrorToast(error, failed));
  };

  useBulkStart(launch, start);

  return launch ? null : <BulkButton {...looks[archived ? "archive" : "restore"]} busy={write.isPending} onClick={start} />;
}

export const archiveAction: BulkAction = {
  key: "archive",
  ...looks.archive,
  offered: (records) => records.some((record) => !isArchived(record)),
  Control: (props) => <ArchiveControl {...props} archived />,
};

export const restoreAction: BulkAction = {
  key: "restore",
  ...looks.restore,
  offered: (records) => records.some(isArchived),
  Control: (props) => <ArchiveControl {...props} archived={false} />,
};
