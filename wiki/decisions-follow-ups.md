# Decisions: Quiet and Follow-Ups

_Cap: 150 lines. List them: `grep -n '^## D' decisions-follow-ups.md`._

What needs the user on an Application or Contact, split out of [decisions](decisions.md) at its cap. Format and numbering: [decisions](decisions.md).

## D106 Quiet is the one derived signal: an open Application with no Interaction or Stage change past Quiet After; Contacts have none (2026-12-08)
- Why: the app cannot know whether a talk needs an answer, so guessing who acts next from who spoke last was wrong; a phone call raised "Reply to". (user)
- Derived on each read, never stored; a due Follow-Up wins over the Interactions. (user)
- Every feature is optional and an unused one stays silent: a user who logs nothing gets no nagging states. (user)
- Applications' Needs You (key `waiting`, `waitingState`) is Follow-Up Due or Quiet; a future Follow-Up or planned Interaction holds Quiet off; won and lost never show. (user)
- A Contact's history is its Interactions; its Follow-Up still comes due on the Dashboard and in the bell. (user)
- Stored views, layouts and exports naming removed values load, dropping them where read (`cleanFilter`; web `withKnownWidgets`); no table change. (user)
- Rejected: keeping Waiting on Me and Waiting on Them with better rules, because no rule knows if an answer is owed. (user)
- Rejected: a Thread entity grouped by hand; a per-Interaction "awaiting reply" flag. (user)

## D107 The log form's Follow Up row sets one Follow-Up on the linked Applications, else the linked Contacts, in the log's own undo step (2026-12-08)
- Why: one pending thing shows once in Follow-Ups Due; one Undo takes the Interaction and the new Follow-Up back, the old one returns. (user)
- Logging still clears the other Follow-Ups of the records in its threads with the Keep offer; None adds nothing. (user)
- The api takes `followUp` beside the Interaction's values (`followUpsOnLog`, `AfterCreate`); hidden when no Application or Contact is linked.
- Rejected: setting it on every linked record, because the same thing would show twice. (user)
- Rejected: a second write after the save, because it makes two undo steps.
