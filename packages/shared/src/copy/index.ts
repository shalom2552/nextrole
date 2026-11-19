// Every piece of text a user sees or hears, from the web or the api, lives in this folder, so the app can speak in one
// voice and a rewording or a rename is an edit here, never a hunt through screens.
//
// Where text goes:
// - terms.ts: domain names (Stage, Application, Fields & Lists), once each. Every other string interpolates them.
// - common.ts: words several areas share (Cancel, Retry, Loading, the generic and no-answer errors, required, name taken),
//   and in `components` the text of the shared components.
// - app.ts: the shell, nav, page frame and settings. lists.ts: list pages, toolbars, views, filters, bulk actions.
//   records.ts: record pages and fields, links, mentions, Stage history. fields.ts: field types, field sheets and their
//   errors. option-lists.ts: Fields & Lists sections, lists, options, Colors, fixed lists. server.ts: what the api
//   answers on its own. changes.ts: change labels (toasts, Undo). starter.ts: names a fresh install creates.
// - format.ts: quote, count, plural, list, article and capitalized. Grammar only, no words of its own.
//
// Rules, so files can be filled in parallel and reworded without touching call sites:
// - Each area adds keys to its own file only (the shared components to `common.components`). This file, terms.ts,
//   format.ts and the rest of common.ts are fixed: a missing term or shared word is written in the area's file and
//   named in the report, not added here.
// - Look in common.ts first; when it has the wording, use it or point a key at it (`search: common.search`), so one
//   idea keeps one wording.
// - Keys are camelCase, grouped by place (`lists.bulk.deleteTitleOne`), and the last part names the role: title,
//   description, hint, placeholder, label, tooltip, empty, error, toast, confirmTitle, confirmBody, confirmButton.
//   A key names the purpose, never the words, and is never renamed once made: rewording edits only the value.
// - Fixed text is a plain string. Text with values is a function of typed values: a count as a number, a domain name
//   as a Noun or Term (`type.labels`, `terms.stage`), the user's text as a string. Never a fragment worded elsewhere.
// - A domain name inside a string comes from terms, even where the moved text spelled it out, in the form that gives
//   the text it has (`terms.stage.title.one` for "Add Stage", `.sentence.many` for "3 stages"), so a rename is one
//   edit. Never `.toLowerCase()` one.
// - Counts go through count() or plural(), lists of words through list(), the user's own names through quote().
// - Files here import only each other: the registries read their names from terms, and an import back would be a cycle.
//   So no function here takes an app type; pass the plain values it needs.
import { app } from "./app.js";
import { changes } from "./changes.js";
import { common } from "./common.js";
import { fields } from "./fields.js";
import { lists } from "./lists.js";
import { optionLists } from "./option-lists.js";
import { records } from "./records.js";
import { server } from "./server.js";
import { starter } from "./starter.js";
import { terms } from "./terms.js";

export const copy = { terms, common, app, lists, records, fields, optionLists, server, changes, starter } as const;

export { article, capitalized, count, list, plural, quote } from "./format.js";
export type { Forms, Noun, Term } from "./terms.js";
