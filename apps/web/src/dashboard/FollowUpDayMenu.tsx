import { copy, type FollowUp, formatDayDate, localInstant } from "@nextrole/shared";
import { AlarmClockIcon, ChevronRightIcon } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CommandItem } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { DateBox } from "../components/DateBox";
import { inputName } from "../components/native-input";
import { PickerCommand, PickerList, pickerItem } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { useToday } from "../hooks/use-today";
import { SubViewHeader, SubViews, subViewRow } from "../lists/SubViews";
import { dayAfter, dayChoices, followUpOn } from "./follow-up-days";
import { RowActionButton, type RowWrite } from "../components/RowActions";

const words = copy.dashboard.days;

const chooseView = "day";

interface FollowUpDayMenuProps {
  write: RowWrite;
  action: string;
  label: string;
  tooltip: string;
  error: string;
  submit: string;
  kept: FollowUp | null;
  onPick: (followUp: FollowUp) => Promise<unknown>;
}

export function FollowUpDayMenu({ write, action, label, tooltip, error, submit, kept, onPick }: FollowUpDayMenuProps) {
  const [open, setOpen] = useState(false);
  const picked = useRef<FollowUp | null>(null);
  const today = useToday();

  function pick(day: string) {
    if (picked.current) return;
    picked.current = followUpOn(day, kept);
    setOpen(false);
  }

  function afterClose() {
    const followUp = picked.current;
    picked.current = null;
    if (followUp) write.run(() => onPick(followUp), error);
  }

  return (
    <PickerSurface
      open={open}
      onOpenChange={(next) => setOpen(next && !write.busy)}
      title={label}
      slot="follow-up-days"
      align="end"
      afterClose={afterClose}
      trigger={<RowActionButton write={write} action={action} label={label} tooltip={tooltip} icon={AlarmClockIcon} />}
    >
      {(touch) => (
        <SubViews<typeof chooseView>
          touch={touch}
          returnTo="[cmdk-list]"
          list={(openView) => (
            <PickerCommand>
              <PickerList label={label} touch={touch}>
                {dayChoices(today).map((choice) => (
                  <CommandItem key={choice.day} value={choice.day} onSelect={() => pick(choice.day)} className={pickerItem(touch)}>
                    <span className="min-w-0 flex-1 truncate">{choice.label}</span>
                    <span className="shrink-0 text-menu-note text-faint">{formatDayDate(localInstant(choice.day).toISOString())}</span>
                  </CommandItem>
                ))}
                <CommandItem value={chooseView} {...subViewRow(chooseView)} onSelect={() => openView(chooseView)} className={pickerItem(touch)}>
                  <span className="min-w-0 flex-1 truncate">{words.chooseDay}</span>
                  <ChevronRightIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
                </CommandItem>
              </PickerList>
            </PickerCommand>
          )}
        >
          {(_, back) => (
            <>
              <SubViewHeader title={touch ? label : words.chooseDay} onBack={back} />
              <ChooseDay start={dayAfter(today, 1)} submit={submit} onPick={pick} />
            </>
          )}
        </SubViews>
      )}
    </PickerSurface>
  );
}

function ChooseDay({ start, submit, onPick }: { start: string; submit: string; onPick: (day: string) => void }) {
  const [day, setDay] = useState(start);
  function send(event: FormEvent) {
    event.preventDefault();
    if (day !== "") onPick(day);
  }
  return (
    <form onSubmit={send} className="flex flex-col gap-buttons px-picker-item-x py-picker-item-y">
      <DateBox>
        <Input
          type="date"
          name={inputName("follow-up", "day")}
          aria-label={words.day}
          value={day}
          data-empty={day === "" || undefined}
          className="w-full"
          onChange={(event) => setDay(event.target.value)}
        />
      </DateBox>
      <Button type="submit" aria-disabled={day === "" || undefined}>
        {submit}
      </Button>
    </form>
  );
}
