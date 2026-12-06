import { copy, type DataSummary, entityTypeOf, readDate } from "@nextrole/shared";
import { DownloadIcon, LoaderCircleIcon, type LucideIcon, UploadIcon } from "lucide-react";
import { Fragment, type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { TileName, Tiles } from "../components/Tiles";
import { useToday } from "../hooks/use-today";
import { type DataWipe, useDataSummary, useDataWipe, useDownloadExport } from "./api";

const words = copy.app.settings.data;

const byteUnits = ["byte", "kilobyte", "megabyte", "gigabyte"] as const;

function sizeText(bytes: number): string {
  const step = Math.min(byteUnits.length - 1, Math.floor(Math.log10(Math.max(bytes, 1)) / 3));
  return new Intl.NumberFormat(undefined, { style: "unit", unit: byteUnits[step], unitDisplay: "short", maximumFractionDigits: 1 }).format(bytes / 1000 ** step);
}

type Action = "export" | DataWipe["kind"];

const actionLooks: Record<Action, { variant: "default" | "outline" | "destructive"; icon?: LucideIcon }> = {
  export: { variant: "default", icon: DownloadIcon },
  import: { variant: "outline", icon: UploadIcon },
  deleteRecords: { variant: "destructive" },
  reset: { variant: "destructive" },
};

const confirmPurposes = { import: "discard", deleteRecords: "delete", reset: "delete" } as const;

export function DataSection() {
  const summary = useDataSummary();
  return (
    <Loaded query={summary} title={words.loadError} loading={<LoadingBlock size="card" />}>
      {(data) => <DataGroups summary={data} />}
    </Loaded>
  );
}

function DataGroups({ summary }: { summary: DataSummary }) {
  const download = useDownloadExport();
  const wipe = useDataWipe();
  const [asking, setAsking] = useState<DataWipe | null>(null);
  const [open, setOpen] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const running: Action | null = download.isPending ? "export" : wipe.isPending ? wipe.variables.kind : null;
  const records = summary.counts.reduce((total, { count }) => total + count, 0);
  const tiles = [...summary.counts.map(({ type, count }) => ({ key: type, label: entityTypeOf(type)?.labels.title.many, count })), { key: "total", label: words.total, count: records }];

  function ask(next: DataWipe) {
    setAsking(next);
    setOpen(true);
  }

  function row(action: Action, run: () => void, extra?: ReactNode) {
    const { label, description, button } = words[action];
    return (
      <SettingRow label={label} description={description} layout="under-on-phone">
        <ActionButton action={action} running={running} onPress={() => running === null && run()}>
          {button}
        </ActionButton>
        {extra}
      </SettingRow>
    );
  }

  return (
    <>
      <RowGroup title={words.records}>
        <Tiles equal items={tiles}>
          {({ key, label, count }, span) => (
            <li key={key} style={span} className="col-span-(--tile-span) flex min-w-0 flex-col gap-label px-tile-x py-card shadow-tile-rule">
              <TileName name={label ?? ""} className="text-field-label text-muted-foreground" />
              <span className="text-tile-count">{count.toLocaleString()}</span>
            </li>
          )}
        </Tiles>
      </RowGroup>
      <Storage summary={summary} />
      <RowGroup title={words.transfer}>
        {row("export", () => download.mutate())}
        {row(
          "import",
          () => picker.current?.click(),
          <input
            ref={picker}
            type="file"
            accept=".json,application/json"
            tabIndex={-1}
            aria-hidden
            className="sr-only"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) ask({ kind: "import", file });
            }}
          />,
        )}
      </RowGroup>
      <RowGroup title={words.dangerZone} danger>
        {row("deleteRecords", () => ask({ kind: "deleteRecords" }))}
        {row("reset", () => ask({ kind: "reset" }))}
      </RowGroup>
      {asking && (
        <ConfirmDialog
          open={open}
          title={words[asking.kind].confirmTitle}
          body={words[asking.kind].confirmBody(records)}
          confirmLabel={words[asking.kind].button}
          purpose={confirmPurposes[asking.kind]}
          onConfirm={() => {
            setOpen(false);
            wipe.mutate(asking);
          }}
          onCancel={() => setOpen(false)}
        />
      )}
    </>
  );
}

function ActionButton({ action, running, onPress, children }: { action: Action; running: Action | null; onPress: () => void; children: string }) {
  const { variant, icon } = actionLooks[action];
  const Icon = running === action ? LoaderCircleIcon : icon;
  return (
    <Button variant={variant} aria-disabled={running !== null || undefined} onClick={onPress}>
      {Icon && <Icon aria-hidden data-icon="inline-start" className={running === action ? "animate-spin" : undefined} />}
      {children}
    </Button>
  );
}

function pathParts(path: string): ReactNode {
  return path.split("/").map((part, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed path, never reordered.
    <Fragment key={index}>
      {index > 0 && (
        <>
          /<wbr />
        </>
      )}
      {part}
    </Fragment>
  ));
}

function Fact({ label, long = false, children }: { label: string; long?: boolean; children: ReactNode }) {
  return (
    <SettingRow label={label} layout={long ? "under-on-phone" : "inline"}>
      <span className={cn("text-body text-muted-foreground", long ? "wrap-break-word" : "whitespace-nowrap")}>{children}</span>
    </SettingRow>
  );
}

function Storage({ summary }: { summary: DataSummary }) {
  const today = useToday();
  const { at, location } = summary.backup;
  return (
    <RowGroup title={words.storage}>
      <Fact label={words.databaseSize}>{sizeText(summary.databaseBytes)}</Fact>
      <Fact label={words.lastBackup}>{at ? readDate(at, today, { time: true }) : words.noBackup}</Fact>
      {location && (
        <Fact label={words.backupFolder} long>
          {pathParts(location)}
        </Fact>
      )}
    </RowGroup>
  );
}
