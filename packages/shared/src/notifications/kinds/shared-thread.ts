import type { RecordRef } from "../../registry.js";
import type { WaitingState } from "../../fixed-lists.js";
import type { WaitingSubject, WaitingSubjectType } from "../facts.js";

export interface SharedThreadFacts {
  names: string[];
}

const byName = (a: WaitingSubject, b: WaitingSubject) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);

function joinedBy(subject: WaitingSubject): string {
  if (subject.state !== "followUpDue") return subject.cause.interaction ?? subject.id;
  const { thread, followUp } = subject;
  return thread === null || followUp === null ? subject.id : JSON.stringify([thread, followUp.at, followUp.timed, followUp.note]);
}

export function sharedThreads(subjects: readonly WaitingSubject[], state: WaitingState) {
  const threads = new Map<string, WaitingSubject[]>();
  for (const subject of subjects) {
    if (subject.state !== state) continue;
    const thread = joinedBy(subject);
    threads.set(thread, [...(threads.get(thread) ?? []), subject]);
  }
  return [...threads].map(([thread, members]) => {
    const sorted = members.toSorted(byName);
    const contacts = sorted.filter((member) => member.type === "contacts");
    const applications = sorted.filter((member) => member.type === "applications");
    const opened = applications[0] ?? (sorted[0] as WaitingSubject);
    const ref = ({ type, id }: WaitingSubject): RecordRef<WaitingSubjectType> => ({ type, id });
    return {
      thread,
      cause: opened.cause,
      followUp: opened.followUp,
      record: ref(opened),
      records: [opened, ...sorted.filter((member) => member !== opened)].map(ref),
      name: opened.name,
      names: (contacts.length > 0 ? contacts : applications).map((member) => member.name),
    };
  });
}
