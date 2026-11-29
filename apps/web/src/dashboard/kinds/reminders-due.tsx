import { copy, type DayTime, noteType, type OpenReminder } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { useCallback } from "react";
import { Loaded } from "../../components/LoadError";
import { RowActionButton } from "../../components/RowActions";
import { useUpdateEntity } from "../../entities/api";
import { dayTimeText } from "../../entities/fields/cells";
import { useToday } from "../../hooks/use-today";
import { useLeavingReminder, useRemindersDue } from "../../notes/api";
import { dueLine } from "../../notes/note-cards";
import { type MarkableNote, useMarkDone } from "../../notes/use-mark-done";
import { reminderIcon } from "../../notifications/look";
import { DayMenu } from "../DayMenu";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { WidgetList, WidgetRecordRow } from "../WidgetList";
import { WidgetLoading } from "../WidgetLoading";

const words = copy.dashboard.kinds.remindersDue;

const rowKey = (reminder: OpenReminder) => reminder.id;

const markable = ({ id, title, at, timed, repeat }: OpenReminder): MarkableNote => ({ id, title, reminder: { at, timed }, repeat });

function emptyWords(upcoming: DayTime | null, today: string) {
  return upcoming ? { title: words.empty.title, description: words.empty.next(dayTimeText(upcoming, today) ?? "") } : words.empty;
}

function usePushReminder() {
  const { mutateAsync } = useUpdateEntity(noteType);
  const today = useToday();
  return useCallback(
    async ({ id, title }: OpenReminder, at: DayTime) => {
      await mutateAsync({ id, values: { reminder: at }, said: { label: words.push.done(title, dayTimeText(at, today) ?? "") } });
    },
    [mutateAsync, today],
  );
}

export default defineWidgetKind({
  slug: "remindersDue",
  icon: reminderIcon,
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Body: function RemindersDue({ options: { show } }) {
    const query = useRemindersDue();
    const today = useToday();
    const markDone = useMarkDone();
    const push = usePushReminder();
    const leaving = useLeavingReminder();
    return (
      <Loaded query={query} title={words.loadError} inline className="p-card" loading={<WidgetLoading />}>
        {({ reminders, total, upcoming }) => (
          <WidgetList items={reminders} rowKey={rowKey} total={total} show={show} empty={emptyWords(upcoming, today)} adds={noteType} addSearch={{ reminder: today }}>
            {(reminder: OpenReminder) => {
              const when = dueLine(reminder, today);
              return (
                <WidgetRecordRow
                  key={reminder.id}
                  record={{ type: noteType.slug, id: reminder.id }}
                  title={reminder.title}
                  detail={reminder.repeat === "never" ? null : copy.records.notes.repeats(reminder.repeat)}
                  when={when.text}
                  tone={when.tone}
                  actions={(write) => (
                    <>
                      <RowActionButton
                        write={write}
                        action="done"
                        icon={CheckIcon}
                        tooltip={words.done.tooltip}
                        label={words.done.label(reminder.title)}
                        onPress={() => write.run(() => leaving(reminder.id, true, () => markDone(markable(reminder))), words.done.error)}
                      />
                      <DayMenu
                        write={write}
                        action="push"
                        tooltip={words.push.tooltip}
                        label={words.push.label(reminder.title)}
                        error={words.push.error}
                        submit={words.push.submit}
                        kept={reminder}
                        onPick={(at) => leaving(reminder.id, Date.parse(at.at) > Date.now(), () => push(reminder, at))}
                      />
                    </>
                  )}
                />
              );
            }}
          </WidgetList>
        )}
      </Loaded>
    );
  },
});
