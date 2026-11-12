// JobTracker v3 — archive, notifications inbox, calendar sync, phone layout. Installed after jt-more.js.
import { ST, H0, HH } from './jt-app.js';
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
const SEG_ON = {bg:'var(--seg)', color:'var(--seg-fg)'}, SEG_OFF = {bg:'transparent', color:'var(--muted)'};
const seg = on => on ? SEG_ON : SEG_OFF;
const sw = on => ({swBg: on ? 'var(--accent)' : 'var(--rule-strong)', swX: on ? '14px' : '2px', on});
const TYPE_ENT = {app:'apps', contact:'contacts', org:'orgs', doc:'docs', project:'projects'};
const ENT_TYPE = {pipeline:'app', apps:'app', contacts:'contact', orgs:'org', docs:'doc', projects:'project'};
const PROV = [['google', 'Google Calendar', 'OAuth · two-way'], ['outlook', 'Outlook / Microsoft 365', 'OAuth · two-way'], ['apple', 'Apple iCloud', 'CalDAV · app-specific password']];

const methods = {
  dayOrder() { return (this.state.db.settings || {}).weekStart === 'sun' ? [6, 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6]; },
  setWeekStartPref(sun) { const db = this.state.db, M = this.M; const cur = db.settings.weekStart === 'sun'; if (cur === sun) return;
    const shift = sun ? -1 : 1; const W = {}; Object.entries(db.weeks || {}).forEach(([k, w]) => { W[M.addDays(k, shift)] = w; }); db.weeks = W;
    db.settings.weekStart = sun ? 'sun' : 'mon'; M.setWeekStart(sun); this.mut(() => this.ensureWeek(M.WEEK0), `Weeks now start on ${sun ? 'Sunday' : 'Monday'}`);
    this.setState({weekStart:M.WEEK0, planWeek:M.WEEK0}); },
  initV3() {
    const db = this.state.db, M = this.M;
    if (!this._wsInit) { this._wsInit = true; const sun = (db.settings || {}).weekStart === 'sun'; M.setWeekStart(sun); if (this.state.weekStart !== M.WEEK0) setTimeout(() => this.setState({weekStart:M.WEEK0}), 0); }
    db.sync = db.sync || {google:{connected:true, email:(db.user.email || 'you@example.com'), cal:'Job search', push:{interviews:true, blocks:false}, pull:true, last:'11:32'}, outlook:{connected:false}, apple:{connected:false}};
    db.extEvents = db.extEvents || [{date:'2026-11-10', s:'19:00', e:'21:00', title:'Dinner'}, {date:'2026-11-11', s:'17:30', e:'18:30', title:'Dentist'}, {date:'2026-11-12', s:'08:00', e:'08:45', title:'Gym'}, {date:'2026-11-13', s:'12:00', e:'13:00', title:'Lunch with Ravi'}, {date:'2026-11-14', s:'11:00', e:'14:00', title:'Busy'}];
    db.notif = db.notif || {read:{}, dismissed:{}};
  },

  // ================= archive =================
  setArchived(type, ids, on) {
    const n = ids.length; const one = n === 1 ? `“${this.recName(type, ids[0])}”` : `${n} records`;
    this.withUndo(on ? `Archived ${one}` : `Restored ${one}`, () => ids.forEach(id => { const r = this.rec(type, id); if (r) r.archived = on ? this.M.TODAY : null; }));
  },
  closedOn(a) { const M = this.M, db = this.state.db; const l = M.lastInter(db, i => i.appId === a.id); const st = a.steps.map(s => s.date).filter(Boolean).sort().pop();
    return [l && l.date, st].filter(Boolean).sort().pop() || a.appliedOn || a.created; },
  archiveVm() {
    const s = this.state, db = this.state.db, M = this.M; const tab = s.arcTab || 'apps', f = s.arcF || 'finished';
    const finished = a => ['won', 'lost'].includes(M.stageOf(db, a).cat) || !!a.archived;
    const counts = {apps: db.apps.filter(finished).length, contacts: db.contacts.filter(r => r.archived).length, orgs: db.orgs.filter(r => r.archived).length, docs: db.docs.filter(r => r.archived).length, projects: db.projects.filter(r => r.archived).length};
    const v = {tabs: [['apps', 'Finished applications'], ['contacts', 'Contacts'], ['orgs', 'Organizations'], ['docs', 'Docs'], ['projects', 'Projects']].map(([k, l]) => ({label:`${l} ${counts[k]}`, ...seg(tab === k), go: () => this.setState({arcTab:k})})), isApps: tab === 'apps', isOther: tab !== 'apps'};
    if (v.isApps) {
      const all = db.apps.filter(finished);
      const pred = {finished: () => true, won: a => M.stageOf(db, a).cat === 'won', lost: a => M.stageOf(db, a).cat === 'lost', archived: a => !!a.archived, open: a => !['won', 'lost'].includes(M.stageOf(db, a).cat)}[f];
      v.filters = [['finished', 'All', all.length], ['won', 'Accepted', all.filter(a => M.stageOf(db, a).cat === 'won').length], ['lost', 'Rejected & closed', all.filter(a => M.stageOf(db, a).cat === 'lost').length], ['archived', 'Archived', all.filter(a => a.archived).length], ['open', 'Archived while open', all.filter(a => !['won', 'lost'].includes(M.stageOf(db, a).cat)).length]]
        .map(([k, l, n]) => ({label:`${l} ${n}`, ...seg(f === k), go: () => this.setState({arcF:k})}));
      const days = all.map(a => a.appliedOn ? M.between(a.appliedOn, this.closedOn(a)) : null).filter(x => x != null && x >= 0).sort((x, y) => x - y);
      const iv = all.filter(a => a.steps.some(x => x.status === 'done')).length;
      v.kpis = [{label:'Finished', value:String(all.length), sub:'closed, rejected, accepted or archived'}, {label:'Reached an interview', value: all.length ? Math.round(100 * iv / all.length) + '%' : '–', sub:`${iv} of ${all.length}`},
        {label:'Median time to outcome', value: days.length ? days[Math.floor(days.length / 2)] + 'd' : '–', sub:'applied → last activity'}, {label:'Archived', value:String(all.filter(a => a.archived).length), sub:'hidden from lists and dashboards'}];
      const rows = all.filter(pred).sort((x, y) => this.closedOn(y).localeCompare(this.closedOn(x)));
      v.rows = rows.map(a => { const st = M.stageOf(db, a), cv = this.catv(st.cat); const done = a.steps.filter(x => x.status === 'done'); const last = M.lastInter(db, i => i.appId === a.id); const c = this.closedOn(a);
        return {title:this.appTitle(a), sub:a.role, stage:st.name, dotBg:cv[0], dotBd:cv[1], badgeBg: st.cat === 'won' ? 'var(--accent-bg)' : 'var(--chip)', badgeFg: st.cat === 'won' ? 'var(--accent-ink)' : 'var(--muted)',
          dates: a.appliedOn ? `${M.fmtD(a.appliedOn)} → ${M.fmtD(c)}` : `Ended ${M.fmtD(c)}`, dur: a.appliedOn ? `${M.between(a.appliedOn, c)}d` : '', steps: done.length ? `${done.length} step${done.length === 1 ? '' : 's'} · furthest: ${done[done.length - 1].kind}` : 'No interviews',
          last: last ? last.summary : '', isArch: !!a.archived, archLabel: a.archived ? 'Restore' : 'Archive', archIcon: a.archived ? 'archive-restore' : 'archive',
          toggle: ST(() => this.setArchived('app', [a.id], !a.archived)), open: () => this.open('app', a.id)}; });
      v.none = v.rows.length === 0;
      const unarch = all.filter(a => !a.archived && ['won', 'lost'].includes(M.stageOf(db, a).cat));
      v.canArchAll = unarch.length > 0; v.archAllLabel = `Archive ${unarch.length} finished`; v.archAll = () => this.setArchived('app', unarch.map(a => a.id), true);
    } else {
      const type = ENT_TYPE[tab]; const L = {contacts:db.contacts, orgs:db.orgs, docs:db.docs, projects:db.projects}[tab].filter(r => r.archived);
      v.rows = L.map(r => ({title:r.name, sub: type === 'contact' ? r.role : type === 'org' ? r.kind : type === 'doc' ? r.kind : (r.desc || ''), when:`Archived ${M.fmtD(r.archived)}`,
        restore: ST(() => this.setArchived(type, [r.id], false)), del: ST(() => this.askDelete(type, r.id)), open: () => this.open(type, r.id)}));
      v.none = v.rows.length === 0;
    }
    return v;
  },

  // ================= notifications =================
  notifs() {
    const db = this.state.db, M = this.M, T = M.TODAY; const R = (db.settings || {}).remind || {}; const out = [];
    const add = (id, o) => { if (!db.notif.dismissed[id]) out.push({id, ...o}); };
    const D = this.dashVm();
    if (R.digest) add('digest:' + T, {icon:'sun', kind:'Digest', title:'Your morning digest', sub:`${D.waitingMe.length} replies owed · ${D.follow.filter(f => f.overdue).length} follow-ups due · ${D.upcoming.filter(u => u.rel === 'Today').length} interview today`, when:`Today ${R.digestTime}`, key:`${T} ${R.digestTime}`, go: () => this.go('dashboard')});
    if (R.interviews) db.apps.forEach(a => a.steps.forEach(st => { if (st.date && st.status !== 'done' && st.date >= T && st.date <= M.addDays(T, 1))
      add('iv:' + st.id, {icon:'calendar-check', kind:'Interview', title:`${st.kind} · ${this.appTitle(a)}`, sub: st.time ? `${M.rel(st.date)} at ${st.time} · ${st.dur} min` : `Due ${M.rel(st.date).toLowerCase()}`, when: M.rel(st.date), key:`${T} 07:00`, go: () => this.open('app', a.id)}); }));
    if (R.followups) {
      D.follow.filter(f => f.overdue).forEach(f => add(`fu:${f.r.id}:${f.r.followUp}`, {icon:'bell', kind:'Follow-up', title:`Follow up with ${f.title}`, sub: f.age === 'Today' ? 'Due today' : f.age, when:'Today', key:`${T} 08:00`, go:f.open}));
      D.quiet.forEach(q => add(`q:${q.title}:${q.days}`, {icon:'alarm-clock', kind:'Quiet', title:`${q.title} has gone quiet`, sub:`No reply in ${q.days} days — nudge or let it go`, when:'Today', key:`${T} 08:00`, go:q.open}));
    }
    D.waitingMe.forEach(r => add(`me:${r.title}:${r.days}`, {icon:'reply', kind:'Reply', title:`${r.title} — your move`, sub:r.note, when: r.days === 0 ? 'Today' : `${r.days}d ago`, key:`${M.addDays(T, -r.days)} 12:00`, go:r.open}));
    if (R.weekly) add('wk:' + M.WEEK0, {icon:'list-checks', kind:'Planning', title:'Plan your week', sub:'Review last week and set this week’s goals', when:'Mon 08:30', key:`${M.WEEK0} 08:30`, go: () => this.go('plan')});
    return out.sort((x, y) => y.key.localeCompare(x.key));
  },
  inboxVm() {
    const db = this.state.db; const all = this.notifs(); const unread = all.filter(n => !db.notif.read[n.id]); const tab = this.state.inboxTab || 'all';
    const mark = (ids, on) => { ids.forEach(id => { if (on) db.notif.read[id] = 1; else delete db.notif.read[id]; }); this.mut(() => {}); };
    const list = tab === 'unread' ? unread : all;
    return {unreadN: unread.length ? String(unread.length) : '', hasUnread: unread.length > 0,
      tabs: [['all', `All ${all.length}`], ['unread', `Unread ${unread.length}`]].map(([k, l]) => ({label:l, ...seg(tab === k), go: () => this.setState({inboxTab:k})})),
      items: list.map(n => { const r = !!db.notif.read[n.id]; return {...n, unread: !r, fw: r ? 400 : 600, bg: r ? 'transparent' : 'var(--accent-bg)',
        open: () => { db.notif.read[n.id] = 1; this.mut(() => {}); this.setState({inbox:false}); n.go(); },
        toggleRead: ST(() => mark([n.id], r ? false : true)), readTip: r ? 'Mark as unread' : 'Mark as read',
        dismiss: ST(() => this.mut(() => { db.notif.dismissed[n.id] = 1; }))}; }),
      none: list.length === 0, markAll: () => mark(all.map(n => n.id), true), settings: () => { this.setState({inbox:false}); this.go('settings', {setSec:'remind'}); },
      close: () => this.setState({inbox:false})};
  },

  // ================= calendar sync =================
  syncVm() {
    const db = this.state.db; const S = db.sync;
    return {providers: PROV.map(([k, name, how]) => { const p = S[k]; const on = !!p.connected;
      const tg = (path, label) => { const [a, b] = path.split('.'); const val = b ? p[a] && p[a][b] : p[a]; return {label, ...sw(!!val), toggle: () => this.mut(() => { if (b) { p[a] = p[a] || {}; p[a][b] = !val; } else p[a] = !val; })}; };
      return {key:k, name, how, connected:on, notConnected:!on, email:p.email || '', cal:p.cal || 'Job search', last:p.last ? `Last synced today ${p.last}` : '',
        connect: () => this.mut(() => { Object.assign(p, {connected:true, email:db.user.email || 'you@example.com', cal:'Job search', push:{interviews:true, blocks:false}, pull:true, last:new Date().toTimeString().slice(0, 5)}); }, `${name} connected`),
        disconnect: () => this.ask(`Disconnect ${name}?`, 'Events JobTracker added to that calendar stay there; busy times from it stop showing in your Calendar.', 'Disconnect', () => this.withUndo(`${name} disconnected`, () => { S[k] = {connected:false}; })),
        syncNow: () => this.mut(() => { p.last = new Date().toTimeString().slice(0, 5); }, `${name} synced`),
        toggles: [tg('push.interviews', 'Add interview steps to this calendar'), tg('push.blocks', 'Add Calendar blocks (outreach, prep…)'), tg('pull', 'Show busy times from this calendar')]}; }),
      ics: () => this.exportIcs(), copyLink: () => { try { navigator.clipboard.writeText('webcal://jobtracker.app/feed/sam-okafor-7f3k2.ics'); this.toast('Subscribe link copied'); } catch (e) { this.toast('Couldn’t copy — select the link instead'); } },
      feed:'webcal://jobtracker.app/feed/sam-okafor-7f3k2.ics'};
  },
  exportIcs() {
    const db = this.state.db, M = this.M; const end = M.addDays(M.TODAY, 28); const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//JobTracker//EN', 'CALSCALE:GREGORIAN'];
    const dt = (d, m) => d.replace(/-/g, '') + 'T' + String(Math.floor(m / 60)).padStart(2, '0') + String(m % 60).padStart(2, '0') + '00';
    const esc = t => String(t).replace(/[\\,;]/g, x => '\\' + x).replace(/\n/g, '\\n'); let n = 0;
    db.apps.forEach(a => a.steps.forEach(st => { if (st.date && st.date >= M.TODAY && st.date <= end) { n++; const s0 = st.time ? M.toMin(st.time) : null;
      L.push('BEGIN:VEVENT', `UID:${st.id}@jobtracker`, s0 != null ? `DTSTART:${dt(st.date, s0)}` : `DTSTART;VALUE=DATE:${st.date.replace(/-/g, '')}`, s0 != null ? `DTEND:${dt(st.date, s0 + (st.dur || 60))}` : '', `SUMMARY:${esc(st.kind + ' · ' + this.appTitle(a))}`, `DESCRIPTION:${esc(a.role)}`, 'END:VEVENT'); } }));
    db.blocks.forEach(b => { if (b.date >= M.TODAY && b.date <= end) { n++; L.push('BEGIN:VEVENT', `UID:${b.id}@jobtracker`, `DTSTART:${dt(b.date, b.start)}`, `DTEND:${dt(b.date, b.end)}`, `SUMMARY:${esc(b.focus)}`, 'END:VEVENT'); } });
    L.push('END:VCALENDAR');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([L.filter(Boolean).join('\r\n')], {type:'text/calendar'})); a.download = 'jobtracker.ics'; document.body.appendChild(a); a.click(); a.remove();
    this.toast(`Exported ${n} events for the next 4 weeks`);
  },
};

export function install(cmp) {
  Object.keys(methods).forEach(k => { cmp[k] = methods[k].bind(cmp); });
  const origGo = cmp.go; cmp.go = (sc, ex) => { cmp.setState({inbox:false, more:false}); origGo(sc, ex); };
  const origKey = cmp.onKey; cmp.onKey = e => { if (e.key === 'Escape' && (cmp.state.inbox || cmp.state.more) && !cmp.state.pop) { cmp.setState({inbox:false, more:false}); return; } origKey(e); };
  const origAfter = cmp.afterLoad; cmp.afterLoad = () => { cmp.initV3(); origAfter(); };
  const origEnt = cmp.ent; cmp.ent = name => { const E = origEnt(name); const show = !!((cmp.state.showArch || {})[name]); E.items = E.items.filter(r => show ? !!r.archived : !r.archived); return E; };
  const origDash = cmp.dashVm; cmp.dashVm = () => { const db = cmp.state.db; const keep = {apps:db.apps, contacts:db.contacts}; db.apps = db.apps.filter(a => !a.archived); db.contacts = db.contacts.filter(c => !c.archived);
    try { return origDash(); } finally { db.apps = keep.apps; db.contacts = keep.contacts; } };
  const origColl = cmp.collection; cmp.collection = ctx => { const vm = origColl(ctx); const ent = ctx === 'pipeline' ? 'apps' : ctx, type = ENT_TYPE[ctx]; const db = cmp.state.db;
    const list = {apps:db.apps, contacts:db.contacts, orgs:db.orgs, docs:db.docs, projects:db.projects}[ent]; const n = list.filter(r => r.archived).length; const on = !!((cmp.state.showArch || {})[ent]);
    vm.arch = {label: on ? `Showing archived · ${n}` : `Archived ${n}`, has: n > 0 || on, bg: on ? 'var(--accent-bg)' : 'transparent', fg: on ? 'var(--accent-ink)' : 'var(--muted)', toggle: () => cmp.setState(s => ({showArch:{...s.showArch, [ent]:!on}, rowSel:{}}))};
    vm.bulk.archive = () => { const ids = (cmp.state.rowSel || {})[ctx] || []; cmp.setArchived(type, ids, !on); cmp.setRows(ctx, []); }; vm.bulk.archLabel = on ? 'Restore' : 'Archive';
    if (vm.groups) vm.groups.forEach(g => g.rows.forEach(r => { r.c0 = (r.cells[0] || {}).t || ''; r.c1 = (r.cells[1] || {}).t || ''; r.c2 = (r.cells[2] || {}).t || ''; r.c3 = (r.cells[3] || {}).t || ''; }));
    return vm; };
  const origPop = cmp.buildPop; cmp.buildPop = p => { const it = origPop(p); if (p.kind === 'rec-menu') { const r = cmp.rec(p.type, p.id); if (r) { const i = it.findIndex(x => x.danger);
    it.splice(i < 0 ? it.length : i, 0, {item:true, label: r.archived ? 'Restore from archive' : 'Archive', icon: r.archived ? 'archive-restore' : 'archive', act: () => cmp.setArchived(p.type, [p.id], !r.archived)}); } } return it; };
  const origSet = cmp.settingsVm; cmp.settingsVm = () => { const v = origSet(); const sec = cmp.state.setSec || 'profile';
    if (v.isCal) { const sun = cmp.state.db.settings.weekStart === 'sun'; v.weekStarts = [['Sunday', true], ['Monday', false]].map(([l, x]) => ({label:l, ...seg(sun === x), go: () => cmp.setWeekStartPref(x)})); }
    v.secs.splice(3, 0, {label:'Calendar sync', icon:'refresh-cw', ...seg(sec === 'sync'), go: () => cmp.setState({setSec:'sync'})}); v.isSync = sec === 'sync'; if (v.isSync) v.SY = cmp.syncVm(); return v; };
  const origBuild = cmp.buildVals; cmp.buildVals = () => {
    cmp.initV3(); const v = origBuild(); const s = cmp.state, db = s.db, M = cmp.M, scr = s.screen;
    v.isMobile = s.w < 720; if (v.isMobile && v.P && v.P.isDay) v.P.hasPanel = false;
    const on = scr === 'archive'; v.navGroups[1].items.push({label:'Archive', icon:'archive', tip:'Archive', go: () => cmp.go('archive'), count:'', bg: on ? 'var(--hover2)' : 'transparent', color: on ? 'var(--text)' : 'var(--muted)', fw: on ? 600 : 500, ic: on ? 'var(--accent)' : 'currentColor'});
    v.isArchive = on; if (on) { v.title = 'Archive'; v.AR = cmp.archiveVm(); }
    // archived banner on detail pages
    const typ = {app:'app', contact:'contact', org:'org', doc:'doc', project:'project'}[scr]; const rec = typ && cmp.rec(typ, s.recId);
    v.archBanner = {show: !!(rec && rec.archived), text: rec && rec.archived ? `Archived on ${M.fmtD(rec.archived)} — hidden from lists and the dashboard.` : '', restore: () => cmp.setArchived(typ, [s.recId], false)};
    // inbox
    v.IN = cmp.inboxVm(); v.inboxOpen = !!s.inbox; v.toggleInbox = ST(() => cmp.setState(st => ({inbox:!st.inbox, pop:null})));
    // calendar: external busy events
    if (v.P && v.P.days) { const S = db.sync; const pulling = ['google', 'outlook', 'apple'].some(k => S[k].connected && S[k].pull);
      v.P.days.forEach(d => { d.ext = !pulling ? [] : db.extEvents.filter(e => e.date === d.date).map(e => { const s0 = M.toMin(e.s), e0 = M.toMin(e.e); return {title:e.title, time:`${e.s}–${e.e}`, top:(s0 - H0 * 60) / 60 * HH, h:Math.max(16, (e0 - s0) / 60 * HH - 2)}; }); });
      const g = ['google', 'outlook', 'apple'].find(k => S[k].connected); v.calSync = g ? {label:`${{google:'Google', outlook:'Outlook', apple:'iCloud'}[g]} · synced ${S[g].last || ''}`, go: () => cmp.go('settings', {setSec:'sync'})} : {label:'Connect calendar', go: () => cmp.go('settings', {setSec:'sync'})}; }
    // phone: tab bar + more sheet
    const T = (key, label, icon, go) => { const a = key === scr || (key === 'list' && scr === 'list'); return {label, icon, go, color: a ? 'var(--accent-ink)' : 'var(--muted)'}; };
    v.tabs = [T('dashboard', 'Home', 'layout-dashboard', () => cmp.go('dashboard')), T('plan', 'Planner', 'list-checks', () => cmp.go('plan')), T('planner', 'Calendar', 'calendar-range', () => cmp.go('planner')), T('pipeline', 'Pipeline', 'kanban', () => cmp.go('pipeline')),
      {label:'More', icon:'ellipsis', go: () => cmp.setState({more:true}), color: ['list', 'stats', 'settings', 'schema', 'archive', 'app', 'contact', 'org', 'doc', 'project'].includes(scr) ? 'var(--accent-ink)' : 'var(--muted)'}];
    v.moreOpen = !!s.more; v.closeMore = () => cmp.setState({more:false});
    v.moreItems = [...v.navGroups[0].items.filter(x => ['Docs', 'Stats'].includes(x.label)), ...v.navGroups[1].items, ...v.navBottom].map(x => ({...x, go: () => { cmp.setState({more:false}); x.go(); }}));
    return v; };
}
