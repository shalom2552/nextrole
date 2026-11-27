import type { NoticeState, WaitingSubject } from "../facts.js";

export interface SharedThreadFacts {
  names: string[];
}

const byName = (a: WaitingSubject, b: WaitingSubject) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);

export function sharedThreads(subjects: readonly WaitingSubject[], state: NoticeState) {
  const threads = new Map<string, WaitingSubject[]>();
  for (const subject of subjects) {
    if (subject.state !== state) continue;
    const thread = subject.cause.interaction ?? subject.id;
    threads.set(thread, [...(threads.get(thread) ?? []), subject]);
  }
  return [...threads].map(([thread, members]) => {
    const sorted = members.toSorted(byName);
    const contacts = sorted.filter((member) => member.type === "contacts");
    const applications = sorted.filter((member) => member.type === "applications");
    const opened = applications[0] ?? (sorted[0] as WaitingSubject);
    return {
      thread,
      cause: opened.cause,
      record: { type: opened.type, id: opened.id },
      records: [opened, ...sorted.filter((member) => member !== opened)].map(({ type, id }) => ({ type, id })),
      name: opened.name,
      names: (contacts.length > 0 ? contacts : applications).map((member) => member.name),
    };
  });
}
