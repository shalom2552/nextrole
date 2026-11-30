import { copy, type DayTime, dayOf, noteType, type OpenReminder, repeatWords, rescheduled } from "@nextrole/shared";
import { ArrowUpRightIcon, CheckIcon } from "lucide-react";
import { useCallback } from "react";
import { IconButton } from "../../components/IconButton";
import { Loaded } from "../../components/LoadError";
import { RowActionButton } from "../../components/RowActions";
import { useUpdateEntity } from "../../entities/api";
import { dayTimeText } from "../../entities/fields/cells";
import { useMinuteClock } from "../../hooks/use-minute-clock";
import { useToday } from "../../hooks/use-today";
import { listPath } from "../../entities/paths";
import { useLeavingReminder, useReminders } from "../../notes/api";
import { openLine, segmentParam } from "../../notes/note-cards";
import { type MarkableNote, useMarkDone } from "../../notes/use-mark-done";
import { reminderIcon } from "../../notifications/look";
import { DayMenu } from "../DayMenu";
import { defineWidgetKind, type WidgetBodyProps } from "../kind";
import { showOption } from "../show";
import { WidgetList, WidgetRecordRow } from "../WidgetList";
import { WidgetLoading } from "../WidgetLoading";

const words = copy.dashboard.kinds.reminders;

const rowKey = (reminder: OpenReminder) => reminder.id;

const markable = ({ id, title, ...reminder }: OpenReminder): MarkableNote => ({ id, title, reminder });

function usePushReminder() {
  const { mutateAsync } = useUpdateEntity(noteType);
  const today = useToday();
  return useCallback(
    async ({ id, title, ...reminder }: OpenReminder, at: DayTime) => {
      const sameDay = dayOf(new Date(at.at)) === dayOf(new Date(reminder.at));
      await mutateAsync({ id, values: { reminder: rescheduled(reminder, at, sameDay) }, said: { label: words.push.done(title, dayTimeText(at, today) ?? "") } });
    },
    [mutateAsync, today],
  );
}

function OpenReminders({ title }: WidgetBodyProps<{ show: number }>) {
  return <IconButton label={words.open(title)} tooltip={words.openIn(noteType.labels.title.many)} icon={ArrowUpRightIcon} to={listPath(noteType)} search={{ [segmentParam]: "reminders" }} />;
}

export default defineWidgetKind({
  slug: "reminders",
  icon: reminderIcon,
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Action: OpenReminders,
  Body: function Reminders({ options: { show } }) {
    const query = useReminders();
    const today = useToday();
    const now = useMinuteClock();
    const markDone = useMarkDone();
    const push = usePushReminder();
    const leaving = useLeavingReminder();
    return (
      <Loaded query={query} title={words.loadError} inline className="p-card" loading={<WidgetLoading />}>
        {({ reminders, total }) => (
          <WidgetList items={reminders} rowKey={rowKey} total={total} show={show} empty={words.empty} adds={noteType} addSearch={{ reminder: today }}>
            {(reminder: OpenReminder) => {
              const when = openLine(reminder, today, now);
              return (
                <WidgetRecordRow
                  key={reminder.id}
                  record={{ type: noteType.slug, id: reminder.id }}
                  title={reminder.title}
                  detail={repeatWords(reminder.repeat, reminder.days)}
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
                        onPress={() => write.run(() => leaving(reminder.id, reminder.repeat === "never", () => markDone(markable(reminder))), words.done.error)}
                      />
                      <DayMenu
                        write={write}
                        action="push"
                        tooltip={words.push.tooltip}
                        label={words.push.label(reminder.title)}
                        error={words.push.error}
                        submit={words.push.submit}
                        kept={reminder}
                        from={dayOf(new Date(reminder.at))}
                        onPick={(at) => push(reminder, at)}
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
