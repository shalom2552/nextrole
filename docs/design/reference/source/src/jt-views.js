// JobTracker view-models — everything the template reads. Installed onto the DC instance.
import { H0, H1, HH, ST, TYPE_ICON, initials, first } from './jt-app.js';
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
const segs = (n, of) => Array.from({length: Math.min(of, 12)}, (_, i) => ({bg: i < n ? 'var(--accent)' : 'transparent', bd: i < n ? 'var(--accent)' : 'var(--rule-strong)'}));
const cb = done => ({cbBg: done ? 'var(--accent)' : 'transparent', cbBd: done ? 'var(--accent)' : 'var(--rule-strong)', tColor: done ? 'var(--faint)' : 'var(--text)', deco: done ? 'line-through' : 'none'});
const SHORT = {messages:'msg', applications:'apps', followups:'f-up'};
const recent = (x, y) => ((y.appliedOn || y.created || '') + '').localeCompare((x.appliedOn || x.created || '') + '');

const methods = {
  // ---------- lifecycle ----------
  afterLoad() {
    const p = this.props, s = this.state, db = s.db;
    const defs = {app:'a1', contact:'c1', org:'o1', doc:'d1', project:'p1'};
    if (defs[s.screen] && !s.recId) this.setState({recId: defs[s.screen]});
    if (p.openLog) this.openLog({appId:'a1'});
    if (p.selectBlock) { const b = db.blocks.find(b => b.date === '2026-11-11' && b.focus === 'Interview prep'); if (b) this.setState({sel:{kind:'block', id:b.id}}); }
    this._key = e => this.onKey(e); this._mv = e => this.plMove(e); this._up = e => this.plUp(e);
    if (p.keys !== false) window.addEventListener('keydown', this._key);
    window.addEventListener('pointermove', this._mv); window.addEventListener('pointerup', this._up);
    if (this.rootRef.current && window.ResizeObserver) { this._ro = new ResizeObserver(([en]) => { const w = Math.round(en.contentRect.width); if (Math.abs(w - this.state.w) > 8) this.setState({w}); }); this._ro.observe(this.rootRef.current); }
  },
  teardown() { window.removeEventListener('keydown', this._key); window.removeEventListener('pointermove', this._mv); window.removeEventListener('pointerup', this._up); this._ro && this._ro.disconnect(); },
  onUpdate(pp, ps) {
    const s = this.state;
    if (pp.theme !== this.props.theme && this.props.theme) this.setState({theme: this.props.theme});
    if (pp.screen !== this.props.screen && this.props.screen) this.go(this.props.screen, {recId: {app:'a1',contact:'c1',org:'o1',doc:'d1',project:'p1'}[this.props.screen] || null});
    if (s.palette && !ps.palette) setTimeout(() => this.palRef.current && this.palRef.current.focus(), 0);
    if (s.pop && s.pop !== ps.pop && s.pop.search && (!ps.pop || ps.pop.kind !== s.pop.kind || ps.pop.x !== s.pop.x)) setTimeout(() => this.popRef.current && this.popRef.current.focus(), 0);
  },

  // ---------- planner drag ----------
  itemRange(ref) { const M = this.M; if (ref.kind === 'block') { const b = this.blk(ref.id); return {date:b.date, start:b.start, end:b.end}; }
    const s = this.app(ref.appId).steps.find(x => x.id === ref.id); const st = M.toMin(s.time); return {date:s.date, start:st, end:st + s.dur}; },
  setRange(ref, r) { const M = this.M; if (ref.kind === 'block') { const b = this.blk(ref.id); Object.assign(b, {date:r.date, start:r.start, end:r.end, edited:true}); }
    else { const s = this.app(ref.appId).steps.find(x => x.id === ref.id); s.date = r.date; s.time = M.hm(r.start); s.dur = r.end - r.start; } },
  plDown(e, ref) { if (e.button !== 0) return; e.stopPropagation(); const mode = e.target.closest && e.target.closest('[data-resize]') ? 'resize' : 'move'; this.drag = {ref, mode, x:e.clientX, y:e.clientY, orig:this.itemRange(ref), moved:false}; },
  plMove(e) { const d = this.drag; if (!d) return; const sc = this.scale(); const dx = (e.clientX - d.x) / sc, dy = (e.clientY - d.y) / sc;
    if (!d.moved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return; d.moved = true; const dm = Math.round(dy / HH * 4) * 15; const days = this._days || []; const g = this.gridRef.current; const colW = g ? g.offsetWidth / Math.max(1, days.length) : 120; const o = d.orig; let r;
    if (d.mode === 'resize') r = {date:o.date, start:o.start, end:Math.min(H1*60, Math.max(o.start + 15, o.end + dm))};
    else { const dur = o.end - o.start; const st = Math.min(H1*60 - dur, Math.max(H0*60, o.start + dm)); const i0 = days.indexOf(o.date); const i = Math.min(days.length - 1, Math.max(0, i0 + Math.round(dx / colW))); r = {date: i0 < 0 ? o.date : days[i], start:st, end:st + dur}; }
    this.setRange(d.ref, r); this.setState(s => ({tick: s.tick + 1})); },
  plUp() { const d = this.drag; if (!d) return; this.drag = null; const M = this.M; if (!d.moved) { this.setState({sel:d.ref}); return; }
    const r = this.itemRange(d.ref); this.toast(`${d.mode === 'resize' ? 'Resized' : 'Moved'} · ${M.fmtDW(r.date)} ${M.hm(r.start)}–${M.hm(r.end)}`); },
  plDbl(e, date) { if (e.target !== e.currentTarget) return; const M = this.M; const r = e.currentTarget.getBoundingClientRect(); const y = (e.clientY - r.top) / this.scale();
    const start = Math.min(H1*60 - 60, H0*60 + Math.round(y / HH * 2) * 30); const b = {id:M.uid('b'), date, start, end:start + 60, focus:'New block', target:null, notes:'', links:[], done:false};
    this.mut(db => db.blocks.push(b)); this.setState({sel:{kind:'block', id:b.id}}); },
  compContact() { const s = this.state; if (s.comp.contactId) return s.comp.contactId; if (s.screen === 'contact') return s.recId;
    if (s.screen === 'app') { const a = this.app(s.recId); if (!a) return null; const l = this.M.lastInter(s.db, i => i.appId === a.id && i.contactId); return l ? l.contactId : (a.contacts[0] || null); } return null; },

  // ---------- shared bits ----------
  taskVm(t) { const db = this.state.db; const a = t.appId && this.app(t.appId); const b = t.blockId && this.blk(t.blockId);
    return {title:t.title, done:t.done, ...cb(t.done), sub: a ? this.appTitle(a) : (b ? b.focus : ''), recur:t.recur || '', toggle: ST(() => this.mut(() => t.done = !t.done, t.done ? null : 'Task done')),
      onTitle: e => { const v = e.target.value; this.mut(() => t.title = v); }, remove: ST(() => this.mut(() => db.tasks.splice(db.tasks.indexOf(t), 1)))}; },
  timeline(list, showCtx) { const M = this.M, db = this.state.db;
    return list.slice().sort((x, y) => (y.date + y.time) < (x.date + x.time) ? -1 : 1).map(i => { const c = i.contactId && this.con(i.contactId); const a = i.appId && this.app(i.appId); const them = i.who === 'them';
      return {date:M.fmtD(i.date), time:i.time, icon:TYPE_ICON[i.type], ibg: them ? 'var(--accent-bg)' : 'var(--chip)', ic: them ? 'var(--accent-ink)' : 'var(--muted)',
        whoLabel: them ? `${c ? c.name : (a ? this.appTitle(a) : 'They')} → You` : `You → ${c ? c.name : (a ? this.appTitle(a) : '—')}`, typeLabel: cap(i.type), summary:i.summary,
        flag: i.fu ? 'Follow-up' : (i.sys ? 'Applied' : ''), ctx: showCtx && a ? this.appTitle(a) : (showCtx === 'contact' && c ? c.name : ''), go: a && showCtx ? () => this.open('app', a.id) : (c ? () => this.open('contact', c.id) : null), del: ST(() => this.askDelete('inter', i.id))}; }); },
  compVm(appId, contactId) { const s = this.state, M = this.M; const c = s.comp; const cid = contactId || this.compContact(); const con = cid && this.con(cid); const nm = con ? first(con.name) : 'them';
    const save = () => { const text = c.text.trim(); if (!text) return; this.quickLog({type:c.type, who:c.who, contactId:cid, appId:appId || null, summary:text}, `Logged · now waiting on ${c.who === 'me' ? nm : 'you'}`); this.setState(st => ({comp:{...st.comp, text:''}})); };
    return {text:c.text, onText: e => { const v = e.target.value; this.setState(st => ({comp:{...st.comp, text:v}})); }, onKey: e => { if (e.key === 'Enter') save(); }, save,
      ph: c.who === 'me' ? `What did you send ${nm}?` : `What did ${nm} say?`,
      types: M.TYPES.map(t => ({icon:TYPE_ICON[t], tip:cap(t), bg: c.type === t ? 'var(--seg)' : 'transparent', color: c.type === t ? 'var(--seg-fg)' : 'var(--muted)', pick: () => this.setState(st => ({comp:{...st.comp, type:t}}))})),
      dirLabel: c.who === 'me' ? `You → ${con ? con.name : 'pick contact'}` : `${con ? con.name : 'Contact'} → You`, flip: () => this.setState(st => ({comp:{...st.comp, who: st.comp.who === 'me' ? 'them' : 'me'}})),
      pickContact: e => this.openPop(e, {kind:'comp-contact', ids: appId ? this.app(appId).contacts : [], search:true, ph:'Search or create contact', w:280}), canPick: !contactId,
      result: c.who === 'me' ? 'then waiting on them' : 'then waiting on you'}; },

  // ---------- main ----------
  buildVals() {
    this._w = new Map();
    const s = this.state, db = s.db, M = this.M, scr = s.screen, wide = s.w >= 1000;
    const waitingN = db.apps.filter(a => ['me','due'].includes(this.wA(a).state)).length + db.contacts.filter(c => { const w = this.wC(c); return w.state === 'me' && w.last && !w.last.appId; }).length;
    const navAct = {dashboard:'dashboard', planner:'planner', pipeline:'pipeline', stats:'stats', app:'apps', contact:'contacts', org:'orgs', doc:'docs', project:'projects'};
    const cur = scr === 'list' ? s.entity : navAct[scr];
    const NI = (key, label, icon, kbd, go, count) => { const on = cur === key; return {label, icon, tip: `${label}  (${kbd})`, go, count: count ? String(count) : '', countColor: 'var(--accent-ink)', bg: on ? 'var(--hover2)' : 'transparent', color: on ? 'var(--text)' : 'var(--muted)', fw: on ? 700 : 500, ic: on ? 'var(--accent)' : 'currentColor'}; };
    const navGroups = [
      {label:'Workspace', items:[NI('dashboard','Dashboard','layout-dashboard','D',() => this.go('dashboard'), waitingN), NI('planner','Planner','calendar-range','W',() => this.go('planner')), NI('pipeline','Pipeline','kanban','P',() => this.go('pipeline')), NI('docs','Docs','file-text','F',() => this.go('list',{entity:'docs'})), NI('stats','Stats','trending-up','S',() => this.go('stats'))]},
      {label:'Entities', items:[NI('orgs','Organizations','building-2','O',() => this.go('list',{entity:'orgs'})), NI('contacts','Contacts','users','C',() => this.go('list',{entity:'contacts'})), NI('apps','Applications','briefcase','A',() => this.go('list',{entity:'apps'})), NI('projects','Projects','folder-git-2','J',() => this.go('list',{entity:'projects'}))]},
    ];
    const LBL = {orgs:'Organizations', contacts:'Contacts', apps:'Applications', projects:'Projects', docs:'Docs'};
    const crumb = (label, ent) => ({label, go: () => this.go('list', {entity:ent})});
    let crumbs = [], title = '';
    const r = s.recId;
    if (scr === 'dashboard') title = 'Dashboard'; else if (scr === 'planner') title = 'Planner'; else if (scr === 'pipeline') title = 'Pipeline'; else if (scr === 'stats') title = 'Stats';
    else if (scr === 'list') title = LBL[s.entity];
    else if (scr === 'app' && this.app(r)) { crumbs = [crumb('Applications','apps')]; title = this.appTitle(this.app(r)); }
    else if (scr === 'contact' && this.con(r)) { crumbs = [crumb('Contacts','contacts')]; title = this.con(r).name; }
    else if (scr === 'org' && this.org(r)) { crumbs = [crumb('Organizations','orgs')]; title = this.org(r).name; }
    else if (scr === 'doc') { crumbs = [crumb('Docs','docs')]; title = (M.byId(db.docs, r) || {}).name || ''; }
    else if (scr === 'project') { crumbs = [crumb('Projects','projects')]; title = (M.byId(db.projects, r) || {}).name || ''; }
    const layout = s.layout || this.props.dashLayout || 'grid';
    const v = {
      ready:true, rootRef:this.rootRef, mainRef:this.mainRef, gridRef:this.gridRef, palRef:this.palRef, popRef:this.popRef, theme:s.theme, rootH: this.props.embedded ? '100%' : '100vh',
      sideW: wide ? 224 : 56, wide, navGroups, crumbs, title, canBack: s.hist.length > 0, back: () => this.back(), stop: e => e.stopPropagation(),
      openPalette: () => this.setState({palette:true, pq:'', pi:0}), openLogBtn: () => this.openLog(), newThing: () => this.setState({palette:true, pq:'', pi:0}),
      toggleTheme: () => this.setState(st => ({theme: st.theme === 'dark' ? 'light' : 'dark'})), themeIcon: s.theme === 'dark' ? 'sun' : 'moon', themeTip: s.theme === 'dark' ? 'Light mode (T)' : 'Dark mode (T)',
      user: {name:db.user.name, title:db.user.title, initials:initials(db.user.name)},
      isDash: scr === 'dashboard', isPlanner: scr === 'planner', isColl: scr === 'pipeline' || scr === 'list', isApp: scr === 'app' && !!this.app(r), isContact: scr === 'contact' && !!this.con(r), isOrg: scr === 'org' && !!this.org(r), isDoc: scr === 'doc', isProject: scr === 'project', isStats: scr === 'stats',
      toast: s.toast, hasToast: !!s.toast, palette: s.palette, log: null, pop: null, popItems: [], closePop: () => this.closePop(),
      detailCols: s.w >= 1100 ? 'minmax(0,1fr) 320px' : 'minmax(0,1fr)', railBd: s.w >= 1100 ? '2px solid var(--rule-strong)' : '0', railBt: s.w >= 1100 ? '0' : '2px solid var(--rule-strong)',
    };
    v.dashCtl = {show: scr === 'dashboard', date: `${M.DAYS_L[M.dow(M.TODAY)]}, ${M.fmtD(M.TODAY)}`, opts:[['grid','layout-grid','Grid layout'],['queue','list-todo','Queue layout']].map(([k,icon,tip]) => ({icon, tip, bg: layout === k ? 'var(--seg)' : 'transparent', color: layout === k ? 'var(--seg-fg)' : 'var(--muted)', go: () => this.setState({layout:k})}))};
    if (scr === 'dashboard') { v.D = this.dashVm(); v.dashGrid = layout === 'grid'; v.dashQueue = layout === 'queue'; }
    if (scr === 'planner') v.P = this.planVm();
    v.planCtl = scr === 'planner' ? v.P.ctl : {show:false};
    if (v.isColl) v.coll = this.collection(scr === 'pipeline' ? 'pipeline' : s.entity);
    if (v.isApp) v.A = this.appVm(this.app(r));
    if (v.isContact) v.C = this.conVm(this.con(r));
    if (v.isOrg) v.O = this.orgVm(this.org(r));
    if (v.isDoc) { const d = M.byId(db.docs, r); v.isDoc = !!d; if (d) v.Dd = this.docVm(d); }
    if (v.isProject) { const p = M.byId(db.projects, r); v.isProject = !!p; if (p) v.Pj = this.projVm(p); }
    if (scr === 'stats') v.S = this.statsVm();
    if (s.palette) v.pal = this.palVm();
    if (s.log) v.log = this.logVm();
    if (s.pop) { const p = s.pop; let idx = 0; v.pop = {top: p.y != null ? p.y + 'px' : 'auto', bot: p.bottom != null ? p.bottom + 'px' : 'auto', x:p.x, w:p.w, search:!!p.search, q:p.q, ph:p.ph || 'Search…',
        onQ: e => { const q = e.target.value; this.setState(st => ({pop:{...st.pop, q}})); }, onKey: e => { if (e.key === 'Enter') { const f = this.buildPop(this.state.pop).find(x => x.item); if (f) this.popRun(f); } if (e.key === 'Escape') this.closePop(); }};
      v.popItems = this.buildPop(p).map(it => ({...it, run: ST(() => this.popRun(it)), bg:'transparent', color: it.create ? 'var(--accent-ink)' : 'var(--text)', hasIcon: !!it.icon, sub: it.sub || ''}));
      v.popEmpty = v.popItems.filter(x => x.item).length === 0; }
    return v;
  },

  dashVm() {
    const s = this.state, db = s.db, M = this.M, T = M.TODAY, N = this.N();
    const live = db.apps.filter(a => !['won','lost'].includes(M.stageOf(db, a).cat)); const W = live.map(a => ({a, w:this.wA(a)}));
    const who = l => l.who === 'them' ? (l.contactId ? first(this.con(l.contactId).name) : 'They') : 'You';
    const note = w => w.last ? `${who(w.last)}: ${w.last.summary}` : '';
    const meA = W.filter(x => x.w.state === 'me').map(({a, w}) => ({title:this.appTitle(a), sub:a.role, note:note(w), age:w.days + 'd', days:w.days, open: () => this.open('app', a.id),
      act1: ST(() => this.openLog({appId:a.id})), act1Icon:'message-square-plus', act1Tip:'Log a reply', act2: ST(() => this.snooze(a, 2)), act2Icon:'alarm-clock', act2Tip:'Remind me in 2 days', reason:'Waiting on me', rkey:'me'}));
    const meC = db.contacts.map(c => ({c, w:this.wC(c)})).filter(x => x.w.state === 'me' && x.w.last && !x.w.last.appId).map(({c, w}) => ({title:c.name, sub:(M.currentOrg(db, c) || {}).name || c.role, note:note(w), age:w.days + 'd', days:w.days, open: () => this.open('contact', c.id),
      act1: ST(() => this.openLog({contactId:c.id})), act1Icon:'message-square-plus', act1Tip:'Log a reply', act2: ST(() => this.snooze(c, 2)), act2Icon:'alarm-clock', act2Tip:'Remind me in 2 days', reason:'Waiting on me', rkey:'me'}));
    const waitingMe = meA.concat(meC).sort((x, y) => y.days - x.days);
    const quiet = W.filter(x => x.w.state === 'quiet').sort((x, y) => y.w.days - x.w.days).map(({a, w}) => ({title:this.appTitle(a), sub:a.role, note:note(w), age:w.days + 'd', days:w.days, open: () => this.open('app', a.id),
      act1: ST(() => this.openLog({appId:a.id, fu:true, text:'Checking in on my application'})), act1Icon:'send', act1Tip:'Log a nudge', act2: ST(() => this.snooze(a, 3)), act2Icon:'alarm-clock', act2Tip:'Follow up in 3 days', reason:`Quiet ${w.days}d`, rkey:'quiet'}));
    const fuRecs = live.filter(a => a.followUp).map(a => ({r:a, kind:'app', title:this.appTitle(a), sub:a.role, open: () => this.open('app', a.id)}))
      .concat(db.contacts.filter(c => c.followUp).map(c => ({r:c, kind:'contact', title:c.name, sub:(M.currentOrg(db, c) || {}).name || '', open: () => this.open('contact', c.id)})))
      .sort((x, y) => x.r.followUp < y.r.followUp ? -1 : 1);
    const follow = fuRecs.map(f => { const k = M.between(T, f.r.followUp); const w = f.kind === 'app' ? this.wA(f.r) : this.wC(f.r);
      return {...f, note:note(w), age: k < 0 ? `${-k}d overdue` : k === 0 ? 'Today' : M.rel(f.r.followUp), ageColor: k <= 0 ? 'var(--accent-ink)' : 'var(--muted)', overdue: k <= 0, days: -k,
        act1: ST(() => this.followDone(f.r, f.kind)), act1Icon:'check', act1Tip:'Done — logs a follow-up', act2: ST(() => this.snooze(f.r, 2)), act2Icon:'alarm-clock', act2Tip:'Push 2 days', reason: k < 0 ? `Overdue ${-k}d` : k === 0 ? 'Due today' : 'Follow up ' + M.rel(f.r.followUp), rkey:'due'}; });
    const steps = []; db.apps.forEach(a => a.steps.forEach(st => { if (st.date && st.date >= T && st.status !== 'done') steps.push({a, st}); }));
    steps.sort((x, y) => (x.st.date + (x.st.time || '99')) < (y.st.date + (y.st.time || '99')) ? -1 : 1);
    const upcoming = steps.slice(0, 6).map(({a, st}) => ({dnum: +st.date.slice(8), dname: M.DAYS[M.dow(st.date)], kind:st.kind, title:this.appTitle(a), sub:a.role, time: st.time ? `${st.time} · ${st.dur} min` : 'Due', rel:M.rel(st.date),
      hot: st.date === T, numBg: st.date === T ? 'var(--accent)' : 'transparent', numColor: st.date === T ? 'var(--on-accent)' : 'var(--text)', numBd: st.date === T ? 'var(--accent)' : 'var(--rule-strong)', open: () => this.open('app', a.id)}));
    // agenda
    const items = [];
    db.blocks.filter(b => b.date === T).forEach(b => items.push({s:b.start, e:b.end, b}));
    db.apps.forEach(a => a.steps.forEach(st => { if (st.date === T && st.time) items.push({s:M.toMin(st.time), e:M.toMin(st.time) + st.dur, a, st}); }));
    items.sort((x, y) => x.s - y.s);
    const agenda = []; let nowPlaced = false;
    items.forEach(it => { if (!nowPlaced && it.s > M.NOW) { agenda.push({isNow:true, isItem:false, label:M.hm(M.NOW)}); nowPlaced = true; }
      const cur = it.s <= M.NOW && M.NOW < it.e, past = it.e <= M.NOW;
      if (it.b) { const b = it.b, tg = b.target, n = tg ? M.metricCount(db, tg.metric, T) : 0; const tasks = db.tasks.filter(t => t.blockId === b.id);
        agenda.push({isItem:true, time:M.hm(b.start), title:b.focus, sub: tasks.length ? `${tasks.filter(t => t.done).length}/${tasks.length} tasks` + (b.notes ? ' · ' + b.notes : '') : b.notes, op: past && !cur ? 0.55 : 1, bg: cur ? 'var(--hover)' : 'transparent',
          dotBg: cur ? 'var(--text)' : 'transparent', dotBd:'var(--text)', tgt:!!tg, segs:segs(n, tg ? tg.n : 0), tgtLabel: tg ? `${n}/${tg.n}` : '', hasCheck:true, done:b.done, ...cb(b.done),
          toggle: ST(() => this.mut(() => b.done = !b.done, b.done ? null : `Block “${b.focus}” ticked`)), open: () => this.go('planner', {plannerMode:'day', plannerDay:T, sel:{kind:'block', id:b.id}})});
      } else agenda.push({isItem:true, time:it.st.time, title:`${it.st.kind} · ${this.appTitle(it.a)}`, sub:`${it.a.role} · ${it.st.dur} min`, op:1, bg:'var(--accent-bg)', dotBg:'var(--accent)', dotBd:'var(--accent)', tgt:false, segs:[], tgtLabel:'', hasCheck:false, done:false, open: () => this.open('app', it.a.id)});
    });
    if (!nowPlaced) agenda.push({isNow:true, isItem:false, label:M.hm(M.NOW)});
    const todayTasks = db.tasks.filter(t => t.date === T).map(t => this.taskVm(t));
    // targets
    const dayFrac = Math.min(1, Math.max(0, (M.NOW - 9*60) / (8*60))); const elapsed = Math.min(5, M.dow(T) + dayFrac) / 5;
    const WT = this.targetsFor ? this.targetsFor(M.WEEK0) : db.weekTargets; const targets = Object.keys(WT).map(k => { const n = M.weekCount(db, k, M.WEEK0), of = WT[k] || 1; const pace = Math.round(of * elapsed); const diff = n - pace;
      const daily = [0,1,2,3,4].map(i => { const d = M.addDays(M.WEEK0, i); const c = M.metricCount(db, k, d); const fut = d > T; return {d:M.DAYS[M.dow(d)][0], n: fut ? '·' : String(c), bg: fut ? 'transparent' : c > 0 ? 'var(--chip)' : 'transparent', color: d === T ? 'var(--accent-ink)' : 'var(--muted)'}; });
      return {label:cap(M.METRICS[k]), n, of, pct: Math.min(100, Math.round(100 * n / of)) + '%', pace: Math.round(100 * elapsed) + '%', status: diff >= 0 ? 'On pace' : `${-diff} behind pace`, statusColor: diff >= 0 ? 'var(--muted)' : 'var(--accent-ink)', daily}; });
    const stages = db.stages.map(st => { const ap = db.apps.filter(a => a.stageId === st.id); const cv = this.catv(st.cat);
      return {name:st.name, cat:st.cat, count:ap.length, dotBg:cv[0], dotBd:cv[1], op: st.cat === 'lost' ? 0.6 : 1, go: () => this.go('pipeline'),
        squares: ap.map(a => { const w = this.wA(a); const me = w.state === 'me' || w.state === 'due'; return {bg: me ? 'var(--accent)' : w.state === 'closed' ? 'var(--chip)' : 'transparent', bd: me ? 'var(--accent)' : w.state === 'quiet' ? 'var(--accent)' : w.state === 'closed' ? 'transparent' : 'var(--rule-strong)', tip:this.appTitle(a)}; })}; });
    const S = M.computeStats(db);
    const wkSteps = []; db.apps.forEach(a => a.steps.forEach(st => { if (st.time && st.date >= M.WEEK0 && st.date < M.addDays(M.WEEK0, 7)) wkSteps.push({a, st}); }));
    const nextStep = upcoming.find(u => u.time !== 'Due');
    const dueN = follow.filter(f => f.overdue).length;
    const kpis = [
      {label:'Waiting on me', value:String(waitingMe.length + dueN), sub:`${waitingMe.length} replies · ${dueN} follow-ups due`, accent:true},
      {label:'Active applications', value:String(S.active), sub:`${live.length} not yet closed`},
      {label:'Interviews this week', value:String(wkSteps.length), sub: nextStep ? `Next: ${nextStep.rel} ${nextStep.time.slice(0,5)}` : '—'},
      {label:'Response rate', value:S.responseRate + '%', sub:`${S.responded} of ${S.applied} applications`},
      {label:'Median first reply', value:S.median + 'd', sub:'from applying'},
    ].map(k => ({...k, color: k.accent ? 'var(--accent-ink)' : 'var(--text)'}));
    const qf = s.qf; const all = follow.filter(f => f.overdue).concat(waitingMe, quiet);
    const queue = all.filter(x => qf === 'all' || x.rkey === qf).map(x => ({...x, badgeBg: x.rkey === 'quiet' ? 'transparent' : 'var(--accent)', badgeColor: x.rkey === 'quiet' ? 'var(--accent-ink)' : 'var(--on-accent)', badgeBd:'var(--accent)'}));
    const qfOpts = [['all','All',all.length],['due','Follow-ups',follow.filter(f => f.overdue).length],['me','Waiting on me',waitingMe.length],['quiet','Quiet',quiet.length]].map(([k, l, n]) => ({label:`${l} ${n}`, bg: qf === k ? 'var(--seg)' : 'transparent', color: qf === k ? 'var(--seg-fg)' : 'var(--muted)', go: () => this.setState({qf:k})}));
    const totalApps = db.apps.length;
    const strip = db.stages.map(st => { const n = db.apps.filter(a => a.stageId === st.id).length; const cv = this.catv(st.cat); return {name:st.name, n:String(n), flex: Math.max(n, 0.6), bg: st.cat === 'active' ? 'var(--accent)' : st.cat === 'won' ? 'var(--text)' : st.cat === 'open' ? 'var(--rule-strong)' : 'var(--chip)', go: () => this.go('pipeline')}; });
    return {kpis, agenda, todayTasks, hasTasks: todayTasks.length > 0, waitingMe, waitingMeN:String(waitingMe.length), quiet, quietN:String(quiet.length), follow, followN:String(follow.length), upcoming, targets, stages, queue, queueN:String(queue.length), qfOpts, strip, N:String(N),
      noMe: waitingMe.length === 0, noQuiet: quiet.length === 0, openPlanner: () => this.go('planner', {plannerMode:'day', plannerDay:T}), openPlannerWeek: () => this.go('planner', {plannerMode:'week'}), openPipeline: () => this.go('pipeline'), openStats: () => this.go('stats'),
      todayLabel:`${M.DAYS_L[M.dow(T)]} ${M.fmtD(T)}`, totalApps:String(totalApps), headline:`${waitingMe.length + dueN} need you · ${wkSteps.filter(x => x.st.date >= T).length} interviews ahead this week`};
  },

  planVm() {
    const s = this.state, db = s.db, M = this.M, T = M.TODAY; const mode = s.w < 760 ? 'day' : s.plannerMode;
    const days = mode === 'week' ? [0,1,2,3,4,5,6].map(k => M.addDays(s.weekStart, k)) : [s.plannerDay]; this._days = days;
    const hours = []; for (let h = H0; h < H1; h++) hours.push({label: M.hm(h * 60), top: (h - H0) * HH});
    const sel = s.sel;
    const dayVms = days.map(date => {
      const items = [];
      db.blocks.filter(b => b.date === date).forEach(b => items.push({ref:{kind:'block', id:b.id}, s:b.start, e:b.end, b}));
      db.apps.forEach(a => a.steps.forEach(st => { if (st.date === date && st.time) items.push({ref:{kind:'step', id:st.id, appId:a.id}, s:M.toMin(st.time), e:M.toMin(st.time) + st.dur, a, st}); }));
      items.sort((x, y) => x.s - y.s || y.e - x.e); const ends = [];
      items.forEach(it => { let l = ends.findIndex(e => e <= it.s); if (l < 0) { l = ends.length; ends.push(it.e); } else ends[l] = it.e; it.lane = l; });
      items.forEach(it => { it.lanes = Math.max(...items.filter(o => o.s < it.e && o.e > it.s).map(o => o.lane)) + 1; });
      const vms = items.map(it => { const on = sel && sel.id === it.ref.id; const top = (it.s - H0 * 60) / 60 * HH, h = Math.max(18, (it.e - it.s) / 60 * HH - 2); const past = date < T || (date === T && it.e <= M.NOW);
        const pos = {top, h, left:`calc(${it.lane / it.lanes * 100}% + 3px)`, width:`calc(${100 / it.lanes}% - 6px)`, z: on ? 6 : 2, down: e => this.plDown(e, it.ref), time:`${M.hm(it.s)}–${M.hm(it.e)}`, sh: on ? 'var(--shadow)' : 'none'};
        if (it.b) { const b = it.b, tg = b.target, n = tg ? M.metricCount(db, tg.metric, date) : 0; const tasks = db.tasks.filter(t => t.blockId === b.id);
          return {...pos, title:b.focus, bg:'var(--surface2)', color:'var(--text)', subColor:'var(--muted)', bd: on ? 'var(--accent)' : 'var(--rule-strong)', op: past && !on ? 0.62 : 1,
            tgt: !!tg && h >= 44, segs: segs(n, tg ? tg.n : 0), tgtLabel: tg ? `${n}/${tg.n}` : '', tgtColor: tg && n >= tg.n ? 'var(--text)' : 'var(--muted)', showSub: h >= 70 && tasks.length > 0, sub2:`${tasks.filter(t => t.done).length}/${tasks.length} tasks`, done:b.done, showTime: h >= 30}; }
        return {...pos, title:`${it.st.kind} · ${this.appTitle(it.a)}`, bg:'var(--accent)', color:'var(--on-accent)', subColor:'var(--on-accent)', bd: on ? 'var(--text)' : 'var(--accent)', op:1, tgt:false, segs:[], tgtLabel:'', showSub: h >= 56, sub2:it.a.role, done: it.st.status === 'done', showTime: h >= 30}; });
      const tg = {}; db.blocks.filter(b => b.date === date && b.target).forEach(b => { tg[b.target.metric] = (tg[b.target.metric] || 0) + b.target.n; });
      const fut = date > T;
      const tgtText = Object.entries(tg).map(([k, of]) => `${SHORT[k]} ${fut ? '–' : M.metricCount(db, k, date)}/${of}`).join('  ');
      const due = []; db.apps.forEach(a => a.steps.forEach(st => { if (st.date === date && !st.time) due.push({label:`${st.kind} due · ${this.appTitle(a)}`, open: () => this.open('app', a.id)}); }));
      const isT = date === T;
      return {date, dname:M.DAYS[M.dow(date)], dnum:+date.slice(8), isToday:isT, numBg: isT ? 'var(--accent)' : 'transparent', numColor: isT ? 'var(--on-accent)' : 'var(--text)', bg: isT ? 'var(--hover)' : 'transparent',
        items:vms, tasks: db.tasks.filter(t => t.date === date && !t.blockId).map(t => this.taskVm(t)), due, tgtText, dbl: e => this.plDbl(e, date),
        addTask: ST(() => this.setState({dayTask:date, dayTaskText:''})), adding: s.dayTask === date, addVal:s.dayTaskText, onAddVal: e => this.setState({dayTaskText:e.target.value}),
        onAddKey: e => { if (e.key === 'Enter' && this.state.dayTaskText.trim()) { const t = {id:M.uid('t'), date, title:this.state.dayTaskText.trim(), done:false, blockId:null, appId:null, recur:null}; this.mut(() => db.tasks.push(t)); this.setState({dayTask:null}); } if (e.key === 'Escape') this.setState({dayTask:null}); },
        goDay: () => this.setState({plannerMode:'day', plannerDay:date}), showNow:isT, nowTop:(M.NOW - H0 * 60) / 60 * HH};
    });
    const ws = s.weekStart;
    const shift = k => { if (mode === 'week') { const w = this.ensureWeek(M.addDays(ws, 7 * k)); this.setState({weekStart:w, sel:null}); } else { const d = M.addDays(s.plannerDay, k); this.ensureWeek(M.weekStart(d)); this.setState({plannerDay:d, weekStart:M.weekStart(d), sel:null}); } };
    const ctl = {show:true, opts:[['day','Day'],['week','Week']].map(([k, l]) => ({label:l, bg: mode === k ? 'var(--seg)' : 'transparent', color: mode === k ? 'var(--seg-fg)' : 'var(--muted)', go: () => this.setState({plannerMode:k, plannerDay: k === 'day' && s.plannerMode === 'week' ? (s.weekStart === M.WEEK0 ? T : s.weekStart) : s.plannerDay})})),
      prev: () => shift(-1), next: () => shift(1), today: () => this.setState({weekStart:M.WEEK0, plannerDay:T, sel:null}),
      label: mode === 'week' ? `${M.fmtD(ws)} – ${M.fmtD(M.addDays(ws, 6))}` : `${M.DAYS_L[M.dow(s.plannerDay)]}, ${M.fmtD(s.plannerDay)}`};
    let panel = null, SB = null, SS = null, SD = null;
    if (sel && sel.kind === 'block' && this.blk(sel.id)) { panel = 'block'; SB = this.blockPanel(this.blk(sel.id)); }
    else if (sel && sel.kind === 'step' && this.app(sel.appId)) { const a = this.app(sel.appId); const st = a.steps.find(x => x.id === sel.id); if (st) { panel = 'step'; SS = {kind:st.kind, org:this.appTitle(a), role:a.role, when:`${M.fmtDW(st.date)} · ${st.time}–${M.hm(M.toMin(st.time) + st.dur)}`, dur:`${st.dur} min`,
      status: st.status === 'done' ? 'Done' : 'Scheduled', open: () => this.open('app', a.id), toggle: () => this.mut(() => st.status = st.status === 'done' ? 'scheduled' : 'done'), toggleLabel: st.status === 'done' ? 'Mark not done' : 'Mark done', close: () => this.setState({sel:null}),
      contacts: a.contacts.map(id => this.con(id)).filter(Boolean).map(c => ({name:c.name, role:c.role, go: () => this.open('contact', c.id)})),
      prep: db.blocks.filter(b => b.links.some(l => l.type === 'app' && l.id === a.id)).map(b => ({label:`${b.focus} · ${M.fmtDW(b.date)} ${M.hm(b.start)}`, go: () => this.setState({sel:{kind:'block', id:b.id}})}))}; } }
    else if (mode === 'day') { panel = 'day'; const d = s.plannerDay; const bl = db.blocks.filter(b => b.date === d && b.target);
      SD = {label:`${M.DAYS_L[M.dow(d)]}, ${M.fmtD(d)}`, targets: bl.map(b => { const n = M.metricCount(db, b.target.metric, d); return {label:`${b.focus}`, sub:cap(M.METRICS[b.target.metric]), segs:segs(n, b.target.n), n:`${n}/${b.target.n}`}; }),
        tasks: db.tasks.filter(t => t.date === d).map(t => this.taskVm(t)), routine:`Routine · ${M.DAYS_L[M.dow(d)]}`, blocksN: String(db.blocks.filter(b => b.date === d).length)}; }
    return {n:days.length, days:dayVms, hours, totalH:(H1 - H0) * HH, cols:`52px repeat(${days.length}, minmax(0,1fr))`, gridCols:`repeat(${days.length}, minmax(0,1fr))`, ctl,
      isBlock: panel === 'block', isStep: panel === 'step', isDay: panel === 'day', hasPanel: !!panel, SB, SS, SD, isWeek: mode === 'week'};
  },
  blockPanel(b) {
    const s = this.state, db = s.db, M = this.M; const tg = b.target; const n = tg ? M.metricCount(db, tg.metric, b.date) : 0;
    const setT = (k, val) => { const m = M.toMin(val); if (isNaN(m)) return; this.mut(() => { b.edited = true; if (k === 's') { const d = b.end - b.start; b.start = m; b.end = Math.min(H1 * 60, m + d); } else b.end = Math.max(b.start + 15, m); }); };
    const linkVm = l => { if (l.type === 'app') { const a = this.app(l.id); return a && {label:this.appTitle(a), sub:a.role, icon:'briefcase', go: () => this.open('app', a.id)}; } if (l.type === 'contact') { const c = this.con(l.id); return c && {label:c.name, sub:c.role, icon:'user', go: () => this.open('contact', c.id)}; } const o = this.org(l.id); return o && {label:o.name, sub:o.kind, icon:'building-2', go: () => this.open('org', o.id)}; };
    const routineHit = (db.routine[M.dow(b.date)] || []).some(r => r.focus === b.focus);
    return {focus:b.focus, onFocus: e => { const v = e.target.value; this.mut(() => { b.focus = v; b.edited = true; }); }, day:M.fmtDW(b.date), start:M.hm(b.start), end:M.hm(b.end), onStart: e => setT('s', e.target.value), onEnd: e => setT('e', e.target.value),
      hasTarget: !!tg, metric: tg ? cap(M.METRICS[tg.metric]) : 'No target', openMetric: e => this.openPop(e, {kind:'metric', id:b.id, w:220}), tn: tg ? String(tg.n) : '', inc: () => this.mut(() => { tg.n = Math.min(12, tg.n + 1); b.edited = true; }), dec: () => this.mut(() => { tg.n = Math.max(1, tg.n - 1); b.edited = true; }),
      count:String(n), segs: segs(n, tg ? tg.n : 0), countLine: tg ? `${n} of ${tg.n} ${M.METRICS[tg.metric]} logged ${b.date === M.TODAY ? 'today' : 'on ' + M.fmtDW(b.date)}` : '', notes:b.notes, onNotes: e => { const v = e.target.value; this.mut(() => b.notes = v); },
      links: b.links.map(linkVm).filter(Boolean), hasLinks: b.links.length > 0, addLink: e => this.openPop(e, {kind:'link-add', id:b.id, search:true, ph:'Link an Application or Contact', w:280}),
      tasks: db.tasks.filter(t => t.blockId === b.id).map(t => this.taskVm(t)), taskText:s.taskText, onTaskText: e => this.setState({taskText:e.target.value}),
      onTaskKey: e => { if (e.key === 'Enter' && this.state.taskText.trim()) { const t = {id:M.uid('t'), date:b.date, title:this.state.taskText.trim(), done:false, blockId:b.id, appId:null, recur:null}; this.mut(() => db.tasks.push(t)); this.setState({taskText:''}); } },
      done:b.done, ...cb(b.done), toggle: () => this.mut(() => b.done = !b.done), doneLabel: b.done ? 'Ticked' : 'Tick block',
      del: () => { this.askDelete('block', b.id); }, close: () => this.setState({sel:null}),
      origin: b.src === 'routine' ? (b.edited ? 'From routine · edited this week' : `From routine · ${M.DAYS_L[M.dow(b.date)]}`) : 'One-off block', openRoutine: () => this.go('plan', {planTab:'routine'})};
  },

  appVm(a) {
    const s = this.state, db = s.db, M = this.M; const st = M.stageOf(db, a), cv = this.catv(st.cat), w = this.wA(a), wv = this.wv(w), o = this.org(a.orgId);
    const steps = a.steps.slice().sort((x, y) => (x.date || '9') < (y.date || '9') ? -1 : 1).map(x => { const done = x.status === 'done'; const past = x.date && x.date < M.TODAY;
      return {kind:x.kind, dateVal:x.date || '', timeVal:x.time || '', onDate: e => { const v = e.target.value || null; this.mut(() => { x.date = v; if (v && x.status === 'planned') x.status = 'scheduled'; }); }, onTime: e => { const v = e.target.value || null; this.mut(() => x.time = v); },
        status: done ? 'Done' : !x.date ? 'Date TBD' : past ? 'Awaiting result' : x.date === M.TODAY ? 'Today' : 'Scheduled', stColor: done ? 'var(--muted)' : x.date === M.TODAY ? 'var(--accent-ink)' : 'var(--text)',
        bd: done ? 'var(--rule-strong)' : x.date ? 'var(--accent)' : 'var(--rule-strong)', bs: x.date || done ? 'solid' : 'dashed', icon: done ? 'circle-check' : x.date ? 'circle-dot' : 'circle-dashed', ic: done ? 'var(--muted)' : x.date ? 'var(--accent)' : 'var(--faint)',
        menu: e => this.openPop(e, {kind:'step', id:a.id, sid:x.id, w:210})}; });
    const lastLine = w.last ? `${w.last.who === 'them' ? (w.last.contactId ? this.con(w.last.contactId).name : this.appTitle(a)) : 'You'} · ${w.last.summary} · ${M.rel(w.last.date)}` : 'No Interactions yet';
    return {org:o.name, orgGo: () => this.open('org', o.id), orgPop: e => this.openPop(e, {kind:'org', id:a.id, search:true, ph:'Search or create organization', w:280}), loc:o.loc,
      role:a.role, onRole: e => { const v = e.target.value; this.mut(() => a.role = v); }, stage:st.name, stDotBg:cv[0], stDotBd:cv[1], cat:st.cat, stagePop: e => this.openPop(e, {kind:'stage', id:a.id, w:220}),
      channel:a.channel, channelPop: e => this.openPop(e, {kind:'channel', id:a.id, w:180}), ref: a.refContact ? this.con(a.refContact).name : a.refOrg ? this.org(a.refOrg).name : 'None', refColor: a.refContact || a.refOrg ? 'var(--text)' : 'var(--faint)', refPop: e => this.openPop(e, {kind:'ref', id:a.id, search:true, ph:'Search or create contact', w:280}),
      cv: a.cv ? `${M.byId(db.docs, a.cv.doc).name} · v${a.cv.v}` : 'Not linked', cvColor: a.cv ? 'var(--text)' : 'var(--faint)', cvPop: e => this.openPop(e, {kind:'cv', id:a.id, w:300}), cvGo: a.cv ? () => this.open('doc', a.cv.doc) : null, hasCv: !!a.cv,
      applied:a.appliedOn || '', onApplied: e => { const v = e.target.value || null; this.mut(() => a.appliedOn = v); }, followUp:a.followUp || '', onFollow: e => { const v = e.target.value || null; this.mut(() => a.followUp = v, v ? 'Follow-up date set — overrides the waiting state' : null); },
      hasFollow: !!a.followUp, clearFollow: () => this.mut(() => a.followUp = null), link:a.link, onLink: e => { const v = e.target.value; this.mut(() => a.link = v); },
      ...wv, waitDays: w.days == null ? '' : `${w.days}d since last Interaction`, lastLine, steps, addStep: e => this.openPop(e, {kind:'step-add', id:a.id, w:200}), stepN:String(a.steps.length),
      timeline: this.timeline(db.inter.filter(i => i.appId === a.id), false), interN: String(db.inter.filter(i => i.appId === a.id).length), comp: this.compVm(a.id, null),
      notes:a.notes, onNotes: e => { const v = e.target.value; this.mut(() => a.notes = v); },
      contacts: a.contacts.map(id => this.con(id)).filter(Boolean).map(c => { const cw = this.wv(this.wC(c)); return {name:c.name, role:c.role, initials:initials(c.name), go: () => this.open('contact', c.id), ...cw, remove: ST(() => this.mut(() => a.contacts.splice(a.contacts.indexOf(c.id), 1)))}; }),
      addContact: e => this.openPop(e, {kind:'contact-add', id:a.id, search:true, ph:'Search or create contact', w:280}),
      tags: a.tags.map(t => ({label:t, remove: ST(() => this.mut(() => a.tags.splice(a.tags.indexOf(t), 1)))})), addTag: e => this.openPop(e, {kind:'tag', etype:'app', id:a.id, search:true, ph:'Search or create tag', w:220}),
      docs: a.docs.map(x => { const d = M.byId(db.docs, x.doc); return d && {name:d.name, v:'v' + x.v, kind:d.kind, go: () => this.open('doc', d.id)}; }).filter(Boolean), addDoc: e => this.openPop(e, {kind:'doc-add', id:a.id, search:true, ph:'Search or create document', w:300}),
      projects: a.projects.map(id => M.byId(db.projects, id)).filter(Boolean).map(p => ({name:p.name, go: () => this.open('project', p.id)})), addProject: e => this.openPop(e, {kind:'project-add', id:a.id, search:true, ph:'Search or create project', w:260}),
      logFull: () => this.openLog({appId:a.id})};
  },
  conVm(c) {
    const s = this.state, db = s.db, M = this.M; const w = this.wC(c), wv = this.wv(w), o = M.currentOrg(db, c);
    const fmtYM = ym => { if (!ym) return 'now'; const [y, m] = ym.split('-'); return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m - 1] + ' ' + y; };
    const hist = c.hist.slice().sort((x, y) => (y.to || '9999') < (x.to || '9999') ? -1 : 1).map(h => { const org = this.org(h.org); return {org:org ? org.name : '—', kind:org ? org.kind : '', title:h.title || 'Role not set', range:`${fmtYM(h.from)} – ${fmtYM(h.to)}`, current:!h.to, dotBg: !h.to ? 'var(--accent)' : 'transparent', dotBd: !h.to ? 'var(--accent)' : 'var(--rule-strong)', go: () => org && this.open('org', org.id),
      end: ST(() => this.mut(() => h.to = h.to ? null : M.TODAY.slice(0, 7))), endTip: h.to ? 'Mark as current' : 'Mark as ended'}; });
    const apps = db.apps.filter(a => a.contacts.includes(c.id) || a.refContact === c.id).sort(recent).map(a => { const st = M.stageOf(db, a), cv = this.catv(st.cat); return {title:this.appTitle(a), sub:a.role, stage:st.name, dotBg:cv[0], dotBd:cv[1], rel: a.refContact === c.id ? 'Referrer' : 'Contact', go: () => this.open('app', a.id)}; });
    const list = db.inter.filter(i => i.contactId === c.id);
    return {name:c.name, onName: e => { const v = e.target.value; this.mut(() => c.name = v); }, initials:initials(c.name), role:c.role, rolePop: e => this.openPop(e, {kind:'role', id:c.id, w:180}), org: o ? o.name : 'No current organization', orgTitle: o && o.title ? o.title : '', orgGo: () => o && this.open('org', o.org),
      email:c.email || '', onEmail: e => { const v = e.target.value; this.mut(() => c.email = v); }, phone:c.phone || '', onPhone: e => { const v = e.target.value; this.mut(() => c.phone = v); },
      ...wv, waitDays: w.days == null ? '' : `${w.days}d since last Interaction`, lastLine: w.last ? `${w.last.who === 'them' ? first(c.name) : 'You'} · ${w.last.summary} · ${M.rel(w.last.date)}` : 'No Interactions yet',
      hist, addHist: e => this.openPop(e, {kind:'hist-add', id:c.id, search:true, ph:'Search or create organization', w:280}), apps, hasApps: apps.length > 0,
      timeline: this.timeline(list, true), interN:String(list.length), comp: this.compVm(null, c.id),
      followUp:c.followUp || '', onFollow: e => { const v = e.target.value || null; this.mut(() => c.followUp = v); }, hasFollow: !!c.followUp, clearFollow: () => this.mut(() => c.followUp = null),
      tags: c.tags.map(t => ({label:t, remove: ST(() => this.mut(() => c.tags.splice(c.tags.indexOf(t), 1)))})), addTag: e => this.openPop(e, {kind:'tag', etype:'contact', id:c.id, search:true, ph:'Search or create tag', w:220}),
      logFull: () => this.openLog({contactId:c.id}),
      quick: [['message','mail','Sent a message','me'],['reply','reply','They replied','them'],['call','phone','Had a call','me'],['meeting','users','Met','me']].map(([type, icon, label, who]) => ({icon, label, go: () => this.quickLog({type, who, contactId:c.id, appId:null, summary:label}, `Logged “${label}” · now waiting on ${who === 'me' ? first(c.name) : 'you'}`)}))};
  },
  orgVm(o) {
    const s = this.state, db = s.db, M = this.M;
    const apps = db.apps.filter(a => a.orgId === o.id || a.refOrg === o.id).sort(recent).map(a => { const st = M.stageOf(db, a), cv = this.catv(st.cat), w = this.wv(this.wA(a)); return {title: a.orgId === o.id ? a.role : `${this.appTitle(a)} — ${a.role}`, sub: a.refOrg === o.id ? 'Sourced via ' + o.name : this.src(a), stage:st.name, dotBg:cv[0], dotBd:cv[1], ...w, go: () => this.open('app', a.id)}; });
    const contacts = db.contacts.filter(c => c.hist.some(h => h.org === o.id)).map(c => { const h = c.hist.filter(x => x.org === o.id).slice(-1)[0]; return {from:h.from, name:c.name, title:h.title || c.role, range: h.to ? `until ${h.to}` : 'current', current:!h.to, color: h.to ? 'var(--muted)' : 'var(--text)', initials:initials(c.name), go: () => this.open('contact', c.id)}; })
      .sort((x, y) => (y.current ? 1 : 0) - (x.current ? 1 : 0) || (y.from || '').localeCompare(x.from || ''));
    const docSet = []; db.apps.filter(a => a.orgId === o.id).forEach(a => { if (a.cv) docSet.push({doc:a.cv.doc, v:a.cv.v, app:a}); a.docs.forEach(x => docSet.push({...x, app:a})); });
    const docs = docSet.map(x => { const d = M.byId(db.docs, x.doc); const ver = d.versions.find(z => z.v === x.v) || {}; return {date:ver.date || '', name:d.name, v:'v' + x.v, kind:d.kind, sub:x.app.role, hasFile: !!ver.file, go: () => this.open('doc', d.id)}; }).sort((x, y) => y.date.localeCompare(x.date));
    const cIds = contacts.length ? db.contacts.filter(c => c.hist.some(h => h.org === o.id)).map(c => c.id) : [];
    const aIds = db.apps.filter(a => a.orgId === o.id).map(a => a.id);
    const tl = this.timeline(db.inter.filter(i => aIds.includes(i.appId) || (cIds.includes(i.contactId) && !i.appId)), 'contact').slice(0, 12);
    return {name:o.name, onName: e => { const v = e.target.value; this.mut(() => o.name = v); }, kind:o.kind, kindPop: e => this.openPop(e, {kind:'kind', id:o.id, w:180}), site:o.site, loc:o.loc || '—', note:o.note || '', onNote: e => { const v = e.target.value; this.mut(() => o.note = v); },
      apps, appsN:String(apps.length), contacts, contactsN:String(contacts.length), docs, docsN:String(docs.length), timeline:tl, hasTl: tl.length > 0, noApps: apps.length === 0, noDocs: docs.length === 0, noContacts: contacts.length === 0,
      tags: o.tags.map(t => ({label:t, remove: ST(() => this.mut(() => o.tags.splice(o.tags.indexOf(t), 1)))})), addTag: e => this.openPop(e, {kind:'tag', etype:'org', id:o.id, search:true, ph:'Search or create tag', w:220}),
      newApp: () => { const a = this.newApp(o.name); this.mut(() => {}); this.open('app', a.id); }};
  },
  docVm(d) {
    const s = this.state, db = s.db, M = this.M;
    const versions = d.versions.slice().reverse().map(v => { const pinned = db.apps.filter(a => (a.cv && a.cv.doc === d.id && a.cv.v === v.v) || a.docs.some(x => x.doc === d.id && x.v === v.v)); const r = pinned.filter(a => M.responded(db, a)).length;
      return {v:'v' + v.v, date:M.fmtD(v.date), note:v.note || '—', n:String(pinned.length), rate: d.kind === 'CV' && pinned.length ? `${Math.round(100 * r / pinned.length)}%` : '—', bar: d.kind === 'CV' && pinned.length ? Math.round(100 * r / pinned.length) + '%' : '0%', latest: v.v === d.versions.length,
        pinned: pinned.map(a => ({label:this.appTitle(a), go: () => this.open('app', a.id)})), onNote: e => { const val = e.target.value; this.mut(() => v.note = val); }}; });
    return {name:d.name, onName: e => { const v = e.target.value; this.mut(() => d.name = v); }, kind:d.kind, versions, isCv: d.kind === 'CV', vN:String(d.versions.length),
      addVersion: () => this.mut(() => d.versions.push({v:d.versions.length + 1, date:M.TODAY, note:''}), `v${d.versions.length + 1} added — new links will pin it`)};
  },
  projVm(p) { const db = this.state.db, M = this.M; const apps = db.apps.filter(a => a.projects.includes(p.id)).sort(recent).map(a => { const st = M.stageOf(db, a), cv = this.catv(st.cat); return {title:this.appTitle(a), sub:a.role, stage:st.name, dotBg:cv[0], dotBd:cv[1], go: () => this.open('app', a.id)}; });
    return {name:p.name, onName: e => { const v = e.target.value; this.mut(() => p.name = v); }, desc:p.desc, onDesc: e => { const v = e.target.value; this.mut(() => p.desc = v); }, link:p.link, onLink: e => { const v = e.target.value; this.mut(() => p.link = v); }, stack:p.stack, apps, noApps: apps.length === 0, appsN:String(apps.length)}; },

  statsVm() {
    const M = this.M, db = this.state.db, S = M.computeStats(db);
    const rows = list => list.filter(x => x.n > 0).map(x => ({label:x.label, pct:x.pct + '%', w:x.pct + '%', n:`${x.r}/${x.n}`})).sort((a, b) => parseInt(b.pct) - parseInt(a.pct));
    const maxW = Math.max(...S.weekly.map(w => Math.max(w.msgs, w.apps * 2, w.interviews * 2)), 1);
    return {kpis:[{label:'Applications sent', value:String(S.applied), sub:'since Sep 28'}, {label:'Response rate', value:S.responseRate + '%', sub:`${S.responded} replied`}, {label:'Interview rate', value:S.interviewRate + '%', sub:'reached an Interview step'}, {label:'Offers', value:String(S.offers), sub:'1 pending decision'}, {label:'Median first reply', value:S.median + 'd', sub:'applied → first reply'}],
      bySource: rows(S.bySource), byCv: rows(S.byCv),
      funnel: S.funnel.map((f, i) => ({label:f.label, n:String(f.n), of:f.of + '%', h: Math.max(4, f.of) + '%', conv: i === 0 ? '' : `${f.pct}% of previous`})),
      weekly: S.weekly.map(w => ({label:w.label, apps:String(w.apps), msgs:String(w.msgs), iv:String(w.interviews), hA: Math.round(140 * w.apps * 2 / maxW) + 'px', hM: Math.round(140 * w.msgs / maxW) + 'px', hI: Math.round(140 * w.interviews * 2 / maxW) + 'px', color: w.current ? 'var(--accent-ink)' : 'var(--muted)', cur: w.current ? 'This week' : ''})),
      bestSource: S.bySource.filter(x => x.n >= 2).sort((a, b) => b.pct - a.pct)[0]?.label || '—'};
  },

  palVm() {
    const s = this.state, db = s.db, M = this.M; const q = s.pq.trim(), ql = q.toLowerCase(); const m = x => !ql || x.toLowerCase().includes(ql); const rank = x => { const t = x.toLowerCase(); return t.startsWith(ql) ? 0 : t.split(/[\s,·—-]+/).some(w => w.startsWith(ql)) ? 1 : 2; }; const byRank = key => (x, y) => rank(key(x)) - rank(key(y));
    const groups = []; const G = (label, items) => { if (items.length) groups.push({label, items}); };
    const nav = [['Dashboard','layout-dashboard','D',() => this.go('dashboard')],['Planner','list-checks','E',() => this.go('plan')],['Calendar','calendar-range','W',() => this.go('planner')],['Fields & lists','sliders-horizontal','',() => this.go('schema')],['Settings','settings',',',() => this.go('settings',{setSec:'profile'})],['Pipeline','kanban','P',() => this.go('pipeline')],['Docs','file-text','F',() => this.go('list',{entity:'docs'})],['Stats','trending-up','S',() => this.go('stats')],
      ['Organizations','building-2','O',() => this.go('list',{entity:'orgs'})],['Contacts','users','C',() => this.go('list',{entity:'contacts'})],['Applications','briefcase','A',() => this.go('list',{entity:'apps'})],['Projects','folder-git-2','J',() => this.go('list',{entity:'projects'})]]
      .filter(x => m(x[0])).map(([label, icon, kbd, act]) => ({label:'Go to ' + label, icon, kbd, act}));
    const T = M.TODAY;
    const newTask = title => { const t = {id:M.uid('t'), date:T, title, done:false, blockId:null, appId:null, recur:null}; this.mut(() => db.tasks.push(t), 'Task added to today'); this.go('planner', {plannerMode:'day', plannerDay:T}); };
    const newBlock = () => { const st = Math.ceil((M.NOW + 1) / 30) * 30; const b = {id:M.uid('b'), date:T, start:st, end:st + 60, focus:q || 'New block', target:null, notes:'', links:[], done:false}; this.mut(() => db.blocks.push(b)); this.go('planner', {plannerMode:'week', weekStart:M.WEEK0, sel:{kind:'block', id:b.id}}); };
    const create = q ? [
      {label:`Log Interaction: “${q}”`, icon:'message-square-plus', kbd:'', act: () => this.openLog({text:q})},
      {label:`Create Application at “${q}”`, icon:'briefcase', act: () => { const a = this.newApp(q); this.mut(() => {}); this.open('app', a.id); }},
      {label:`Create Contact “${q}”`, icon:'user-plus', act: () => { const c = this.newContact(q); this.mut(() => {}); this.open('contact', c.id); }},
      {label:`Create Organization “${q}”`, icon:'building-2', act: () => { const o = this.newOrg(q); this.mut(() => {}); this.open('org', o.id); }},
      {label:`Create Task “${q}” for today`, icon:'list-checks', act: () => newTask(q)},
      {label:`Create Block “${q}” today`, icon:'calendar-plus', act: newBlock},
    ] : [
      {label:'Log Interaction', icon:'message-square-plus', kbd:'L', act: () => this.openLog()},
      {label:'New Application', icon:'briefcase', act: () => this.createEntity('apps')},
      {label:'New Contact', icon:'user-plus', act: () => this.createEntity('contacts')},
      {label:'New Organization', icon:'building-2', act: () => this.createEntity('orgs')},
      {label:'New Task for today', icon:'list-checks', act: () => newTask('New task')},
      {label:'New Block after now', icon:'calendar-plus', act: newBlock},
    ];
    const actions = [{label:'Toggle dark / light mode', icon:'sun-moon', kbd:'T', act: () => this.setTheme(this.state.theme === 'dark' ? 'light' : 'dark')},{label:'Customize dashboard', icon:'layout-dashboard', act: () => { this.go('dashboard'); this.setState({dashEdit:true}); }},{label:'Edit weekly routine', icon:'calendar-range', act: () => this.go('plan',{planTab:'routine'})},{label:'Upload a document', icon:'upload', act: () => this.go('list',{entity:'docs'})},
      {label:'Export all data (JSON)', icon:'download', act: () => this.exportData()}].filter(x => m(x.label));
    if (q) { const recs = [];
      db.apps.filter(a => m(this.appTitle(a) + ' ' + a.role)).sort(byRank(a => this.appTitle(a))).sort((x, y) => rank(this.appTitle(x)) - rank(this.appTitle(y)) || recent(x, y)).slice(0, 4).forEach(a => recs.push({label:this.appTitle(a), sub:a.role + ' · ' + M.stageOf(db, a).name, icon:'briefcase', act: () => this.open('app', a.id)}));
      db.contacts.filter(c => m(c.name + ' ' + c.role)).sort(byRank(c => c.name)).slice(0, 4).forEach(c => recs.push({label:c.name, sub:c.role + (M.currentOrg(db, c) ? ' · ' + M.currentOrg(db, c).name : ''), icon:'user', act: () => this.open('contact', c.id)}));
      db.orgs.filter(o => m(o.name)).sort(byRank(o => o.name)).slice(0, 3).forEach(o => recs.push({label:o.name, sub:o.kind, icon:'building-2', act: () => this.open('org', o.id)}));
      db.docs.filter(d => m(d.name)).slice(0, 2).forEach(d => recs.push({label:d.name, sub:'v' + d.versions.length, icon:'file-text', act: () => this.open('doc', d.id)}));
      db.projects.filter(p => m(p.name)).slice(0, 2).forEach(p => recs.push({label:p.name, sub:'Project', icon:'folder-git-2', act: () => this.open('project', p.id)}));
      G('Records', recs.slice(0, 9)); G('Create', create); G('Go to', nav); G('Actions', actions);
    } else { G('Create', create); G('Go to', nav); G('Actions', actions); }
    const rows = [], runs = []; let i = 0;
    groups.forEach(g => { rows.push({header:true, item:false, label:g.label}); g.items.forEach(it => { const idx = i++; const run = () => { this.setState({palette:false}); it.act(); }; runs.push(run);
      rows.push({header:false, item:true, label:it.label, sub:it.sub || '', icon:it.icon, kbd:it.kbd || '', hasKbd: !!it.kbd, run, hover: () => { if (this.state.pi !== idx) this.setState({pi:idx}); }, bg: idx === s.pi ? 'var(--hover2)' : 'transparent', bar: idx === s.pi ? 'var(--accent)' : 'transparent'}); }); });
    const n = runs.length;
    return {q:s.pq, rows, empty: n === 0, onQ: e => this.setState({pq:e.target.value, pi:0}), close: () => this.setState({palette:false}),
      onKey: e => { if (e.key === 'ArrowDown') { e.preventDefault(); this.setState(st => ({pi:(st.pi + 1) % Math.max(1, n)})); } else if (e.key === 'ArrowUp') { e.preventDefault(); this.setState(st => ({pi:(st.pi - 1 + n) % Math.max(1, n)})); } else if (e.key === 'Enter') { e.preventDefault(); runs[Math.min(s.pi, n - 1)] && runs[Math.min(s.pi, n - 1)](); } }};
  },

  logVm() {
    const s = this.state, L = s.log, db = s.db, M = this.M; const c = L.contactId && this.con(L.contactId), a = L.appId && this.app(L.appId);
    const metric = L.who !== 'me' ? null : L.fu ? 'followups' : (L.type === 'message' || L.type === 'reply') ? 'messages' : null;
    const blk = metric && db.blocks.find(b => b.date === M.TODAY && b.target && b.target.metric === metric);
    const n = metric ? M.metricCount(db, metric, M.TODAY) : 0;
    const segOpt = (on, label, pick, icon) => ({label, icon:icon || '', hasIcon: !!icon, bg: on ? 'var(--seg)' : 'transparent', color: on ? 'var(--seg-fg)' : 'var(--text)', pick});
    return {contact: c ? c.name : 'Choose a Contact', contactSub: c ? ((M.currentOrg(db, c) || {}).name || c.role) : 'search or create', contactColor: c ? 'var(--text)' : 'var(--faint)', contactPop: e => this.openPop(e, {kind:'log-contact', search:true, ph:'Search or create contact', w:320}),
      app: a ? this.appTitle(a) : 'No Application', appSub: a ? a.role : 'optional', appColor: a ? 'var(--text)' : 'var(--faint)', appPop: e => this.openPop(e, {kind:'log-app', search:true, ph:'Search or create application', w:320}),
      types: M.TYPES.map(t => segOpt(L.type === t, cap(t), () => this.setLog({type:t}), TYPE_ICON[t])),
      whos: [['me','I made the move'],['them','They made the move']].map(([k, l]) => segOpt(L.who === k, l, () => this.setLog({who:k}))),
      fus: [[0,'None'],[2,'In 2 days'],[5,'In 5 days'],[7,'In a week']].map(([k, l]) => segOpt(L.followIn === k, l, () => this.setLog({followIn:k}))),
      text:L.text, onText: e => this.setLog({text:e.target.value}), isFu:L.fu, ...cb(L.fu), toggleFu: () => this.setLog({fu:!L.fu}), showFu: L.who === 'me',
      result: (L.who === 'me' ? `Then waiting on ${c ? first(c.name) : 'them'}` : 'Then waiting on you') + (L.followIn ? ` · follow-up ${M.fmtDW(M.addDays(M.TODAY, L.followIn))} overrides it` : ''),
      counts: metric ? (blk ? `Counts toward “${blk.focus}” · ${n} → ${n + 1} of ${blk.target.n} ${M.METRICS[metric]} today` : `Counts as ${M.METRICS[metric]} for this week`) : '', hasCounts: !!metric,
      save: () => this.saveLog(), close: () => this.setState({log:null})};
  },
};

export function install(cmp) { Object.keys(methods).forEach(k => { cmp[k] = methods[k].bind(cmp); }); }
