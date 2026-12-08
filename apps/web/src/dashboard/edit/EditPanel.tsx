import { bandButtonChoices, bandLookChoices, bandShowChoices, columnChoices, copy, type Dashboard, drawnLayout, heightChoices, type setLayout, sideChoices } from "@nextrole/shared";
import { CheckIcon, PlusIcon, SlidersHorizontalIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { BottomBar } from "../../components/BottomBar";
import { ActionRow, SectionDescription, useSidePanelSlot } from "../../components/page-parts";
import { DialogViewBody, ResponsiveDialog } from "../../components/ResponsiveDialog";
import { type Exit, useExit } from "../../hooks/use-exit";
import { PictureChoice } from "./PictureChoice";

export type LayoutChange = Parameters<typeof setLayout>[1];

interface EditPanelProps {
  dashboard: Dashboard | null;
  beside: boolean;
  fit: number;
  entryId: string;
  dirty: boolean;
  atDefault: boolean;
  onLayout: (change: LayoutChange) => void;
  onAdd: () => void;
  onReset: () => void;
  onDiscard: () => void;
  onSave: () => void;
}

const words = copy.dashboard.edit;

const choices = <V extends string | number>(values: readonly V[], labels: Record<V, string>) => values.map((value) => ({ value, label: labels[value] }));

type PanelProps = Omit<EditPanelProps, "dashboard"> & { dashboard: Dashboard };

export function EditPanel(props: EditPanelProps) {
  const slot = useSidePanelSlot();
  const exit = useExit(props.dashboard);
  if (exit.value === null) return null;
  const shown = { ...props, dashboard: exit.value, exit };
  return props.beside && slot ? createPortal(<PanelAside {...shown} />, slot) : <OptionsSheet {...shown} />;
}

function PanelAside({ exit, ...props }: PanelProps & { exit: Exit<Dashboard> }) {
  const titleId = useId();
  return (
    <aside {...exit.props} data-slot="dashboard-panel" aria-labelledby={titleId} className="flex min-h-0 w-dashboard-panel flex-1 flex-col">
      <h2 id={titleId} className="shrink-0 px-dialog-x pt-dialog-y text-dialog-title">
        {words.options}
      </h2>
      <DialogViewBody footer={<PanelFoot {...props} entry={props.entryId} />}>
        <PanelBody {...props} layout />
      </DialogViewBody>
    </aside>
  );
}

function OptionsSheet({ exit, ...props }: PanelProps & { exit: Exit<Dashboard> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <BottomBar exit={exit} className="rounded-lg bg-transparent p-0">
        <Button id={props.entryId} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
          <SlidersHorizontalIcon aria-hidden />
          {words.options}
        </Button>
      </BottomBar>
      <ResponsiveDialog open={open && exit.shown} onOpenChange={setOpen} title={words.options}>
        <DialogViewBody
          footer={
            <PanelFoot
              {...props}
              onAdd={() => {
                setOpen(false);
                props.onAdd();
              }}
            />
          }
        >
          <PanelBody {...props} layout={props.fit > 1} />
        </DialogViewBody>
      </ResponsiveDialog>
    </>
  );
}

function PanelBody({ dashboard, fit, layout, onLayout }: PanelProps & { layout: boolean }) {
  const { band } = dashboard;
  return (
    <div className="flex flex-col gap-card">
      {layout && (
        <Group title={words.layout.title}>
          <PictureChoice label={words.layout.sides.label} drawing="sides" options={choices(sideChoices, words.layout.sides)} value={dashboard.sides} onChange={(sides) => onLayout({ sides })} />
          <PictureChoice
            label={words.layout.columns.label}
            drawing="columns"
            options={choices(columnChoices, words.layout.columns)}
            value={dashboard.columns}
            onChange={(columns) => onLayout({ columns })}
          />
          {dashboard.columns > 1 && (
            <PictureChoice
              label={words.layout.heights.label}
              drawing="heights"
              options={choices(heightChoices, words.layout.heights)}
              value={dashboard.heights}
              onChange={(heights) => onLayout({ heights })}
            />
          )}
          <NarrowHint dashboard={dashboard} fit={fit} />
        </Group>
      )}
      <Group title={words.band.title}>
        <PictureChoice label={words.band.show.label} drawing="show" options={choices(bandShowChoices, words.band.show)} value={band.show} onChange={(show) => onLayout({ band: { show } })} />
        {band.show !== "hidden" && (
          <PictureChoice label={words.band.look.label} drawing="look" options={choices(bandLookChoices, words.band.look)} value={band.look} onChange={(look) => onLayout({ band: { look } })} />
        )}
        {band.show === "buttons" && (
          <PictureChoice
            label={words.band.buttons.label}
            drawing="buttons"
            options={choices(bandButtonChoices, words.band.buttons)}
            value={band.buttons}
            onChange={(buttons) => onLayout({ band: { buttons } })}
          />
        )}
      </Group>
    </div>
  );
}

function NarrowHint({ dashboard, fit }: { dashboard: Dashboard; fit: number }) {
  const drawn = drawnLayout(dashboard, fit);
  if (drawn.phone) return null;
  const folded = dashboard.sides === "both" && drawn.right === null;
  if (!folded && drawn.main.columns === dashboard.columns) return null;
  return <SectionDescription>{words.narrow(dashboard.columns, drawn.main.columns, folded)}</SectionDescription>;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-card rounded-card border p-card">
      <h3 id={titleId} className="text-group">
        {title}
      </h3>
      {children}
    </section>
  );
}

function PanelFoot({ dirty, atDefault, entry, onAdd, onReset, onDiscard, onSave }: PanelProps & { entry?: string }) {
  return (
    <div className="flex w-full flex-col gap-buttons">
      <Button id={entry} variant="outline" className="w-full" onClick={onAdd}>
        <PlusIcon aria-hidden />
        {words.addWidget}
      </Button>
      <ActionRow className="*:flex-1">
        <Button variant="outline" disabled={atDefault} onClick={onReset}>
          {words.reset}
        </Button>
        <Button variant="outline" disabled={!dirty} onClick={onDiscard}>
          {words.discard}
        </Button>
      </ActionRow>
      <Button className="w-full" disabled={!dirty} onClick={onSave}>
        <CheckIcon aria-hidden />
        {words.save}
      </Button>
    </div>
  );
}
