// JobTracker v2 — persistence, delete/undo, uploads, settings, fields & lists, planner, dashboard widgets.
// Installed after jt-app.js and jt-views.js; wraps a few of their methods.
import { ST, initials, first, setHours, H0, H1, HH } from './jt-app.js';

const KEY = 'jobtracker.db';
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
const rm = (arr, pred) => { if (!arr) return 0; let n = 0; for (let i = arr.length - 1; i >= 0; i--) if (pred(arr[i])) { arr.splice(i, 1); n++; } return n; };
const kb = n => n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
const recent = (x, y) => ((y.appliedOn || y.created || '') + '').localeCompare((x.appliedOn || x.created || '') + '');
const ENT_TYPE = {pipeline:'app', apps:'app', contacts:'contact', orgs:'org', docs:'doc', projects:'project'};
const TYPE_ENT = {app:'apps', contact:'contacts', org:'orgs', doc:'docs', project:'projects'};
const TYPE_LABEL = {app:'application', contact:'contact', org:'organization', doc:'document', project:'project'};
const SEG_ON = {bg:'var(--seg)', color:'var(--seg-fg)'}, SEG_OFF = {bg:'transparent', color:'var(--muted)'};
const seg = on => on ? SEG_ON : SEG_OFF;
const sw = on => ({swBg: on ? 'var(--accent)' : 'var(--rule-strong)', swX: on ? '14px' : '2px', on});
const cbx = on => ({cbBg: on ? 'var(--accent)' : 'transparent', cbBd: on ? 'var(--accent)' : 'var(--rule-strong)', done: on, tColor: on ? 'var(--faint)' : 'var(--text)', deco: on ? 'line-through' : 'none'});

export const WIDGETS = {
  kpis:     {name:'Key numbers',      icon:'layout-grid',        size:3, desc:'Five headline numbers: waiting on you, active, interviews, response rate, first reply.'},
  kpi:      {name:'Single number',    icon:'hash',               size:1, desc:'One metric, big. Pick which in its settings.', cfg:{metric:'response'}},
  today:    {name:'Today',            icon:'calendar',           size:1, desc:'Agenda with the now-line, block targets and today’s tasks.'},
  queue:    {name:'Needs you',        icon:'list-todo',          size:2, desc:'One ranked list: overdue follow-ups, replies owed, quiet threads.'},
  waiting:  {name:'Waiting on me',    icon:'reply',              size:1, desc:'Threads where they replied last.'},
  quiet:    {name:'Quiet threads',    icon:'alarm-clock',        size:1, desc:'Waiting on them longer than your quiet threshold.'},
  followups:{name:'Follow-ups',       icon:'bell',               size:1, desc:'Follow-up dates you set, soonest first.'},
  upcoming: {name:'Interview steps',  icon:'calendar-range',     size:1, desc:'Next scheduled interviews and deadlines.'},
  targets:  {name:'Weekly targets',   icon:'trending-up',        size:1, desc:'Progress against this week’s targets, with pace.'},
  goals:    {name:'Week goals',       icon:'list-checks',        size:1, desc:'The goals you set in the Planner for this week.'},
  tasks:    {name:'Tasks',            icon:'square-check',       size:1, desc:'Overdue, today and the next few days.'},
  pipeline: {name:'Pipeline',         icon:'kanban',             size:3, desc:'Count per stage, with who you owe a reply.'},
  chart:    {name:'Chart',            icon:'chart-column',       size:2, desc:'A metric per week as bars or a line.', cfg:{metric:'apps', kind:'bar', weeks:7}},
  view:     {name:'Saved view',       icon:'filter',             size:1, desc:'Any saved list view, live.', cfg:{ent:'apps', view:'me'}},
  activity: {name:'Recent activity',  icon:'message-square',     size:1, desc:'Latest interactions across everything.'},
  note:     {name:'Quick note',       icon:'sticky-note',        size:1, desc:'A scratchpad that saves as you type.', cfg:{title:'Note', text:''}},
};
const KPI = {waiting:'Waiting on me', active:'Active applications', interviews:'Interviews this week', response:'Response rate', median:'Median first reply', applied:'Applications sent', offers:'Offers', msgsWeek:'Messages this week', appsWeek:'Applications this week'};
const CHART = {apps:'Applications sent', msgs:'Messages & follow-ups', interviews:'Interviews', replies:'Replies received'};
const LISTS = [
  ['channels','Sources','Where an application came from. Used for “Response rate by source”.', 'apps', 'channel'],
  ['roles','Contact roles','What a person is to you.', 'contacts', 'role'],
  ['orgKinds','Organization kinds','Employers, agencies, communities, courses.', 'orgs', 'kind'],
  ['docKinds','Document kinds','“CV” unlocks version response-rate tracking.', 'docs', 'kind'],
  ['stepKinds','Interview step kinds','Offered when adding a step to an application.', 'steps', 'kind'],
];

const methods = {
  // ================= persistence =================
  loadDb() {
    const M = this.M; let db = null;
    try { const raw = window.localStorage.getItem(KEY); if (raw) { const d = JSON.parse(raw); if (d && d.v === M.DB_VERSION) db = d; } } catch (e) {}
    if (!db) db = M.makeData();
    let mx = 1000; JSON.stringify(db, (k, v) => { if (k === 'id' && typeof v === 'string') { const n = +v.replace(/^\D+/, ''); if (n > mx && n < 1e7) mx = n; } return v; }); M.bumpUid(mx);
    const st = db.settings || {}; setHours(st.dayStart || 8, st.dayEnd || 22);
    return db;
  },
  saveSoon() {
    clearTimeout(this._sv);
    this._sv = setTimeout(() => {
      try { const raw = JSON.stringify(this.state.db); window.localStorage.setItem(KEY, raw); this._savedAt = new Date(); this._savedSize = raw.length; this._saveErr = false; }
      catch (e) { if (!this._saveErr) { this._saveErr = true; this.toast('Couldn’t save in this browser — storage is full or blocked. Export a backup from Settings › Data.'); } }
    }, 400);
  },
  setTheme(t) {
    const db = this.state.db; db.settings.theme = t;
    let eff = t; if (t === 'system') { try { eff = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; } catch (e) { eff = 'dark'; } }
    this.setState({theme: eff}); this.saveSoon();
  },
  toast(t, undo) {
    clearTimeout(this._tt); this._undo = undo || null; this.setState({toast: t});
    this._tt = setTimeout(() => { this._undo = null; this.setState({toast: null}); }, undo ? 6500 : 2800);
  },
  withUndo(label, fn) {
    const snap = structuredClone(this.state.db);
    fn(this.state.db); this._w = new Map(); this.setState(s => ({tick: s.tick + 1})); this.saveSoon();
    this.toast(label, () => { this._w = new Map(); this._undo = null; this.setState(s => ({db: snap, tick: s.tick + 1, toast: 'Restored'})); this.saveSoon(); clearTimeout(this._tt); this._tt = setTimeout(() => this.setState({toast: null}), 1800); });
  },
  ask(title, body, ok, run) { this.setState({confirm: {title, body, ok, run}, pop: null}); },

  // ================= delete =================
  impact(type, id) {
    const db = this.state.db, M = this.M;
    if (type === 'app') { const a = this.app(id); const n = db.inter.filter(i => i.appId === id).length; return `${this.appTitle(a)} — ${a.role}. Its ${a.steps.length} interview step${a.steps.length === 1 ? '' : 's'} go with it. ${n} interaction${n === 1 ? '' : 's'}: those with a contact stay on that contact’s timeline, the rest are deleted.`; }
    if (type === 'contact') { const n = db.apps.filter(a => a.contacts.includes(id) || a.refContact === id).length; return `Removed from ${n} application${n === 1 ? '' : 's'}. Interactions logged on an application stay there without a name.`; }
    if (type === 'org') { const n = db.apps.filter(a => a.orgId === id).length; return n ? `Also deletes its ${n} application${n === 1 ? '' : 's'}. People who worked there keep the rest of their history.` : 'People who worked there keep the rest of their history.'; }
    if (type === 'doc') { const d = M.byId(db.docs, id); const n = db.apps.filter(a => (a.cv && a.cv.doc === id) || a.docs.some(x => x.doc === id)).length; const f = d.versions.filter(v => v.file).length; return `All ${d.versions.length} version${d.versions.length === 1 ? '' : 's'}${f ? ` and ${f} uploaded file${f === 1 ? '' : 's'}` : ''}. Unlinked from ${n} application${n === 1 ? '' : 's'}.`; }
    if (type === 'project') { const n = db.apps.filter(a => a.projects.includes(id)).length; return `Removed from ${n} application${n === 1 ? '' : 's'} it was pitched in.`; }
    return '';
  },
  recName(type, id) { const r = this.rec(type, id); if (!r) return ''; return type === 'app' ? `${this.appTitle(r)} — ${r.role}` : r.name; },
  askDelete(type, id) {
    if (['inter', 'task', 'block', 'goal'].includes(type)) { this.withUndo({inter:'Interaction deleted', task:'Task deleted', block:'Block deleted', goal:'Goal deleted'}[type], () => this.del(type, id)); if (type === 'block') this.setState({sel: null}); return; }
    this.ask(`Delete this ${TYPE_LABEL[type]}?`, this.impact(type, id), `Delete ${TYPE_LABEL[type]}`, () => this.deleteRec(type, id));
  },
  deleteRec(type, id) {
    const name = this.recName(type, id);
    this.withUndo(`Deleted “${name}”`, () => this.del(type, id));
    const s = this.state;
    this.setState(st => ({rowSel: {}, hist: st.hist.filter(h => h.recId !== id)}));
    if (s.recId === id && s.screen === type) this.setState({screen: 'list', entity: TYPE_ENT[type], recId: null});
  },
  del(type, id) {
    const db = this.state.db;
    const unlink = (t, i) => db.blocks.forEach(b => rm(b.links, l => l.type === t && l.id === i));
    switch (type) {
      case 'app': rm(db.apps, a => a.id === id); rm(db.inter, i => i.appId === id && !i.contactId); db.inter.forEach(i => { if (i.appId === id) i.appId = null; });
        db.tasks.forEach(t => { if (t.appId === id) t.appId = null; }); unlink('app', id); Object.values(db.weeks || {}).forEach(w => rm(w.focus, x => x === id)); break;
      case 'contact': rm(db.contacts, c => c.id === id); db.apps.forEach(a => { rm(a.contacts, x => x === id); if (a.refContact === id) a.refContact = null; });
        rm(db.inter, i => i.contactId === id && !i.appId); db.inter.forEach(i => { if (i.contactId === id) i.contactId = null; }); unlink('contact', id); break;
      case 'org': db.apps.filter(a => a.orgId === id).map(a => a.id).forEach(x => this.del('app', x)); rm(db.orgs, o => o.id === id);
        db.apps.forEach(a => { if (a.refOrg === id) a.refOrg = null; }); db.contacts.forEach(c => rm(c.hist, h => h.org === id)); unlink('org', id); break;
      case 'doc': rm(db.docs, d => d.id === id); db.apps.forEach(a => { if (a.cv && a.cv.doc === id) a.cv = null; rm(a.docs, x => x.doc === id); }); if (db.user.defaultCv === id) db.user.defaultCv = null; break;
      case 'project': rm(db.projects, p => p.id === id); db.apps.forEach(a => rm(a.projects, x => x === id)); break;
      case 'inter': rm(db.inter, i => i.id === id); break;
      case 'block': rm(db.blocks, b => b.id === id); db.tasks.forEach(t => { if (t.blockId === id) t.blockId = null; }); break;
      case 'task': rm(db.tasks, t => t.id === id); break;
      case 'goal': Object.values(db.weeks || {}).forEach(w => rm(w.goals, g => g.id === id)); break;
    }
  },
  dupApp(a) { const M = this.M, db = this.state.db; const n = {...structuredClone(a), id:M.uid('a'), role:a.role + ' (copy)', stageId:db.stages[0].id, appliedOn:null, followUp:null, created:M.TODAY, steps:[]};
    this.mut(() => db.apps.push(n), 'Duplicated — steps and dates cleared'); this.open('app', n.id); },

  // ================= bulk selection =================
  toggleRow(ctx, id) { this.setState(s => { const cur = (s.rowSel || {})[ctx] || []; return {rowSel: {...s.rowSel, [ctx]: cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]}}; }); },
  setRows(ctx, ids) { this.setState(s => ({rowSel: {...s.rowSel, [ctx]: ids}})); },
  bulkDelete(ctx) { const ids = (this.state.rowSel || {})[ctx] || [], type = ENT_TYPE[ctx]; if (!ids.length) return;
    this.ask(`Delete ${ids.length} ${TYPE_LABEL[type]}${ids.length === 1 ? '' : 's'}?`, ids.length === 1 ? this.impact(type, ids[0]) : `Linked steps, interactions without a contact, and links from blocks go with them. You can undo right after.`, `Delete ${ids.length}`,
      () => { this.withUndo(`Deleted ${ids.length} ${TYPE_LABEL[type]}${ids.length === 1 ? '' : 's'}`, () => ids.forEach(id => this.del(type, id))); this.setRows(ctx, []); }); },

  // ================= files =================
  readFile(e, cb) {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.size > 8 * 1048576) { this.toast(`${f.name} is ${kb(f.size)} — the limit is 8 MB`); return; }
    const r = new FileReader(); r.onload = () => cb({name:f.name, size:f.size, type:f.type || 'application/octet-stream', url:r.result, added:this.M.TODAY}); r.readAsDataURL(f);
  },
  attachFile(e, d, v) { this.readFile(e, file => this.mut(() => { v.file = file; }, `Attached ${file.name} to v${v.v}`)); },
  newVersionFromFile(e, d) { this.readFile(e, file => this.mut(() => d.versions.push({v:d.versions.length + 1, date:this.M.TODAY, note:'Uploaded ' + file.name, file}), `${file.name} saved as v${d.versions.length + 1}`)); },
  uploadNewDoc(e) { this.readFile(e, file => { const M = this.M, db = this.state.db; const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    const kind = /\b(cv|resume|lebenslauf)\b/i.test(base) ? 'CV' : /cover/i.test(base) ? 'Cover letter' : /\b(jd|job|posting)\b/i.test(base) ? 'Job description' : db.lists.docKinds[0];
    const d = {id:M.uid('d'), name:base, kind: db.lists.docKinds.includes(kind) ? kind : db.lists.docKinds[0], tags:[], created:M.TODAY, cf:{}, versions:[{v:1, date:M.TODAY, note:'', file}]};
    this.mut(() => db.docs.push(d), `Uploaded ${file.name}`); this.open('doc', d.id); }); },
  fileUrl(file) { try { const [h, b64] = file.url.split(','); const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return URL.createObjectURL(new Blob([u], {type: file.type})); } catch (e) { return file.url; } },
  openFile(file) { const u = this.fileUrl(file); try { window.open(u, '_blank', 'noopener'); } catch (e) { this.saveFile(file); } },
  saveFile(file) { const a = document.createElement('a'); a.href = this.fileUrl(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); },
  fileVm(file) { if (!file) return {has:false}; const t = file.type || '';
    return {has:true, name:file.name, meta:`${kb(file.size)} · added ${this.M.fmtD(file.added)}`, icon: t.startsWith('image/') ? 'image' : 'file-text', isImg: t.startsWith('image/'), url:file.url, open: ST(() => this.openFile(file)), dl: ST(() => this.saveFile(file))}; },

  // ================= data =================
  exportData() { const raw = JSON.stringify(this.state.db, null, 2); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([raw], {type:'application/json'})); a.download = `jobtracker-backup-${this.M.TODAY}.json`; document.body.appendChild(a); a.click(); a.remove(); this.toast('Backup downloaded'); },
  importData(e) { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return; const r = new FileReader();
    r.onload = () => { let d; try { d = JSON.parse(r.result); } catch (x) { this.toast('That file isn’t valid JSON'); return; }
      if (!d || !Array.isArray(d.apps) || !Array.isArray(d.contacts)) { this.toast('That doesn’t look like a JobTracker backup'); return; }
      this.ask('Replace everything with this backup?', `${f.name}: ${d.apps.length} applications, ${d.contacts.length} contacts, ${(d.orgs || []).length} organizations. Your current data is replaced; you can undo right after.`, 'Replace data',
        () => this.withUndo('Backup imported', db => { Object.keys(db).forEach(k => delete db[k]); Object.assign(db, this.M.makeData(), d, {v:this.M.DB_VERSION}); })); };
    r.readAsText(f); },
  resetData() { this.ask('Reset to the sample data?', 'Everything you added or changed is replaced by the demo workspace. You can undo right after.', 'Reset', () => this.withUndo('Sample data restored', db => { Object.keys(db).forEach(k => delete db[k]); Object.assign(db, this.M.makeData()); })); },
  wipeData() { this.ask('Delete all your data?', 'Applications, contacts, organizations, documents, projects, interactions, calendar and plans. Settings, profile and your lists are kept. You can undo right after.', 'Delete everything',
    () => this.withUndo('All records deleted', db => { ['apps','contacts','orgs','docs','projects','inter','blocks','tasks'].forEach(k => db[k] = []); db.weeks = {}; db.history = []; })); },

  // ================= custom fields =================
  fmtCf(f, v) { if (v == null || v === '') return ''; if (f.type === 'checkbox') return v ? 'Yes' : ''; if (f.type === 'date') return this.M.fmtD(v); return String(v); },
  cfVm(ent, rec) {
    const db = this.state.db; const fs = (db.fields || {})[ent] || []; rec.cf = rec.cf || {};
    const set = (f, v) => this.mut(() => { rec.cf[f.id] = v; });
    return {has: fs.length > 0, none: fs.length === 0, manage: () => this.go('schema', {schSec:'fields', fieldEnt:ent}), fields: fs.map(f => { const v = rec.cf[f.id]; return {
      label:f.label, val: v == null ? '' : v, isText: f.type === 'text', isLong: f.type === 'longtext', isNum: f.type === 'number', isDate: f.type === 'date', isSelect: f.type === 'select', isCheck: f.type === 'checkbox', isUrl: f.type === 'url',
      onChange: e => { const x = e.target.value; set(f, f.type === 'number' ? (x === '' ? '' : +x) : x); }, ...sw(!!v), toggle: () => set(f, !v),
      selLabel: v || 'Choose…', selColor: v ? 'var(--text)' : 'var(--faint)', pick: e => this.openPop(e, {kind:'cf-select', ent, id:rec.id, fid:f.id, w:200}),
      href: v ? (String(v).startsWith('http') ? v : 'https://' + v) : '', hasHref: !!v}; })};
  },

  // ================= tags =================
  tagObj(t) { const c = ((this.state.db.tagColors || {})[t]) || 'gray'; return {t, label:t, bg:`var(--tg-${c})`, fg:`var(--tg-${c}-fg)`}; },
  tagsOf(rec) { return (rec.tags || []).map(t => ({...this.tagObj(t), remove: ST(() => this.mut(() => rm(rec.tags, x => x === t)))})); },
  renameTag(from, to) { to = to.trim().toLowerCase(); if (!to || to === from) return; const db = this.state.db; const merge = db.tags.includes(to);
    const fix = r => { if (r.tags && r.tags.includes(from)) { r.tags = r.tags.filter(x => x !== from); if (!r.tags.includes(to)) r.tags.push(to); } };
    this.withUndo(merge ? `Merged “${from}” into “${to}”` : `Renamed “${from}” to “${to}”`, () => { [db.apps, db.contacts, db.orgs, db.docs, db.projects].forEach(l => l.forEach(fix));
      db.tags = merge ? db.tags.filter(x => x !== from) : db.tags.map(x => x === from ? to : x); if (!merge) db.tagColors[to] = db.tagColors[from]; delete db.tagColors[from]; }); },
  tagUse(t) { const db = this.state.db; return [db.apps, db.contacts, db.orgs, db.docs, db.projects].reduce((n, l) => n + l.filter(r => (r.tags || []).includes(t)).length, 0); },
  deleteTag(t) { const n = this.tagUse(t); const go = () => this.withUndo(`Tag “${t}” deleted`, db => { db.tags = db.tags.filter(x => x !== t); [db.apps, db.contacts, db.orgs, db.docs, db.projects].forEach(l => l.forEach(r => rm(r.tags, x => x === t))); });
    if (n) this.ask(`Delete the tag “${t}”?`, `It’s on ${n} record${n === 1 ? '' : 's'}; it will be removed from them.`, 'Delete tag', go); else go(); },

  // ================= inline-edit helper (commit on Enter / blur) =================
  ed(key, cur, commit) { const e = this.state.edit; const on = e && e.key === key;
    const done = () => { const v = this.state.edit && this.state.edit.key === key ? this.state.edit.val : null; this.setState({edit:null}); if (v != null && v.trim() !== '' && v !== cur) commit(v.trim()); };
    return {val: on ? e.val : cur, onChange: ev => this.setState({edit:{key, val:ev.target.value}}), onBlur: done, onKey: ev => { if (ev.key === 'Enter') ev.target.blur(); if (ev.key === 'Escape') this.setState({edit:null}); }}; },
  addBox(key, ph, add) { const v = (this.state.adds || {})[key] || '';
    return {val:v, ph, onChange: e => { const x = e.target.value; this.setState(s => ({adds:{...s.adds, [key]:x}})); }, onKey: e => { if (e.key === 'Enter' && v.trim()) { add(v.trim()); this.setState(s => ({adds:{...s.adds, [key]:''}})); } }}; },

  // ================= Fields & lists =================
  listUse(key, val) { const db = this.state.db; if (key === 'stepKinds') return db.apps.reduce((n, a) => n + a.steps.filter(s => s.kind === val).length, 0); const L = LISTS.find(x => x[0] === key); return db[L[3]].filter(r => r[L[4]] === val).length; },
  listApply(key, from, to) { const db = this.state.db; if (key === 'stepKinds') { db.apps.forEach(a => a.steps.forEach(s => { if (s.kind === from) s.kind = to; })); return; } const L = LISTS.find(x => x[0] === key); db[L[3]].forEach(r => { if (r[L[4]] === from) r[L[4]] = to; }); },
  schemaVm() {
    const s = this.state, db = this.state.db, M = this.M; const sec = s.schSec || 'tags';
    const secs = [['tags','Tags','tag'],['stages','Pipeline stages','kanban'],['lists','Lists','list'],['fields','Custom fields','sliders-horizontal'],['system','Built-in','lock']].map(([k, l, icon]) => ({label:l, icon, ...seg(sec === k), go: () => this.setState({schSec:k})}));
    const v = {secs, isTags: sec === 'tags', isStages: sec === 'stages', isLists: sec === 'lists', isFields: sec === 'fields', isSystem: sec === 'system'};
    if (v.isTags) {
      v.tags = db.tags.map(t => { const n = this.tagUse(t); const c = db.tagColors[t] || 'gray'; return {...this.tagObj(t), n: String(n), e: this.ed('tag:' + t, t, x => this.renameTag(t, x)), colorPop: e => this.openPop(e, {kind:'tag-color', tag:t, w:200}), del: () => this.deleteTag(t), color:cap(c)}; });
      v.tagAdd = this.addBox('tag', 'New tag, Enter', x => { x = x.toLowerCase(); if (db.tags.includes(x)) { this.toast(`“${x}” already exists`); return; } this.mut(() => { db.tags.push(x); db.tagColors[x] = M.TAG_COLORS[db.tags.length % M.TAG_COLORS.length]; }, `Tag “${x}” added`); });
    }
    if (v.isStages) {
      v.stages = db.stages.map((st, i) => { const n = db.apps.filter(a => a.stageId === st.id).length; const cv = this.catv(st.cat);
        return {n:String(n), dotBg:cv[0], dotBd:cv[1], cat:cap(st.cat), e:this.ed('st:' + st.id, st.name, x => this.mut(() => st.name = x, 'Stage renamed')),
          catPop: e => this.openPop(e, {kind:'stage-cat', id:st.id, w:220}), up: () => this.moveStage(st, -1), down: () => this.moveStage(st, 1), canUp: i > 0, canDown: i < db.stages.length - 1,
          del: () => { if (db.stages.length <= 1) return; const to = db.stages[i === 0 ? 1 : i - 1]; const go = () => this.withUndo(`Stage “${st.name}” deleted`, () => { db.apps.forEach(a => { if (a.stageId === st.id) a.stageId = to.id; }); rm(db.stages, x => x.id === st.id); });
            if (n) this.ask(`Delete the stage “${st.name}”?`, `Its ${n} application${n === 1 ? '' : 's'} move to “${to.name}”.`, 'Delete stage', go); else go(); }}; });
      v.stageAdd = this.addBox('stage', 'New stage, Enter', x => this.mut(() => { const li = db.stages.map(z => z.cat).lastIndexOf('active'); db.stages.splice(li + 1, 0, {id:M.uid('s'), name:x, cat:'active'}); }, `Stage “${x}” added as Active`));
    }
    if (v.isLists) v.lists = LISTS.map(([key, label, desc]) => { const L = db.lists[key];
      return {label, desc, items: L.map((val, i) => { const n = this.listUse(key, val);
        return {n:String(n), e:this.ed(`l:${key}:${i}`, val, x => { if (L.includes(x)) { this.toast(`“${x}” is already in ${label}`); return; } this.mut(() => { L[i] = x; this.listApply(key, val, x); }, `Renamed to “${x}” on ${n} record${n === 1 ? '' : 's'}`); }),
          up: () => this.mut(() => { if (i > 0) [L[i - 1], L[i]] = [L[i], L[i - 1]]; }), down: () => this.mut(() => { if (i < L.length - 1) [L[i + 1], L[i]] = [L[i], L[i + 1]]; }), canUp: i > 0, canDown: i < L.length - 1,
          del: () => { if (L.length <= 1) { this.toast('A list needs at least one value'); return; } const to = L[i === 0 ? 1 : 0]; const go = () => this.withUndo(`Removed “${val}”`, () => { this.listApply(key, val, to); L.splice(i, 1); });
            if (n) this.ask(`Remove “${val}” from ${label}?`, `${n} record${n === 1 ? '' : 's'} use it; they’ll switch to “${to}”.`, 'Remove', go); else go(); }}; }),
        add: this.addBox('list:' + key, 'Add value, Enter', x => { if (L.includes(x)) return; this.mut(() => L.push(x), `Added “${x}” to ${label}`); })}; });
    if (v.isFields) {
      const ent = s.fieldEnt || 'apps'; const FS = db.fields[ent] = db.fields[ent] || [];
      v.ents = [['apps','Applications'],['contacts','Contacts'],['orgs','Organizations'],['docs','Docs'],['projects','Projects']].map(([k, l]) => ({label:`${l} ${(db.fields[k] || []).length}`, ...seg(ent === k), go: () => this.setState({fieldEnt:k})}));
      const recs = {apps:db.apps, contacts:db.contacts, orgs:db.orgs, docs:db.docs, projects:db.projects}[ent];
      v.fields = FS.map((f, i) => { const n = recs.filter(r => r.cf && r.cf[f.id] != null && r.cf[f.id] !== '' && r.cf[f.id] !== false).length;
        return {n:`${n} filled`, typeLabel:(M.FIELD_TYPES.find(t => t[0] === f.type) || [0, 'Text'])[1], e:this.ed('f:' + f.id, f.label, x => this.mut(() => f.label = x)),
          typePop: e => this.openPop(e, {kind:'cf-type', ent, fid:f.id, w:200}), ...sw(!!f.table), toggleTable: () => this.mut(() => f.table = !f.table),
          isSelect: f.type === 'select', opts: (f.options || []).map(o => ({label:o, remove: ST(() => this.mut(() => rm(f.options, x => x === o)))})),
          optAdd: this.addBox('opt:' + f.id, 'Add option', x => this.mut(() => { f.options = f.options || []; if (!f.options.includes(x)) f.options.push(x); })),
          up: () => this.mut(() => { if (i > 0) [FS[i - 1], FS[i]] = [FS[i], FS[i - 1]]; }), down: () => this.mut(() => { if (i < FS.length - 1) [FS[i + 1], FS[i]] = [FS[i], FS[i + 1]]; }), canUp: i > 0, canDown: i < FS.length - 1,
          del: () => { const go = () => this.withUndo(`Field “${f.label}” deleted`, () => { rm(FS, x => x.id === f.id); recs.forEach(r => { if (r.cf) delete r.cf[f.id]; }); });
            if (n) this.ask(`Delete the field “${f.label}”?`, `${n} record${n === 1 ? ' has a value' : 's have values'} in it; those values are deleted too.`, 'Delete field', go); else go(); }}; });
      v.fieldAdd = this.addBox('field:' + ent, 'New field name, Enter', x => this.mut(() => FS.push({id:M.uid('f'), label:x, type:'text', table:false}), `Field “${x}” added — set its type`));
      v.noFields = FS.length === 0;
    }
    if (v.isSystem) v.sys = [
      {label:'Interaction types', items:['Message','Reply','Call','Meeting'], why:'Messages and replies count toward the “messages” target; who moved last drives the waiting state.'},
      {label:'Waiting states', items:['Waiting on me','Follow-up due','Waiting on them','Quiet','Follow-up set','Not started','Closed'], why:'Computed from the last interaction, follow-up dates and your quiet threshold (Settings › Preferences).'},
      {label:'Stage categories', items:['Open','Active','Won','Lost'], why:'Each stage belongs to one. Won and Lost close an application; Active counts toward “Active applications”.'},
      {label:'Target metrics', items:['Messages','Applications','Follow-ups'], why:'Counted automatically from interactions you log, so targets can’t drift from reality.'},
    ];
    return v;
  },

  // ================= Settings =================
  settingsVm() {
    const s = this.state, db = this.state.db, M = this.M, u = db.user, st = db.settings; const sec = s.setSec || 'profile';
    const secs = [['profile','Profile','user'],['prefs','Preferences','sliders-horizontal'],['calendar','Calendar & targets','calendar-range'],['remind','Reminders','bell'],['keys','Keyboard shortcuts','keyboard'],['data','Data & backup','database']]
      .map(([k, l, icon]) => ({label:l, icon, ...seg(sec === k), go: () => this.setState({setSec:k})}));
    const bind = (obj, key, label, ph, type) => ({label, ph:ph || '', type:type || 'text', val: obj[key] == null ? '' : obj[key], onChange: e => { const x = e.target.value; this.mut(() => obj[key] = type === 'number' ? (x === '' ? null : +x) : x); }});
    const v = {secs, isProfile: sec === 'profile', isPrefs: sec === 'prefs', isCal: sec === 'calendar', isRemind: sec === 'remind', isKeys: sec === 'keys', isData: sec === 'data'};
    if (v.isProfile) {
      v.initials = initials(u.name); v.hasAvatar = !!u.avatar; v.noAvatar = !u.avatar; v.avatar = u.avatar || '';
      v.onAvatar = e => this.readFile(e, f => { if (!f.type.startsWith('image/')) { this.toast('Pick an image file'); return; } this.mut(() => u.avatar = f.url, 'Photo updated'); });
      v.removeAvatar = () => this.mut(() => u.avatar = null);
      v.basic = [bind(u, 'name', 'Full name'), bind(u, 'title', 'Headline', 'e.g. Senior Backend Engineer'), bind(u, 'location', 'Location'), bind(u, 'email', 'Email', 'you@example.com', 'email'), bind(u, 'phone', 'Phone', '+49 …', 'tel')];
      v.links = [bind(u, 'linkedin', 'LinkedIn', 'linkedin.com/in/…'), bind(u, 'github', 'GitHub', 'github.com/…'), bind(u, 'website', 'Website', 'you.dev')];
      v.summary = bind(u, 'summary', 'Elevator pitch');
      const chips = (key, ph) => ({items:(u[key] || []).map(x => ({label:x, remove: ST(() => this.mut(() => rm(u[key], y => y === x)))})), add:this.addBox('u:' + key, ph, x => this.mut(() => { u[key] = u[key] || []; if (!u[key].includes(x)) u[key].push(x); }))});
      v.roles = chips('targetRoles', 'Add a role, Enter'); v.locs = chips('targetLocations', 'Add a place, Enter');
      v.salMin = bind(u, 'salaryMin', 'Minimum', '80000', 'number'); v.salMax = bind(u, 'salaryMax', 'Target', '100000', 'number');
      v.currency = u.currency || 'EUR'; v.curPop = e => this.openPop(e, {kind:'currency', w:160});
      v.job = [bind(u, 'notice', 'Notice period', 'e.g. 1 month'), bind(u, 'availableFrom', 'Available from', '', 'date'), bind(u, 'workAuth', 'Work authorization', 'e.g. EU citizen')];
      const cvd = u.defaultCv && M.byId(db.docs, u.defaultCv); v.defaultCv = cvd ? `${cvd.name} · v${cvd.versions.length}` : 'None'; v.cvColor = cvd ? 'var(--text)' : 'var(--faint)'; v.cvPop = e => this.openPop(e, {kind:'default-cv', w:280});
    }
    if (v.isPrefs) {
      v.themes = [['dark','Dark','moon'],['light','Light','sun'],['system','System','sun-moon']].map(([k, l, icon]) => ({label:l, icon, ...seg((st.theme || 'dark') === k), go: () => this.setTheme(k)}));
      const LAND = {dashboard:'Dashboard', plan:'Planner', planner:'Calendar', pipeline:'Pipeline'}; v.landing = LAND[st.landing] || 'Dashboard'; v.landPop = e => this.openPop(e, {kind:'landing', w:200});
      v.quiet = String(st.quietDays); v.qDec = () => this.mut(() => st.quietDays = Math.max(2, st.quietDays - 1)); v.qInc = () => this.mut(() => st.quietDays = Math.min(30, st.quietDays + 1));
      v.resetDash = () => this.ask('Reset the dashboard layout?', 'Your widgets go back to the default set. Notes you wrote in Quick note widgets are lost.', 'Reset layout', () => this.withUndo('Dashboard reset', d => { d.dash = this.M.makeData().dash; }));
    }
    if (v.isCal) {
      v.dayStart = M.hm(st.dayStart * 60); v.dayEnd = M.hm(st.dayEnd * 60);
      const hrs = (k, d) => () => this.mut(() => { st[k] = Math.max(k === 'dayStart' ? 0 : st.dayStart + 4, Math.min(k === 'dayStart' ? st.dayEnd - 4 : 24, st[k] + d)); setHours(st.dayStart, st.dayEnd); });
      v.dsDec = hrs('dayStart', -1); v.dsInc = hrs('dayStart', 1); v.deDec = hrs('dayEnd', -1); v.deInc = hrs('dayEnd', 1);
      v.calViews = [['day','Day'],['week','Week']].map(([k, l]) => ({label:l, ...seg((st.calView || 'week') === k), go: () => this.mut(() => st.calView = k)}));
      v.targets = Object.keys(M.METRICS).map(k => ({label:cap(M.METRICS[k]), n:String(db.weekTargets[k]), dec: () => this.mut(() => db.weekTargets[k] = Math.max(0, db.weekTargets[k] - 1)), inc: () => this.mut(() => db.weekTargets[k] = db.weekTargets[k] + 1)}));
      v.openRoutine = () => this.go('plan', {planTab:'routine'});
    }
    if (v.isRemind) {
      const R = st.remind; const tg = (k, label, desc) => ({label, desc, ...sw(!!R[k]), toggle: () => this.mut(() => R[k] = !R[k])});
      v.toggles = [tg('digest', 'Morning digest', 'What needs you today, sent at the time below.'), tg('followups', 'Follow-up reminders', 'When a follow-up date arrives or a thread goes quiet.'), tg('interviews', 'Interview reminders', 'Before each scheduled interview step.'), tg('weekly', 'Weekly planning nudge', 'Monday morning: review last week and set this week’s goals.')];
      v.digestTime = R.digestTime; v.onDigest = e => { const x = e.target.value; this.mut(() => R.digestTime = x); };
      v.leads = [[15,'15 min'],[30,'30 min'],[60,'1 hour'],[1440,'1 day']].map(([k, l]) => ({label:l, ...seg(R.lead === k), go: () => this.mut(() => R.lead = k)}));
    }
    if (v.isKeys) v.keys = [
      ['Navigation', [['D','Dashboard'],['E','Planner'],['W','Calendar'],['P','Pipeline'],['F','Docs'],['S','Stats'],['O','Organizations'],['C','Contacts'],['A','Applications'],['J','Projects'],[',','Settings'],['?','This list'],['Backspace','Back']]],
      ['Actions', [['Ctrl K','Search or create anything'],['L','Log an interaction'],['T','Toggle dark / light'],['/','Search the current list'],['Ctrl Enter','Save the log dialog'],['Esc','Close menu, dialog or panel']]],
      ['Calendar', [['Double-click','Add a block'],['Drag','Move a block'],['Drag bottom edge','Resize a block']]],
    ].map(([g, ks]) => ({label:g, keys:ks.map(([k, d]) => ({k, d}))}));
    if (v.isData) {
      v.counts = [['Applications', db.apps.length],['Contacts', db.contacts.length],['Organizations', db.orgs.length],['Documents', db.docs.length],['Uploaded files', db.docs.reduce((n, d) => n + d.versions.filter(x => x.file).length, 0)],['Interactions', db.inter.length]].map(([l, n]) => ({label:l, n:String(n)}));
      v.size = this._savedSize ? kb(this._savedSize) : '—'; v.saved = this._saveErr ? 'Not saving — storage blocked or full' : this._savedAt ? 'Saved in this browser · ' + this._savedAt.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}) : 'Saved in this browser';
      v.saveColor = this._saveErr ? 'var(--danger)' : 'var(--muted)';
      v.exportData = () => this.exportData(); v.importData = e => this.importData(e); v.reset = () => this.resetData(); v.wipe = () => this.wipeData();
    }
    return v;
  },

  // ================= Planner =================
  targetsFor(ws) { const db = this.state.db; const w = (db.weeks || {})[ws]; return (w && w.targets) || db.weekTargets; },
  weekRec(ws) { const db = this.state.db; db.weeks = db.weeks || {}; return db.weeks[ws] || (db.weeks[ws] = {goals:[], focus:[], review:'', targets:null}); },
  nextAction(a) { const M = this.M; const st = a.steps.filter(x => x.status !== 'done' && x.date && x.date >= M.TODAY).sort((x, y) => (x.date + (x.time || '')).localeCompare(y.date + (y.time || '')))[0];
    if (st) return `${st.kind} ${M.rel(st.date)}${st.time ? ' ' + st.time : ''}`; if (a.followUp) return 'Follow up ' + M.rel(a.followUp); return this.wA(a).label; },
  planVm2() {
    const s = this.state, db = this.state.db, M = this.M; const tab = s.planTab || 'week'; const ws = s.planWeek || M.WEEK0;
    const v = {tabs:[['week','Week plan','list-checks'],['routine','Routine template','calendar-range']].map(([k, l, icon]) => ({label:l, icon, ...seg(tab === k), go: () => this.setState({planTab:k})})), isWeek: tab === 'week', isRoutine: tab === 'routine'};
    if (v.isWeek) {
      const W = (db.weeks || {})[ws] || {goals:[], focus:[], review:'', targets:null}; const isCur = ws === M.WEEK0, past = ws < M.WEEK0;
      const shift = k => { const n = M.addDays(ws, 7 * k); this.mut(() => this.ensureWeek(n)); this.setState({planWeek:n}); };
      v.wk = {label:`${M.fmtD(ws)} – ${M.fmtD(M.addDays(ws, 6))}`, badge: isCur ? 'This week' : past ? 'Past week' : 'Upcoming', badgeBg: isCur ? 'var(--accent-bg)' : 'var(--chip)', badgeFg: isCur ? 'var(--accent-ink)' : 'var(--muted)',
        prev: () => shift(-1), next: () => shift(1), today: () => this.setState({planWeek:M.WEEK0}), openCal: () => this.go('planner', {plannerMode:'week', weekStart:ws})};
      v.goals = W.goals.map(g => ({...cbx(g.done), text:g.text, toggle: () => this.mut(() => g.done = !g.done), onText: e => { const x = e.target.value; this.mut(() => g.text = x); }, del: ST(() => this.askDelete('goal', g.id))}));
      v.goalsDone = `${W.goals.filter(g => g.done).length}/${W.goals.length}`;
      v.goalAdd = this.addBox('goal:' + ws, 'Add a goal for this week, Enter', x => this.mut(() => this.weekRec(ws).goals.push({id:M.uid('g'), text:x, done:false})));
      v.focus = W.focus.map(id => this.app(id)).filter(Boolean).map(a => { const st = M.stageOf(db, a), cv = this.catv(st.cat), w = this.wv(this.wA(a));
        return {title:this.appTitle(a), sub:a.role, stage:st.name, dotBg:cv[0], dotBd:cv[1], wLabel:w.wLabel, wColor:w.wColor, next:this.nextAction(a), open: () => this.open('app', a.id), remove: ST(() => this.mut(() => rm(this.weekRec(ws).focus, x => x === a.id)))}; });
      v.noFocus = v.focus.length === 0; v.addFocus = e => this.openPop(e, {kind:'focus-app', ws, search:true, ph:'Search applications', w:300});
      const T = this.targetsFor(ws); const elapsed = isCur ? Math.min(5, M.dow(M.TODAY) + Math.min(1, Math.max(0, (M.NOW - 540) / 480))) / 5 : past ? 1 : 0;
      v.targets = Object.keys(M.METRICS).map(k => { const n = M.weekCount(db, k, ws), of = T[k];
        return {label:cap(M.METRICS[k]), n: ws > M.WEEK0 ? '–' : String(n), of:String(of), pct: of ? Math.min(100, Math.round(100 * n / of)) + '%' : '0%', pace: Math.round(100 * elapsed) + '%', showPace: isCur,
          dec: () => this.mut(() => { const r = this.weekRec(ws); r.targets = {...(r.targets || db.weekTargets)}; r.targets[k] = Math.max(0, r.targets[k] - 1); }),
          inc: () => this.mut(() => { const r = this.weekRec(ws); r.targets = {...(r.targets || db.weekTargets)}; r.targets[k] += 1; })}; });
      v.customTargets = !!W.targets; v.resetTargets = () => this.mut(() => this.weekRec(ws).targets = null, 'Back to your default targets');
      v.targetsNote = W.targets ? 'Custom for this week' : 'Your defaults · change in Settings';
      const wb = db.blocks.filter(b => b.date >= ws && b.date < M.addDays(ws, 7));
      v.days = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = M.addDays(ws, i); const bl = wb.filter(b => b.date === d); const mins = bl.reduce((n, b) => n + b.end - b.start, 0);
        const iv = []; db.apps.forEach(a => a.steps.forEach(x => { if (x.date === d) iv.push(`${x.time ? x.time + ' ' : ''}${x.kind} · ${this.appTitle(a)}`); }));
        const tg = {}; bl.forEach(b => { if (b.target) tg[b.target.metric] = (tg[b.target.metric] || 0) + b.target.n; });
        return {dname:M.DAYS[M.dow(d)], dnum:String(+d.slice(8)), isToday: d === M.TODAY, numBg: d === M.TODAY ? 'var(--accent)' : 'transparent', numFg: d === M.TODAY ? 'var(--on-accent)' : 'var(--text)', op: d < M.TODAY ? 0.6 : 1,
          hours: mins ? `${Math.round(mins / 6) / 10}h · ${bl.length} block${bl.length === 1 ? '' : 's'}` : 'Free', tg: Object.entries(tg).map(([k, n]) => `${n} ${k === 'followups' ? 'f-ups' : k === 'applications' ? 'apps' : 'msgs'}`).join(' · '),
          iv, hasIv: iv.length > 0, tasks: String(db.tasks.filter(t => t.date === d).length), go: () => this.go('planner', {plannerMode:'day', plannerDay:d, weekStart:ws})}; });
      const gen = wb.filter(b => b.src === 'routine'), ed = gen.filter(b => b.edited).length, extra = wb.length - gen.length;
      v.tmpl = {line: `${gen.length} blocks from your routine template${ed ? ` · ${ed} edited this week` : ''}${extra ? ` · ${extra} one-off` : ''}`, canReset: !past && (ed > 0 || extra > 0 || gen.length === 0),
        reset: () => { const from = ws < M.TODAY ? M.TODAY : ws; this.ask(`Reset ${M.fmtD(from)} – ${M.fmtD(M.addDays(ws, 6))} to the template?`, `Edited and one-off blocks from ${M.fmtDW(from)} on are replaced by your routine template. Past days are kept.`, 'Reset week',
          () => this.withUndo('Week reset to template', () => { rm(db.blocks, b => b.date >= from && b.date < M.addDays(ws, 7)); M.blocksFromRoutine(db.routine, ws).filter(b => b.date >= from).forEach(b => db.blocks.push(b)); })); }};
      const rws = isCur || ws > M.WEEK0 ? M.addDays(ws, -7) : ws; const RW = (db.weeks || {})[rws] || {}; const RT = this.targetsFor(rws);
      const ivDone = db.apps.reduce((n, a) => n + a.steps.filter(x => x.date >= rws && x.date < M.addDays(rws, 7) && x.status === 'done').length, 0);
      const replies = db.inter.filter(i => i.who === 'them' && i.date >= rws && i.date < M.addDays(rws, 7)).length;
      v.review = {title: rws === ws ? 'Review' : `Last week · ${M.fmtD(rws)} – ${M.fmtD(M.addDays(rws, 6))}`,
        rows: Object.keys(M.METRICS).map(k => { const n = M.weekCount(db, k, rws), of = RT[k]; return {label:cap(M.METRICS[k]), val:`${n} / ${of}`, ok: n >= of, status: n >= of ? 'Hit' : `${of - n} short`, color: n >= of ? 'var(--good)' : 'var(--accent-ink)'}; })
          .concat([{label:'Interview steps done', val:String(ivDone), status:'', color:'var(--muted)'}, {label:'Replies received', val:String(replies), status:'', color:'var(--muted)'}, {label:'Goals done', val:`${(RW.goals || []).filter(g => g.done).length} / ${(RW.goals || []).length}`, status:'', color:'var(--muted)'}]),
        text: RW.review || '', onText: e => { const x = e.target.value; this.mut(() => this.weekRec(rws).review = x); }};
    }
    if (v.isRoutine) {
      const R = db.routineDraft || db.routine; const sel = s.tSel; const span = (H1 - H0) * HH;
      v.isDraft = !!db.routineDraft; v.hours = []; for (let h = H0; h < H1; h++) v.hours.push({label:M.hm(h * 60), top:(h - H0) * HH}); v.totalH = span;
      const draft = () => { if (!db.routineDraft) db.routineDraft = structuredClone(db.routine); return db.routineDraft; };
      v.days = this.dayOrder().map(d => ({dname:M.DAYS_L[d], short:M.DAYS[d], n:String((R[d] || []).length),
        add: () => this.mut(() => { const D = draft(); D[d] = D[d] || []; const last = D[d].reduce((m, b) => Math.max(m, M.toMin(b.e)), H0 * 60 + 60); const st = Math.min(H1 * 60 - 60, last); D[d].push({s:M.hm(st), e:M.hm(st + 60), focus:'New block'}); this.setState({tSel:{d, i:D[d].length - 1}}); }),
        items:(R[d] || []).map((b, i) => { const on = sel && sel.d === d && sel.i === i; const s0 = M.toMin(b.s), e0 = M.toMin(b.e);
          return {title:b.focus, time:`${b.s}–${b.e}`, top:Math.max(0, (s0 - H0 * 60) / 60 * HH), h:Math.max(18, (e0 - s0) / 60 * HH - 2), tgt: b.target ? `${b.target.n} ${b.target.metric === 'followups' ? 'follow-ups' : b.target.metric}` : '', hasTgt: !!b.target, compact: (e0 - s0) < 45, full: (e0 - s0) >= 45, showTgt: !!b.target && (e0 - s0) >= 75,
            bd: on ? 'var(--accent)' : 'var(--rule-strong)', sh: on ? '0 0 0 3px var(--accent-bg)' : 'none', pick: ST(() => this.setState({tSel:{d, i}}))}; })}));
      const b = sel && (R[sel.d] || [])[sel.i];
      if (b) { const upd = fn => this.mut(() => { const D = draft(); fn(D[sel.d][sel.i], D); });
        v.sb = {focus:b.focus, onFocus: e => { const x = e.target.value; upd(z => z.focus = x); }, start:b.s, end:b.e,
          onStart: e => { const x = e.target.value; if (x) upd(z => { const d0 = M.toMin(z.e) - M.toMin(z.s); z.s = x; z.e = M.hm(Math.min(H1 * 60, M.toMin(x) + d0)); }); }, onEnd: e => { const x = e.target.value; if (x && M.toMin(x) > M.toMin(b.s)) upd(z => z.e = x); },
          metric: b.target ? cap(M.METRICS[b.target.metric]) : 'No target', metricPop: e => this.openPop(e, {kind:'tmpl-metric', w:220}), hasTarget: !!b.target, tn: b.target ? String(b.target.n) : '',
          dec: () => upd(z => z.target.n = Math.max(1, z.target.n - 1)), inc: () => upd(z => z.target.n += 1),
          days: this.dayOrder().map(d => { const has = (R[d] || []).some(z => z.focus === b.focus && z.s === b.s); const self = d === sel.d;
            return {label:M.DAYS[d], bg: self ? 'var(--accent)' : has ? 'var(--accent-bg)' : 'transparent', fg: self ? 'var(--on-accent)' : has ? 'var(--accent-ink)' : 'var(--muted)', bd: self || has ? 'transparent' : 'var(--rule)',
              tip: self ? 'This block' : has ? `Remove from ${M.DAYS_L[d]}` : `Copy to ${M.DAYS_L[d]}`,
              go: () => { if (self) return; this.mut(() => { const D = draft(); D[d] = D[d] || []; const j = D[d].findIndex(z => z.focus === b.focus && z.s === b.s); if (j >= 0) D[d].splice(j, 1); else D[d].push(structuredClone(b)); }); }}; }),
          del: () => { this.mut(() => { const D = draft(); D[sel.d].splice(sel.i, 1); }); this.setState({tSel:null}); }, close: () => this.setState({tSel:null}), day:M.DAYS_L[sel.d]};
      }
      v.hasSel = !!b;
      const tot = {}; let mins = 0; Object.values(R).forEach(L => (L || []).forEach(z => { mins += M.toMin(z.e) - M.toMin(z.s); if (z.target) tot[z.target.metric] = (tot[z.target.metric] || 0) + z.target.n; }));
      v.totals = `${Math.round(mins / 6) / 10}h planned a week` + (Object.keys(tot).length ? ' · ' + Object.entries(tot).map(([k, n]) => `${n} ${M.METRICS[k]}`).join(' · ') : '');
      v.useTotals = () => this.mut(() => Object.keys(tot).forEach(k => db.weekTargets[k] = tot[k]), 'Weekly targets set from the template');
      const fromOpts = [['today', 'Today', M.TODAY], ['tomorrow', 'Tomorrow', M.addDays(M.TODAY, 1)], ['next', 'Next week', M.addDays(M.WEEK0, 7)]];
      const af = s.applyFrom || 'tomorrow'; v.fromOpts = fromOpts.map(([k, l, d]) => ({label:`${l} · ${M.fmtD(d)}`, ...seg(af === k), go: () => this.setState({applyFrom:k})}));
      const fromDate = fromOpts.find(x => x[0] === af)[2];
      v.apply = () => this.applyRoutine(fromDate); v.discard = () => { this.mut(() => db.routineDraft = null, 'Changes discarded'); this.setState({tSel:null}); };
      v.log = (db.routineLog || []).slice().reverse().slice(0, 4).map(l => ({label:`From ${M.fmtDW(l.from)}`, note:l.note}));
    }
    return v;
  },
  applyRoutine(from) {
    const db = this.state.db, M = this.M; if (!db.routineDraft) return;
    this.withUndo(`Routine applied from ${M.fmtDW(from)} — past days unchanged`, () => {
      db.routine = db.routineDraft; db.routineDraft = null;
      const weeks = new Set(db.blocks.filter(b => b.date >= from).map(b => M.weekStart(b.date))); weeks.add(M.weekStart(from));
      rm(db.blocks, b => b.date >= from && b.src === 'routine' && !b.edited);
      weeks.forEach(ws => M.blocksFromRoutine(db.routine, ws).filter(b => b.date >= from && !db.blocks.some(x => x.date === b.date && x.focus === b.focus)).forEach(b => db.blocks.push(b)));
      db.routineLog = db.routineLog || []; db.routineLog.push({from, note:'Template updated'});
    });
    this.setState({tSel:null});
  },

  // ================= Dashboard widgets =================
  addWidget(type) { const M = this.M, W = WIDGETS[type]; this.mut(() => this.state.db.dash.push({id:M.uid('w'), type, size:W.size, cfg:structuredClone(W.cfg || {})}), `${W.name} added`); this.setState({gallery:false}); },
  moveWidget(id, to) { const L = this.state.db.dash; const i = L.findIndex(w => w.id === id); if (i < 0) return; const [w] = L.splice(i, 1); L.splice(Math.max(0, Math.min(L.length, to)), 0, w); this.mut(() => {}); },
  chartData(metric, weeks) {
    const db = this.state.db, M = this.M; const out = [];
    for (let k = weeks - 1; k >= 0; k--) { const ws = M.addDays(M.WEEK0, -7 * k), we = M.addDays(ws, 7); let n = 0;
      if (metric === 'apps') n = db.apps.filter(a => a.appliedOn && a.appliedOn >= ws && a.appliedOn < we).length;
      else if (metric === 'interviews') n = db.apps.reduce((t, a) => t + a.steps.filter(x => x.time && x.date >= ws && x.date < we).length, 0);
      else if (metric === 'replies') n = db.inter.filter(i => i.who === 'them' && i.date >= ws && i.date < we).length;
      else { const h = (db.history || []).find(x => Math.abs(M.between(x.wk, ws)) <= 1); n = ws === M.WEEK0 || !h ? M.weekCount(db, 'messages', ws) + M.weekCount(db, 'followups', ws) : h.msgs; }
      out.push({label:M.fmtD(ws), n, cur: ws === M.WEEK0}); }
    return out;
  },
  viewRows(ent, viewId, limit) {
    const E = this.ent(ent); const V = this.views(ent).find(x => x.id === viewId) || {id:'all', label:'All'};
    let rs = E.items.filter(r => (!(V.tags || []).length || V.tags.some(t => (r.tags || []).includes(t))) && Object.entries(V.f || {}).every(([k, vs]) => !vs.length || vs.includes(E.fields[k].get(r))));
    const S = E.sorts[V.sort || E.defSort] || Object.values(E.sorts)[0]; rs = rs.slice().sort((a, b) => (S.v(a) < S.v(b) ? -1 : S.v(a) > S.v(b) ? 1 : 0) * (E.defDir || 1));
    return {label:V.label, entLabel:E.label, n:rs.length, rows: rs.slice(0, limit).map(r => { const c = E.cells(r); return {title:c[0].t, sub:c[1].t, right:(c[2] || {}).t || '', open: () => this.open(E.type, r.id)}; }),
      openAll: () => { this.go('list', {entity:ent}); this.applyView(ent, V); }};
  },
  dashVm2() {
    const s = this.state, db = this.state.db, M = this.M; const D = this.dashVm(); const edit = !!s.dashEdit;
    const mainW = s.w - (s.w >= 1000 ? 224 : 56) - 56; const cols = mainW >= 1080 ? 3 : mainW >= 700 ? 2 : 1;
    const S = M.computeStats(db); const wk = k => M.weekCount(db, k, M.WEEK0);
    const kpiVal = {waiting:[D.kpis[0].value, D.kpis[0].sub], active:[D.kpis[1].value, D.kpis[1].sub], interviews:[D.kpis[2].value, D.kpis[2].sub], response:[S.responseRate + '%', `${S.responded} of ${S.applied} applications`],
      median:[S.median + 'd', 'applied → first reply'], applied:[String(S.applied), 'all time'], offers:[String(S.offers), 'reached Offer or better'], msgsWeek:[String(wk('messages') + wk('followups')), 'messages + follow-ups'], appsWeek:[String(wk('applications')), `of ${this.targetsFor(M.WEEK0).applications} targeted`]};
    const tasks = db.tasks.filter(t => !t.done && t.date <= M.addDays(M.TODAY, 3)).sort((x, y) => x.date.localeCompare(y.date)).slice(0, 8).map(t => ({...this.taskVm(t), when: t.date < M.TODAY ? 'Overdue' : M.rel(t.date), whenColor: t.date < M.TODAY ? 'var(--accent-ink)' : 'var(--faint)'}));
    const goals = ((db.weeks || {})[M.WEEK0] || {goals:[]}).goals.map(g => ({...cbx(g.done), text:g.text, toggle: () => this.mut(() => g.done = !g.done)}));
    const activity = this.timeline(db.inter.slice().sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time)).slice(0, 8), true);
    const L = db.dash;
    const widgets = L.map((w, i) => { const T = WIDGETS[w.type] || WIDGETS.note; const span = Math.min(w.size, cols); const over = s.overW === w.id && s.dragW && s.dragW !== w.id;
      const o = {hasHead: edit || !['kpis', 'kpi'].includes(w.type), id:w.id, type:w.type, title: w.type === 'note' ? (w.cfg.title || 'Note') : w.type === 'view' ? '' : w.type === 'kpi' ? KPI[w.cfg.metric] : w.type === 'chart' ? CHART[w.cfg.metric] : T.name, icon:T.icon, span:String(span), edit,
        outline: edit ? (over ? '2px solid var(--accent)' : '1px dashed var(--rule-strong)') : '1px solid var(--rule)', op: s.dragW === w.id ? 0.4 : 1, draggable: edit ? 'true' : 'false',
        sizes: [1, 2, 3].filter(n => n <= cols || n === 1).map(n => ({label:['S', 'M', 'L'][n - 1], tip:['One column', 'Two columns', 'Full width'][n - 1], ...seg(w.size === n), go: () => this.mut(() => w.size = n)})),
        canCfg: ['kpi', 'chart', 'view'].includes(w.type), cfg: e => this.openPop(e, {kind:'widget-cfg', id:w.id, w:260}),
        left: () => this.moveWidget(w.id, i - 1), right: () => this.moveWidget(w.id, i + 1), canLeft: i > 0, canRight: i < L.length - 1,
        remove: () => this.withUndo(`${T.name} removed`, () => rm(db.dash, x => x.id === w.id)),
        ds: e => { e.dataTransfer.setData('text/plain', w.id); e.dataTransfer.effectAllowed = 'move'; this.setState({dragW:w.id}); },
        dov: e => { if (!this.state.dragW) return; e.preventDefault(); if (this.state.overW !== w.id) this.setState({overW:w.id}); },
        drop: e => { e.preventDefault(); const from = this.state.dragW; this.setState({dragW:null, overW:null}); if (from && from !== w.id) this.moveWidget(from, L.findIndex(x => x.id === w.id)); }};
      ['kpis','kpi','today','queue','waiting','quiet','followups','upcoming','targets','goals','tasks','pipeline','chart','view','activity','note'].forEach(k => o['is' + cap(k)] = w.type === k);
      if (w.type === 'kpi') { const [val, sub] = kpiVal[w.cfg.metric] || ['–', '']; o.value = val; o.sub = sub; o.color = w.cfg.metric === 'waiting' ? 'var(--accent-ink)' : 'var(--text)'; }
      if (w.type === 'note') { o.text = w.cfg.text || ''; o.onText = e => { const x = e.target.value; w.cfg.text = x; this.setState(st => ({tick:st.tick + 1})); this.saveSoon(); }; o.noteTitle = w.cfg.title || ''; o.onTitle = e => { const x = e.target.value; w.cfg.title = x; this.setState(st => ({tick:st.tick + 1})); this.saveSoon(); }; }
      if (w.type === 'chart') { const data = this.chartData(w.cfg.metric, w.cfg.weeks || 7); const mx = Math.max(1, ...data.map(d => d.n)); const H = 120, W2 = 100;
        o.isBar = w.cfg.kind !== 'line'; o.isLine = w.cfg.kind === 'line'; o.total = String(data.reduce((n, d) => n + d.n, 0)); o.avg = (data.reduce((n, d) => n + d.n, 0) / data.length).toFixed(1);
        o.bars = data.map(d => ({label:d.label, n:String(d.n), h: Math.max(3, Math.round(H * d.n / mx)) + 'px', bg: d.cur ? 'var(--accent)' : 'var(--accent-bg)', fg: d.cur ? 'var(--accent-ink)' : 'var(--faint)'}));
        const pts = data.map((d, k) => [data.length === 1 ? 50 : (k / (data.length - 1)) * W2, H - (H - 8) * d.n / mx - 4]);
        o.points = pts.map(p => p.map(x => x.toFixed(1)).join(',')).join(' '); o.area = `0,${H} ${o.points} ${W2},${H}`;
        const ac = s.theme === 'light' ? '#5e6ad2' : '#7170ff'; const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${W2} ${H}' preserveAspectRatio='none'><polygon points='${o.area}' fill='${ac}' fill-opacity='0.16'/><polyline points='${o.points}' fill='none' stroke='${ac}' stroke-width='2' vector-effect='non-scaling-stroke' stroke-linejoin='round'/></svg>`;
        o.lineUrl = 'data:image/svg+xml,' + encodeURIComponent(svg); o.dots = pts.map((p, k) => ({cx:p[0].toFixed(1) + '%', cy:p[1].toFixed(1), n:String(data[k].n), label:data[k].label})); }
      if (w.type === 'view') { const VR = this.viewRows(w.cfg.ent || 'apps', w.cfg.view || 'all', 7); o.title = VR.label; o.vSub = `${VR.entLabel} · ${VR.n}`; o.rows = VR.rows; o.openAll = VR.openAll; o.noRows = VR.rows.length === 0; }
      return o; });
    return {D, widgets, cols:`repeat(${cols}, minmax(0, 1fr))`, edit, tasks, goals, activity, noTasks: tasks.length === 0, noGoals: goals.length === 0,
      toggleEdit: () => this.setState(st => ({dashEdit:!st.dashEdit, dragW:null, overW:null})), openGallery: () => this.setState({gallery:true}), dragEnd: () => this.setState({dragW:null, overW:null}),
      reset: () => this.ask('Reset the dashboard layout?', 'Widgets go back to the default set. Text in Quick note widgets is lost.', 'Reset layout', () => this.withUndo('Dashboard reset', d => { d.dash = this.M.makeData().dash; })),
      openPlanner: () => this.go('plan')};
  },
  galleryVm() { const db = this.state.db; return Object.entries(WIDGETS).map(([k, W]) => ({type:k, name:W.name, icon:W.icon, desc:W.desc, size:['', 'Small', 'Medium', 'Wide'][W.size], on: db.dash.some(x => x.type === k) && !['kpi', 'chart', 'view', 'note'].includes(k), add: () => this.addWidget(k)})); },

  // ================= popovers =================
  buildPop2(p) {
    const db = this.state.db, M = this.M, q = (p.q || '').trim().toLowerCase(), raw = (p.q || '').trim(), it = [];
    const H = label => it.push({header:true, label}); const I = (label, act, o = {}) => it.push({item:true, label, act, ...o});
    const match = x => !q || x.toLowerCase().includes(q);
    switch (p.kind) {
      case 'rec-menu': { const t = p.type, id = p.id;
        if (t === 'app' || t === 'contact') I('Log interaction', () => this.openLog(t === 'app' ? {appId:id} : {contactId:id}), {icon:'message-square-plus'});
        if (t === 'app') I('Duplicate application', () => this.dupApp(this.app(id)), {icon:'copy'});
        if (t === 'org') I('New application here', () => { const a = this.newApp(this.org(id).name); this.mut(() => {}); this.open('app', a.id); }, {icon:'plus'});
        if (t === 'doc') I('Add a version', () => { const d = M.byId(db.docs, id); this.mut(() => d.versions.push({v:d.versions.length + 1, date:M.TODAY, note:'', file:null})); }, {icon:'plus'});
        I(`Delete ${TYPE_LABEL[t]}…`, () => this.askDelete(t, id), {icon:'trash-2', danger:true}); return it; }
      case 'view-menu': { const V = (db.views[p.ctx] || []).find(x => x.id === p.vid); if (!V) return it;
        if (raw && raw !== V.label) I(`Rename to “${raw}”`, () => this.mut(() => V.label = raw, 'View renamed'), {icon:'pencil'});
        I('Save current filters to this view', () => { const t = this.tk(p.ctx); this.mut(() => Object.assign(V, {f:t.f, tags:t.tags, sort:t.sort, group:t.group, view:t.view}), `“${V.label}” updated`); this.setTk(p.ctx, {}, true); }, {icon:'refresh-cw'});
        I('Delete view', () => { this.withUndo(`View “${V.label}” deleted`, () => rm(db.views[p.ctx], x => x.id === V.id)); this.applyView(p.ctx, {id:'all'}); }, {icon:'trash-2', danger:true}); return it; }
      case 'tag-color': M.TAG_COLORS.forEach(c => I(cap(c), () => this.mut(() => db.tagColors[p.tag] = c), {on:(db.tagColors[p.tag] || 'gray') === c, swatch:`var(--tg-${c}-fg)`})); return it;
      case 'stage-cat': { const st = M.byId(db.stages, p.id); M.STAGE_CATS.forEach(c => I(cap(c), () => this.mut(() => st.cat = c), {on:st.cat === c, sub:{open:'Not yet in process', active:'In process', won:'Closed — success', lost:'Closed — no'}[c]})); return it; }
      case 'cf-type': { const f = db.fields[p.ent].find(x => x.id === p.fid); M.FIELD_TYPES.forEach(([k, l]) => I(l, () => this.mut(() => { f.type = k; if (k === 'select' && !f.options) f.options = []; }), {on:f.type === k})); return it; }
      case 'cf-select': { const r = this.rec({apps:'app', contacts:'contact', orgs:'org', docs:'doc', projects:'project'}[p.ent], p.id); const f = db.fields[p.ent].find(x => x.id === p.fid);
        I('Clear', () => this.mut(() => { r.cf[f.id] = ''; }), {sub:''}); (f.options || []).forEach(o => I(o, () => this.mut(() => { r.cf[f.id] = o; }), {on:r.cf[f.id] === o}));
        I('Edit options…', () => this.go('schema', {schSec:'fields', fieldEnt:p.ent}), {icon:'sliders-horizontal'}); return it; }
      case 'currency': ['EUR', 'USD', 'GBP', 'ILS', 'CHF', 'PLN'].forEach(c => I(c, () => this.mut(() => db.user.currency = c), {on:db.user.currency === c})); return it;
      case 'landing': [['dashboard', 'Dashboard'], ['plan', 'Planner'], ['planner', 'Calendar'], ['pipeline', 'Pipeline']].forEach(([k, l]) => I(l, () => this.mut(() => db.settings.landing = k), {on:db.settings.landing === k})); return it;
      case 'default-cv': I('None', () => this.mut(() => db.user.defaultCv = null), {on:!db.user.defaultCv}); db.docs.filter(d => d.kind === 'CV').forEach(d => I(d.name, () => this.mut(() => db.user.defaultCv = d.id), {on:db.user.defaultCv === d.id, sub:'v' + d.versions.length, icon:'file-text'})); return it;
      case 'doc-kind': { const d = M.byId(db.docs, p.id); db.lists.docKinds.forEach(k => I(k, () => this.mut(() => d.kind = k), {on:d.kind === k})); return it; }
      case 'focus-app': { const r = this.weekRec(p.ws); db.apps.filter(a => M.stageOf(db, a).cat !== 'lost' && M.stageOf(db, a).cat !== 'won' && match(this.appTitle(a) + ' ' + a.role)).sort(recent).slice(0, 10)
        .forEach(a => I(this.appTitle(a), () => this.mut(() => { const i = r.focus.indexOf(a.id); i < 0 ? r.focus.push(a.id) : r.focus.splice(i, 1); }), {on:r.focus.includes(a.id), sub:a.role, icon:'briefcase', keep:true})); return it; }
      case 'tmpl-metric': { const sel = this.state.tSel; const R = db.routineDraft || db.routine; const b = sel && R[sel.d][sel.i]; if (!b) return it;
        const upd = fn => this.mut(() => { if (!db.routineDraft) db.routineDraft = structuredClone(db.routine); fn(db.routineDraft[sel.d][sel.i]); });
        I('No target', () => upd(z => z.target = null), {on:!b.target}); Object.entries(M.METRICS).forEach(([k, l]) => I(cap(l), () => upd(z => z.target = {metric:k, n:(z.target && z.target.n) || 3}), {on:!!(b.target && b.target.metric === k), sub:'auto-counted'})); return it; }
      case 'bulk-stage': { const ids = (this.state.rowSel || {})[p.ctx] || []; db.stages.forEach(st => I(st.name, () => { this.withUndo(`Moved ${ids.length} to ${st.name}`, () => ids.forEach(id => { const a = this.app(id); if (a) a.stageId = st.id; })); }, {})); return it; }
      case 'bulk-tag': { const ids = (this.state.rowSel || {})[p.ctx] || []; const type = ENT_TYPE[p.ctx]; db.tags.filter(match).forEach(t => I(t, () => this.withUndo(`Tagged ${ids.length} “${t}”`, () => ids.forEach(id => { const r = this.rec(type, id); if (r) { r.tags = r.tags || []; if (!r.tags.includes(t)) r.tags.push(t); } })), {icon:'tag'})); return it; }
      case 'widget-cfg': { const w = db.dash.find(x => x.id === p.id); if (!w) return it; const set = (k, v) => this.mut(() => w.cfg[k] = v);
        if (w.type === 'kpi') { H('Metric'); Object.entries(KPI).forEach(([k, l]) => I(l, () => set('metric', k), {on:w.cfg.metric === k, keep:true})); }
        if (w.type === 'chart') { H('Metric'); Object.entries(CHART).forEach(([k, l]) => I(l, () => set('metric', k), {on:w.cfg.metric === k, keep:true})); H('Style'); [['bar', 'Bars'], ['line', 'Line']].forEach(([k, l]) => I(l, () => set('kind', k), {on:(w.cfg.kind || 'bar') === k, keep:true}));
          H('Range'); [[4, '4 weeks'], [7, '7 weeks'], [12, '12 weeks']].forEach(([k, l]) => I(l, () => set('weeks', k), {on:(w.cfg.weeks || 7) === k, keep:true})); }
        if (w.type === 'view') [['apps', 'Applications'], ['contacts', 'Contacts'], ['orgs', 'Organizations'], ['docs', 'Docs']].forEach(([e, l]) => { H(l); this.views(e).forEach(V => I(V.label, () => this.mut(() => { w.cfg.ent = e; w.cfg.view = V.id; }), {on:w.cfg.ent === e && w.cfg.view === V.id, keep:true})); });
        return it; }
    }
    return null;
  },
};

export function install(cmp) {
  Object.keys(methods).forEach(k => { cmp[k] = methods[k].bind(cmp); });
  // ---- wrap core methods ----
  const origMut = cmp.mut; cmp.mut = (fn, t) => { origMut(fn, t); cmp.saveSoon(); };
  const origPop = cmp.buildPop; cmp.buildPop = p => cmp.buildPop2(p) || origPop(p);
  const origAfter = cmp.afterLoad; cmp.afterLoad = () => { origAfter(); const st = cmp.state.db.settings || {}; cmp.setTheme(st.theme || cmp.state.theme);
    if (st.landing && st.landing !== 'dashboard' && cmp.props.screen === 'dashboard' && cmp.state.screen === 'dashboard') cmp.setState({screen:st.landing}); if (st.calView) cmp.setState({plannerMode:st.calView}); };
  const RANK = {due:0, me:1, quiet:2, scheduled:3, them:4, none:5, closed:6};
  const origEnt = cmp.ent; cmp.ent = name => { const E = origEnt(name);
    if (name === 'apps') { E.sorts = {relevance:{label:'Relevance', v: a => { const w = cmp.wA(a); return RANK[w.state] * 1e5 + (w.days == null ? 9e4 : w.days); }}, ...E.sorts, created:{label:'Date added', v: a => -(+(a.appliedOn || a.created || '0').replace(/-/g, ''))}}; E.defSort = 'relevance'; }
    if (name === 'contacts') { E.sorts = {relevance:{label:'Relevance', v: c => { const w = cmp.wC(c); return RANK[w.state] * 1e5 + (w.days == null ? 9e4 : w.days); }}, ...E.sorts}; E.defSort = 'relevance'; }
    if (name === 'orgs') { E.sorts = {...E.sorts, recent:{label:'Most recent application', v: o => -Math.max(0, ...cmp.state.db.apps.filter(a => a.orgId === o.id).map(a => +(a.appliedOn || a.created || '0').replace(/-/g, '')))}}; }
    const fs = ((cmp.state.db.fields || {})[name] || []).filter(f => f.table);
    if (fs.length && E.cols) { E.cols = E.cols.concat(fs.map(f => [f.label, 'minmax(110px,1fr)', null])); const oc = E.cells;
      E.cells = r => oc(r).concat(fs.map(f => ({t:cmp.fmtCf(f, (r.cf || {})[f.id]), fw:400, color:'var(--muted)', dot:false, dotBg:'', dotBd:'', tags:[]}))); E.minExtra = fs.length * 120; }
    return E; };
  const origColl = cmp.collection; cmp.collection = ctx => {
    const vm = origColl(ctx); const ent = ctx === 'pipeline' ? 'apps' : ctx, type = ENT_TYPE[ctx];
    const views = cmp.views(ctx); vm.views = vm.views.map((v, i) => ({...v, hasMenu: !!(views[i] && views[i].custom), menu: ST(e => { cmp.openPop(e, {kind:'view-menu', ctx, vid:views[i].id, search:true, ph:'Rename view', w:260}); cmp.setState(st => ({pop:{...st.pop, q:views[i].label}})); })}));
    const ids = []; const sel = ((cmp.state.rowSel || {})[ctx] || []);
    if (vm.groups) { vm.groups.forEach(g => g.rows.forEach(r => { ids.push(r.id); const on = sel.includes(r.id); Object.assign(r, cbx(on), {rowBg: on ? 'var(--accent-bg)' : 'transparent', toggleSel: ST(() => cmp.toggleRow(ctx, r.id)), del: ST(() => cmp.askDelete(type, r.id))});
        r.cells.forEach(c => { c.tags = (c.tags || []).map(t => typeof t === 'string' ? (ent === 'projects' ? {t, bg:'var(--chip)', fg:'var(--muted)'} : cmp.tagObj(t)) : t); }); }));
      vm.gridCols = '28px ' + vm.gridCols + ' 32px'; vm.minW = (vm.minW || 1000) + 60 + ((cmp.ent(ent).minExtra) || 0); }
    const live = sel.filter(x => ids.includes(x)); const all = ids.length > 0 && live.length === ids.length;
    Object.assign(vm, {allCbBg: all ? 'var(--accent)' : 'transparent', allCbBd: all || live.length ? 'var(--accent)' : 'var(--rule-strong)', allOn: all, someOn: live.length > 0 && !all, toggleAll: () => cmp.setRows(ctx, all ? [] : ids)});
    vm.bulk = {show: live.length > 0, n:`${live.length} selected`, del: () => cmp.bulkDelete(ctx), canStage: ent === 'apps', stagePop: e => cmp.openPop(e, {kind:'bulk-stage', ctx, w:200}), tagPop: e => cmp.openPop(e, {kind:'bulk-tag', ctx, search:true, ph:'Add tag', w:220}), clear: () => cmp.setRows(ctx, [])};
    vm.isDocs = ent === 'docs'; vm.upload = e => cmp.uploadNewDoc(e);
    return vm; };
  const origBuild = cmp.buildVals; cmp.buildVals = () => {
    const v = origBuild(); const s = cmp.state, db = s.db, M = cmp.M, scr = s.screen, wide = s.w >= 1000;
    const navAct = {dashboard:'dashboard', plan:'plan', planner:'calendar', pipeline:'pipeline', stats:'stats', app:'apps', contact:'contacts', org:'orgs', doc:'docs', project:'projects', settings:'settings', schema:'schema'};
    const cur = scr === 'list' ? s.entity : navAct[scr];
    const NI = (key, label, icon, kbd, go, count) => { const on = cur === key; return {label, icon, tip: kbd ? `${label}  (${kbd})` : label, go, count: count ? String(count) : '', bg: on ? 'var(--hover2)' : 'transparent', color: on ? 'var(--text)' : 'var(--muted)', fw: on ? 600 : 500, ic: on ? 'var(--accent)' : 'currentColor'}; };
    const waitN = v.navGroups[0].items[0].count;
    const goals = ((db.weeks || {})[M.WEEK0] || {goals:[]}).goals; const openGoals = goals.filter(g => !g.done).length;
    v.navGroups = [
      {label:'Workspace', items:[NI('dashboard', 'Dashboard', 'layout-dashboard', 'D', () => cmp.go('dashboard'), waitN), NI('plan', 'Planner', 'list-checks', 'E', () => cmp.go('plan'), openGoals), NI('calendar', 'Calendar', 'calendar-range', 'W', () => cmp.go('planner')),
        NI('pipeline', 'Pipeline', 'kanban', 'P', () => cmp.go('pipeline')), NI('docs', 'Docs', 'file-text', 'F', () => cmp.go('list', {entity:'docs'})), NI('stats', 'Stats', 'trending-up', 'S', () => cmp.go('stats'))]},
      v.navGroups[1]];
    v.navGroups[1].items.forEach(it => { const k = {Organizations:'orgs', Contacts:'contacts', Applications:'apps', Projects:'projects'}[it.label]; const on = cur === k; Object.assign(it, {bg: on ? 'var(--hover2)' : 'transparent', color: on ? 'var(--text)' : 'var(--muted)', fw: on ? 600 : 500, ic: on ? 'var(--accent)' : 'currentColor'}); });
    v.navBottom = [NI('schema', 'Fields & lists', 'sliders-horizontal', '', () => cmp.go('schema')), NI('settings', 'Settings', 'settings', ',', () => cmp.go('settings', {setSec: s.setSec || 'profile'}))];
    const u = db.user; v.user = {name:u.name, title:u.title, initials:initials(u.name), hasAvatar: !!u.avatar, avatar:u.avatar || '', noAvatar: !u.avatar, open: () => cmp.go('settings', {setSec:'profile'})};
    v.toggleTheme = ST(() => cmp.setTheme(s.theme === 'dark' ? 'light' : 'dark'));
    v.hasUndo = !!(s.toast && cmp._undo); v.undo = () => cmp._undo && cmp._undo();
    v.isPlan = scr === 'plan'; v.isSettings = scr === 'settings'; v.isSchema = scr === 'schema';
    if (scr === 'planner') v.title = 'Calendar'; if (v.isPlan) v.title = 'Planner'; if (v.isSettings) v.title = 'Settings'; if (v.isSchema) v.title = 'Fields & lists';
    v.dashCtl = {show:false}; v.calRoutine = scr === 'planner' ? () => cmp.go('plan', {planTab:'routine'}) : null; v.isCalendar = scr === 'planner';
    if (v.isDash) { v.DW = cmp.dashVm2(); const e = v.DW.edit; Object.assign(v.DW, {show:true, editLabel: e ? 'Done' : 'Customize', editIcon: e ? 'check' : 'pencil', editBg: e ? 'var(--accent)' : 'var(--surface)', editFg: e ? 'var(--on-accent)' : 'var(--text)', editBd: e ? 'transparent' : 'var(--rule)'});
      v.DW.widgets.forEach(w => { w.notNote = !w.isNote; w.notEdit = !w.edit; }); }
    if (v.isPlan) { v.PL = cmp.planVm2(); v.PL.goRoutine = () => cmp.setState({planTab:'routine'}); v.PL.noSel = !v.PL.hasSel; }
    if (v.isSettings) v.ST = cmp.settingsVm();
    if (v.isSchema) v.SC = cmp.schemaVm();
    const detail = {app:v.isApp, contact:v.isContact, org:v.isOrg, doc:v.isDoc, project:v.isProject}[scr];
    v.recMenu = detail ? e => cmp.openPop(e, {kind:'rec-menu', type:scr, id:s.recId, w:230}) : null; v.hasRecMenu = !!detail;
    if (v.isApp) { const a = cmp.app(s.recId); v.A.cf = cmp.cfVm('apps', a); v.A.tags = cmp.tagsOf(a); v.A.del = () => cmp.askDelete('app', a.id);
      v.A.docs = a.docs.map(x => { const d = M.byId(db.docs, x.doc); if (!d) return null; const ver = d.versions.find(z => z.v === x.v) || {}; return {name:d.name, v:'v' + x.v, kind:d.kind, hasFile: !!ver.file, go: () => cmp.open('doc', d.id)}; }).filter(Boolean); }
    if (v.isContact) { const c = cmp.con(s.recId); v.C.cf = cmp.cfVm('contacts', c); v.C.tags = cmp.tagsOf(c); }
    if (v.isOrg) { const o = cmp.org(s.recId); v.O.cf = cmp.cfVm('orgs', o); v.O.tags = cmp.tagsOf(o); }
    if (v.isProject) { const p = M.byId(db.projects, s.recId); v.Pj.cf = cmp.cfVm('projects', p); }
    if (v.isDoc) { const d = M.byId(db.docs, s.recId); const pinnedOf = ver => db.apps.filter(a => (a.cv && a.cv.doc === d.id && a.cv.v === ver.v) || a.docs.some(x => x.doc === d.id && x.v === ver.v));
      v.Dd.versions = d.versions.slice().reverse().map(ver => { const pinned = pinnedOf(ver); const r = pinned.filter(a => M.responded(db, a)).length;
        return {v:'v' + ver.v, date:M.fmtD(ver.date), note:ver.note || '', onNote: e => { const x = e.target.value; cmp.mut(() => ver.note = x); }, n:String(pinned.length), latest: ver.v === d.versions.length,
          rate: d.kind === 'CV' && pinned.length ? `${Math.round(100 * r / pinned.length)}%` : '—', bar: d.kind === 'CV' && pinned.length ? Math.round(100 * r / pinned.length) + '%' : '0%',
          pinned: pinned.map(a => ({label:cmp.appTitle(a), go: () => cmp.open('app', a.id)})), file:cmp.fileVm(ver.file), upload: e => cmp.attachFile(e, d, ver),
          removeFile: () => cmp.withUndo(`Removed ${ver.file ? ver.file.name : 'file'}`, () => { ver.file = null; }),
          canDel: d.versions.length > 1, del: () => cmp.withUndo(`v${ver.v} deleted`, () => { rm(d.versions, x => x === ver); db.apps.forEach(a => { if (a.cv && a.cv.doc === d.id && a.cv.v === ver.v) a.cv = null; rm(a.docs, x => x.doc === d.id && x.v === ver.v); }); })}; });
      const L = d.versions[d.versions.length - 1]; v.Dd.latestFile = cmp.fileVm(L.file); v.Dd.latestV = 'v' + L.v; v.Dd.kindPop = e => cmp.openPop(e, {kind:'doc-kind', id:d.id, w:200});
      v.Dd.newFromFile = e => cmp.newVersionFromFile(e, d); v.Dd.noLatestFile = !L.file; v.Dd.attachLatest = e => cmp.attachFile(e, d, L); v.Dd.versions.forEach(x => { x.noFile = !x.file.has; }); v.Dd.cf = cmp.cfVm('docs', d); v.Dd.isDefault = db.user.defaultCv === d.id; v.Dd.canDefault = d.kind === 'CV' && db.user.defaultCv !== d.id;
      v.Dd.makeDefault = () => cmp.mut(() => db.user.defaultCv = d.id, 'Set as your default CV'); }
    if (s.confirm) v.confirm = {...s.confirm, yes: () => { const r = s.confirm.run; cmp.setState({confirm:null}); r(); }, no: () => cmp.setState({confirm:null})};
    v.hasConfirm = !!s.confirm;
    if (s.gallery) v.gallery = {items:cmp.galleryVm(), close: () => cmp.setState({gallery:false})}; v.hasGallery = !!s.gallery;
    v.popItems = (v.popItems || []).map(x => ({...x, color: x.danger ? 'var(--danger)' : x.color, hasSwatch: !!x.swatch, swatch:x.swatch || ''}));
    return v; };
}
