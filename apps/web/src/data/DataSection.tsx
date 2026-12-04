import { copy, type DataSummary, entityTypeOf, readDate } from "@nextrole/shared";
import { DownloadIcon, LoaderCircleIcon, type LucideIcon, UploadIcon } from "lucide-react";
import { Fragment, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { Tiles } from "../components/Tiles";
import { useToday } from "../hooks/use-today";
import { type DataWipe, useDataSummary, useDataWipe, useDownloadExport } from "./api";

const words = copy.app.settings.data;

const byteUnits = ["byte", "kilobyte", "megabyte", "gigabyte"] as const;

function sizeText(bytes: number): string {
  const step = Math.min(byteUnits.length - 1, Math.floor(Math.log10(Math.max(bytes, 1)) / 3));
  return new Intl.NumberFormat(undefined, { style: "unit", unit: byteUnits[step], unitDisplay: "short", maximumFractionDigits: 1 }).format(bytes / 1000 ** step);
}

type Action = "export" | DataWipe["kind"];

export function DataSection() {
  const summary = useDataSummary();
  const download = useDownloadExport();
  const wipe = useDataWipe();
  const [asking, setAsking] = useState<DataWipe | null>(null);
  const [open, setOpen] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const running: Action | null = download.isPending ? "export" : wipe.isPending ? wipe.variables.kind : null;

  function ask(next: DataWipe) {
    setAsking(next);
    setOpen(true);
  }

  function press(action: Action, run: () => void) {
    return (
      <ActionButton action={action} running={running} onPress={() => running === null && run()}>
        {words[action].button}
      </ActionButton>
    );
  }

  return (
    <>
      <Loaded query={summary} title={words.loadError} loading={<LoadingBlock size="card" />}>
        {(data) => <Overview summary={data} />}
      </Loaded>
      <RowGroup>
        <SettingRow label={words.export.label} description={words.export.description} layout="under-on-phone">
          {press("export", () => download.mutate())}
        </SettingRow>
        <SettingRow label={words.import.label} description={words.import.description} layout="under-on-phone">
          {press("import", () => picker.current?.click())}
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
          />
        </SettingRow>
      </RowGroup>
      <RowGroup title={words.dangerZone}>
        {(["deleteRecords", "reset"] as const).map((kind) => (
          <SettingRow key={kind} label={words[kind].label} description={words[kind].description} layout="under-on-phone">
            {press(kind, () => ask({ kind }))}
          </SettingRow>
        ))}
      </RowGroup>
      {asking && (
        <ConfirmDialog
          open={open}
          title={words[asking.kind].confirmTitle}
          body={asking.kind === "import" ? words.import.confirmBody(asking.file.name) : words[asking.kind].confirmBody}
          confirmLabel={asking.kind === "import" ? words.import.confirmButton : words[asking.kind].button}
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

const actionIcons: Partial<Record<Action, LucideIcon>> = { export: DownloadIcon, import: UploadIcon };

function ActionButton({ action, running, onPress, children }: { action: Action; running: Action | null; onPress: () => void; children: string }) {
  const Icon = running === action ? LoaderCircleIcon : actionIcons[action];
  return (
    <Button variant={action === "deleteRecords" || action === "reset" ? "destructive" : "outline"} aria-disabled={running !== null || undefined} onClick={onPress}>
      {Icon && <Icon aria-hidden data-icon="inline-start" className={running === action ? "animate-spin" : undefined} />}
      {children}
    </Button>
  );
}

function Overview({ summary }: { summary: DataSummary }) {
  const today = useToday();
  const { at, location } = summary.backup;
  const facts: [string, string][] = [
    [words.databaseSize, sizeText(summary.databaseBytes)],
    [words.lastBackup, at ? readDate(at, today, { time: true }) : words.noBackup],
    ...(location ? [[words.backupFolder, location] as [string, string]] : []),
  ];
  return (
    <div className="flex flex-col gap-label">
      <p className="text-help text-muted-foreground">
        {facts.map(([term, value], index) => (
          <Fragment key={term}>
            {index > 0 && <span aria-hidden>{copy.common.separator}</span>}
            {term} <span className="wrap-break-word text-foreground">{value}</span>
          </Fragment>
        ))}
      </p>
      <Card className="isolate gap-0 overflow-hidden rounded-card py-0">
        <Tiles items={summary.counts}>
          {({ type, count }, span) => (
            <li key={type} style={span} className="col-span-(--tile-span) flex min-w-0 flex-col gap-label p-card shadow-tile-rule">
              <span className="truncate text-field-label text-muted-foreground">{entityTypeOf(type)?.labels.title.many}</span>
              <span className="text-tile-count tabular-nums">{count.toLocaleString()}</span>
            </li>
          )}
        </Tiles>
      </Card>
    </div>
  );
}
