// JobTracker controller — core actions, popovers, keyboard, generic collections. Installed onto the DC instance.
export let H0 = 8, H1 = 22; export const HH = 44;
export const setHours = (a, b) => { H0 = a; H1 = b; };
export const ST = fn => e => { if (e && e.stopPropagation) e.stopPropagation(); fn(e); };
const WV = {me:['var(--accent)','var(--accent)','var(--text)'],due:['var(--accent)','var(--accent)','var(--accent-ink)'],quiet:['transparent','var(--accent)','var(--accent-ink)'],them:['transparent','var(--muted)','var(--muted)'],scheduled:['transparent','var(--faint)','var(--muted)'],none:['transparent','var(--faint)','var(--faint)'],closed:['var(--faint)','var(--faint)','var(--faint)']};
const CATV = {open:['transparent','var(--text)'],active:['var(--accent)','var(--accent)'],won:['var(--text)','var(--text)'],lost:['transparent','var(--faint)']};
export const TYPE_ICON = {message:'mail',reply:'reply',call:'phone',meeting:'users'};
export const initials = n => (n||'?').split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase();
export const first = n => (n||'').split(' ')[0];
const cmp = (a,b) => a<b?-1:a>b?1:0;
const cell = (t, o={}) => ({t: t==null?'':String(t), fw: o.b?600:400, color: o.c||'var(--text)', dot: !!o.dot, dotBg: o.dot?o.dot[0]:'', dotBd: o.dot?o.dot[1]:'', tags: o.tags||[]});

const methods = {
  N() { const n = +((this.state.db.settings||{}).quietDays || this.props.quietDays); return n > 0 ? n : 7; },
  wA(a) { const k='a'+a.id; if (!this._w.has(k)) this._w.set(k, this.M.waitFor(this.state.db,'app',a,this.N())); return this._w.get(k); },
  wC(c) { const k='c'+c.id; if (!this._w.has(k)) this._w.set(k, this.M.waitFor(this.state.db,'contact',c,this.N())); return this._w.get(k); },
  wv(w) { const [bg,bd,c] = WV[w.state]||WV.none; return {dotBg:bg,dotBd:bd,wColor:c,wLabel:w.label}; },
  catv(cat) { return CATV[cat]||CATV.open; },
  org(id) { return this.M.byId(this.state.db.orgs,id); },
  con(id) { return this.M.byId(this.state.db.contacts,id); },
  app(id) { return this.M.byId(this.state.db.apps,id); },
  blk(id) { return this.M.byId(this.state.db.blocks,id); },
  rec(t,id) { const db=this.state.db; return this.M.byId({app:db.apps,contact:db.contacts,org:db.orgs,doc:db.docs,project:db.projects}[t]||[], id); },
  appTitle(a) { return this.M.orgName(this.state.db,a.orgId); },
  src(a) { const r = a.refContact ? this.con(a.refContact)?.name : a.refOrg ? this.org(a.refOrg)?.name : ''; return a.channel + (r ? ' · ' + r : ''); },
  mut(fn, toast) { fn(this.state.db); this.setState(s => ({tick: s.tick+1})); if (toast) this.toast(toast); },
  toast(t) { clearTimeout(this._tt); this.setState({toast:t}); this._tt = setTimeout(() => this.setState({toast:null}), 2800); },
  go(screen, extra={}) { this.setState(s => ({hist:[...s.hist.slice(-30),{screen:s.screen,entity:s.entity,recId:s.recId}], screen, pop:null, sel:null, palette:false, comp:{...s.comp,text:'',contactId:null}, ...extra})); if (this.mainRef.current) this.mainRef.current.scrollTop = 0; },
  open(type,id) { this.go(type,{recId:id}); },
  back() { this.setState(s => { const h=[...s.hist]; const p=h.pop(); return p ? {...p, hist:h, pop:null, sel:null} : {}; }); },
  scale() { const r = this.rootRef.current; if (!r) return 1; return (r.getBoundingClientRect().width / r.offsetWidth) || 1; },

  newContact(name) { const M=this.M, c={id:M.uid('c'),name,role:this.state.db.lists.roles[0]||'',email:'',phone:'',hist:[],tags:[],followUp:null,cf:{},created:M.TODAY}; this.state.db.contacts.push(c); return c; },
  newOrg(name) { const M=this.M, o={id:M.uid('o'),name,kind:this.state.db.lists.orgKinds[0]||'Employer',site:'',loc:'',tags:[],note:'',cf:{},created:M.TODAY}; this.state.db.orgs.push(o); return o; },
  newApp(orgName, stageId) { const db=this.state.db, M=this.M; let o = orgName ? db.orgs.find(x=>x.name.toLowerCase()===orgName.toLowerCase()) : null; if (!o) o = this.newOrg(orgName||'New organization');
    const a={id:M.uid('a'),orgId:o.id,role:'Untitled role',stageId:stageId||db.stages[0].id,channel:db.lists.channels.includes('Direct')?'Direct':db.lists.channels[0],refContact:null,refOrg:null,cv:null,appliedOn:null,created:M.TODAY,cf:{},followUp:null,contacts:[],tags:[],steps:[],docs:[],projects:[],link:'',notes:''}; db.apps.push(a); return a; },
  setStage(a, sid) { const s=this.M.byId(this.state.db.stages,sid); this.mut(db => { a.stageId=sid; if (s.cat!=='open' && !a.appliedOn) a.appliedOn=this.M.TODAY; }, `${this.appTitle(a)} moved to ${s.name}`); },
  moveStage(s, d) { const st=this.state.db.stages, i=st.indexOf(s), j=i+d; if (j<0||j>=st.length) return; this.mut(()=>{ st.splice(i,1); st.splice(j,0,s); }); },

  // ---- log interaction
  openLog(pre={}) { const s=this.state; let contactId=pre.contactId||null, appId=pre.appId||null;
    if (!pre.appId && !pre.contactId) { if (s.screen==='app') appId=s.recId; if (s.screen==='contact') contactId=s.recId; }
    if (appId && !contactId) { const a=this.app(appId); const l=this.M.lastInter(s.db,i=>i.appId===appId&&i.contactId); contactId = l ? l.contactId : (a.contacts[0]||null); }
    this.setState({log:{contactId,appId,type:pre.type||'message',who:pre.who||'me',text:pre.text||'',fu:!!pre.fu,followIn:0}, palette:false, pop:null}); },
  setLog(p) { this.setState(s => ({log:{...s.log,...p}, pop:null})); },
  addInter(o) { const M=this.M; this._bump=(this._bump||0)+1; const it={id:M.uid('i'),date:M.TODAY,time:M.hm(M.NOW+this._bump),type:'message',who:'me',contactId:null,appId:null,summary:'',sys:null,fu:false,...o};
    this.state.db.inter.push(it); const a=it.appId&&this.app(it.appId); const c=it.contactId&&this.con(it.contactId);
    [a,c].forEach(r => { if (r && r.followUp && r.followUp<=M.TODAY) r.followUp=null; });
    return it; },
  saveLog() { const L=this.state.log, M=this.M; if (!L.contactId && !L.appId) { this.toast('Pick a Contact or an Application'); return; }
    const c=L.contactId&&this.con(L.contactId), a=L.appId&&this.app(L.appId);
    const summary = L.text.trim() || (L.who==='me' ? `${L.fu?'Followed up':'Sent '+L.type} ${c?'to '+first(c.name):''}` : `${c?first(c.name):'They'} sent a ${L.type}`).trim();
    this.mut(() => { this.addInter({type:L.type,who:L.who,contactId:L.contactId,appId:L.appId,summary,fu:L.fu&&L.who==='me'});
      if (L.followIn) { const d=M.addDays(M.TODAY,L.followIn); if (a) a.followUp=d; else if (c) c.followUp=d; } });
    this._w = new Map(); const w = a ? this.wA(a) : this.wC(c);
    this.setState({log:null}); this.toast(`Logged · ${a?this.appTitle(a):c.name} is now ${w.label.toLowerCase()}`); },
  quickLog(o, msg) { this.mut(() => this.addInter(o)); this._w=new Map(); this.toast(msg||'Interaction logged'); },
  followDone(rec, kind) { const M=this.M; this.mut(() => { this.addInter({who:'me',type:'message',fu:true,contactId:kind==='contact'?rec.id:(this.M.lastInter(this.state.db,i=>i.appId===rec.id&&i.contactId)||{}).contactId||null,appId:kind==='app'?rec.id:null,summary:'Followed up'}); rec.followUp=null; }, 'Follow-up logged — counts toward today’s target'); },
  snooze(rec, days) { const M=this.M; this.mut(() => rec.followUp = M.addDays(M.TODAY, days), `Follow-up set for ${M.fmtDW(M.addDays(M.TODAY,days))}`); },

  // ---- popovers
  openPop(e, spec) { e.stopPropagation(); e.preventDefault && e.preventDefault(); const root=this.rootRef.current; const sc=this.scale();
    const r=e.currentTarget.getBoundingClientRect(), R=root.getBoundingClientRect(); const w=spec.w||248; const W=root.offsetWidth, Hh=root.offsetHeight;
    let x=(r.left-R.left)/sc, y=(r.bottom-R.top)/sc+4; if (x+w>W-8) x=Math.max(8,W-w-8); const up = y > Hh-320;
    this.setState({pop:{...spec, x, y: up ? null : y, bottom: up ? (Hh-(r.top-R.top)/sc+4) : null, w, q:''}}); },
  closePop() { this.setState({pop:null}); },
  popRun(it) { if (!it.act) return; it.act(); if (!it.keep) this.setState({pop:null}); else this.setState(s=>({tick:s.tick+1})); },
  buildPop(p) {
    const db=this.state.db, M=this.M, q=(p.q||'').trim().toLowerCase(), raw=(p.q||'').trim(), it=[];
    const H = label => it.push({header:true,label}); const I = (label,act,o={}) => it.push({item:true,label,act,...o});
    const match = s => !q || s.toLowerCase().includes(q);
    const createC = (then) => { if (q && !db.contacts.some(c=>c.name.toLowerCase()===q)) I(`Create contact “${raw}”`, () => { const c=this.newContact(raw); then(c); this.toast(`Contact “${raw}” created`); }, {create:true,icon:'plus'}); };
    switch (p.kind) {
      case 'stage': { const a=this.app(p.id); M.STAGE_CATS.forEach(c => { const st=db.stages.filter(s=>s.cat===c); if (!st.length) return; H(c); st.forEach(s => I(s.name, () => this.setStage(a,s.id), {on:a.stageId===s.id})); }); break; }
      case 'channel': { const a=this.app(p.id); db.lists.channels.forEach(c => I(c, () => this.mut(()=>a.channel=c), {on:a.channel===c})); break; }
      case 'ref': { const a=this.app(p.id); if (!q) I('None', () => this.mut(()=>{a.refContact=null;a.refOrg=null;}), {on:!a.refContact&&!a.refOrg});
        H('Contacts'); db.contacts.filter(c=>match(c.name)).slice(0,6).forEach(c => I(c.name, () => this.mut(()=>{a.refContact=c.id;a.refOrg=null;}), {on:a.refContact===c.id,icon:'user',sub:c.role}));
        H('Organizations'); db.orgs.filter(o=>match(o.name)).slice(0,5).forEach(o => I(o.name, () => this.mut(()=>{a.refOrg=o.id;a.refContact=null;}), {on:a.refOrg===o.id,icon:'building-2',sub:o.kind}));
        createC(c => this.mut(()=>{a.refContact=c.id;a.refOrg=null;})); break; }
      case 'org': { const a=this.app(p.id); db.orgs.filter(o=>match(o.name)).slice(0,8).forEach(o => I(o.name, () => this.mut(()=>a.orgId=o.id), {on:a.orgId===o.id,icon:'building-2',sub:o.kind}));
        if (q && !db.orgs.some(o=>o.name.toLowerCase()===q)) I(`Create organization “${raw}”`, () => { const o=this.newOrg(raw); this.mut(()=>a.orgId=o.id, `Organization “${raw}” created`); }, {create:true,icon:'plus'}); break; }
      case 'cv': { const a=this.app(p.id); db.docs.filter(d=>d.kind==='CV').forEach(d => { H(d.name); d.versions.slice().reverse().forEach(v => I(`v${v.v} · ${M.fmtD(v.date)}`, () => this.mut(()=>a.cv={doc:d.id,v:v.v}), {on:!!(a.cv&&a.cv.doc===d.id&&a.cv.v===v.v),sub:v.note})); }); break; }
      case 'contact-add': { const a=this.app(p.id); db.contacts.filter(c=>match(c.name)).slice(0,8).forEach(c => I(c.name, () => this.mut(()=>{ const i=a.contacts.indexOf(c.id); i<0?a.contacts.push(c.id):a.contacts.splice(i,1); }), {on:a.contacts.includes(c.id),icon:'user',sub:c.role,keep:true}));
        createC(c => this.mut(()=>a.contacts.push(c.id))); break; }
      case 'tag': { const r=this.rec(p.etype,p.id); r.tags=r.tags||[]; db.tags.filter(match).forEach(tg => I(tg, () => this.mut(()=>{ const i=r.tags.indexOf(tg); i<0?r.tags.push(tg):r.tags.splice(i,1); }), {on:r.tags.includes(tg),icon:'tag',keep:true}));
        if (q && !db.tags.includes(q)) I(`Create tag “${q}”`, () => this.mut(()=>{ db.tags.push(q); r.tags.push(q); }, `Tag “${q}” created`), {create:true,icon:'plus'}); break; }
      case 'project-add': { const a=this.app(p.id); db.projects.filter(x=>match(x.name)).forEach(x => I(x.name, () => this.mut(()=>{ const i=a.projects.indexOf(x.id); i<0?a.projects.push(x.id):a.projects.splice(i,1); }), {on:a.projects.includes(x.id),icon:'folder-git-2',keep:true}));
        if (q) I(`Create project “${raw}”`, () => { const np={id:M.uid('p'),name:raw,desc:'',stack:[],link:'',tags:[]}; this.mut(()=>{ db.projects.push(np); a.projects.push(np.id); }, 'Project created'); }, {create:true,icon:'plus'}); break; }
      case 'doc-add': { const a=this.app(p.id); db.docs.filter(d=>d.kind!=='CV'&&match(d.name)).forEach(d => { const on=a.docs.some(x=>x.doc===d.id); I(d.name, () => this.mut(()=>{ const i=a.docs.findIndex(x=>x.doc===d.id); i<0?a.docs.push({doc:d.id,v:d.versions.length}):a.docs.splice(i,1); }), {on,icon:'file-text',sub:'v'+d.versions.length,keep:true}); });
        if (q) I(`Create document “${raw}”`, () => { const nd={id:M.uid('d'),name:raw,kind:'Job description',tags:[],versions:[{v:1,date:M.TODAY,note:''}]}; this.mut(()=>{ db.docs.push(nd); a.docs.push({doc:nd.id,v:1}); }, 'Document created and pinned'); }, {create:true,icon:'plus'}); break; }
      case 'step-add': { const a=this.app(p.id); db.lists.stepKinds.forEach(k => I(k, () => this.mut(()=>a.steps.push({id:M.uid('st'),kind:k,date:null,time:null,dur:60,status:'planned'}), `${k} step added`))); break; }
      case 'step': { const a=this.app(p.id); const s=a.steps.find(x=>x.id===p.sid); if (!s) break;
        I(s.status==='done'?'Mark as not done':'Mark as done', () => this.mut(()=>s.status=s.status==='done'?(s.date?'scheduled':'planned'):'done'), {icon:'check'});
        if (s.date) I('Show in Planner', () => this.go('planner',{plannerMode:'week',weekStart:this.ensureWeek(M.weekStart(s.date)),sel:s.time?{kind:'step',id:s.id,appId:a.id}:null}), {icon:'calendar-range'});
        I('Remove step', () => this.mut(()=>a.steps.splice(a.steps.indexOf(s),1),'Step removed'), {icon:'trash-2'}); break; }
      case 'filter': { const E=this.ent(p.ent), t=this.tk(p.ctx); E.filterBy.forEach(k => { const F=E.fields[k]; H(F.label); F.opts.filter(([v,l])=>match(l)).forEach(([v,l]) => I(l, () => this.toggleF(p.ctx,k,v), {on:(t.f[k]||[]).includes(v),keep:true})); });
        const tg=db.tags.filter(match); if (tg.length) { H('Tags'); tg.forEach(x => I(x, () => this.toggleTag(p.ctx,x), {on:t.tags.includes(x),keep:true,icon:'tag'})); } break; }
      case 'sort': { const E=this.ent(p.ent), t=this.tk(p.ctx); H('Sort by'); Object.entries(E.sorts).forEach(([k,s]) => I(s.label, () => this.setTk(p.ctx,{sort:k}), {on:t.sort===k,keep:true}));
        H('Direction'); I('Ascending', () => this.setTk(p.ctx,{dir:1}), {on:t.dir===1,icon:'arrow-up',keep:true}); I('Descending', () => this.setTk(p.ctx,{dir:-1}), {on:t.dir===-1,icon:'arrow-down',keep:true}); break; }
      case 'group': { const E=this.ent(p.ent), t=this.tk(p.ctx); if (t.view!=='kanban') I('No grouping', () => this.setTk(p.ctx,{group:'none'}), {on:t.group==='none'});
        E.groupBy.forEach(k => I(E.fields[k].label, () => this.setTk(p.ctx,{group:k}), {on:t.group===k||(t.view==='kanban'&&t.group==='none'&&k===E.kanbanBy)})); break; }
      case 'log-contact': { const L=this.state.log; db.contacts.filter(c=>match(c.name)).slice(0,8).forEach(c => I(c.name, () => this.setLog({contactId:c.id}), {on:L.contactId===c.id,icon:'user',sub:M.currentOrg(db,c)?.name||c.role}));
        createC(c => this.setLog({contactId:c.id})); break; }
      case 'log-app': { const L=this.state.log; if (!q) I('No application', () => this.setLog({appId:null}), {on:!L.appId});
        db.apps.filter(a=>match(this.appTitle(a)+' '+a.role) && (q || M.stageOf(db,a).cat!=='lost')).slice(0,8).forEach(a => I(this.appTitle(a), () => this.setLog({appId:a.id}), {on:L.appId===a.id,icon:'briefcase',sub:a.role}));
        if (q) I(`Create application at “${raw}”`, () => { const a=this.newApp(raw); this.setLog({appId:a.id}); this.toast('Application created in Wishlist'); }, {create:true,icon:'plus'}); break; }
      case 'comp-contact': { const ids=p.ids||[]; db.contacts.filter(c=>match(c.name)).sort((x,y)=>(ids.includes(y.id)?1:0)-(ids.includes(x.id)?1:0)).slice(0,8).forEach(c => I(c.name, () => this.setState(s=>({comp:{...s.comp,contactId:c.id}})), {on:this.compContact()===c.id,icon:'user',sub:c.role}));
        createC(c => this.setState(s=>({comp:{...s.comp,contactId:c.id}}))); break; }
      case 'metric': { const b=this.blk(p.id); I('No target', () => this.mut(()=>b.target=null), {on:!b.target}); Object.entries(M.METRICS).forEach(([k,l]) => I(l[0].toUpperCase()+l.slice(1), () => this.mut(()=>b.target={metric:k,n:(b.target&&b.target.n)||3}), {on:!!(b.target&&b.target.metric===k),sub:'auto-counted'})); break; }
      case 'link-add': { const b=this.blk(p.id); const has=(t,id)=>b.links.some(l=>l.type===t&&l.id===id); const tog=(t,id)=>this.mut(()=>{ const i=b.links.findIndex(l=>l.type===t&&l.id===id); i<0?b.links.push({type:t,id}):b.links.splice(i,1); });
        H('Applications'); db.apps.filter(a=>match(this.appTitle(a))&&M.stageOf(db,a).cat!=='lost').slice(0,5).forEach(a => I(this.appTitle(a), () => tog('app',a.id), {on:has('app',a.id),icon:'briefcase',keep:true,sub:a.role}));
        H('Contacts'); db.contacts.filter(c=>match(c.name)).slice(0,5).forEach(c => I(c.name, () => tog('contact',c.id), {on:has('contact',c.id),icon:'user',keep:true}));
        createC(c => tog('contact',c.id)); break; }
      case 'stage-menu': { const s=M.byId(db.stages,p.id); H('Category'); M.STAGE_CATS.forEach(c => I(c, () => this.mut(()=>s.cat=c), {on:s.cat===c,keep:true}));
        H('Column'); I('Move left', () => this.moveStage(s,-1), {icon:'arrow-left',keep:true}); I('Move right', () => this.moveStage(s,1), {icon:'arrow-right',keep:true});
        const n=db.apps.filter(a=>a.stageId===s.id).length; I(n?`Delete — move ${n} out first`:'Delete stage', () => { if (!n) this.mut(()=>db.stages.splice(db.stages.indexOf(s),1),'Stage deleted'); }, {icon:'trash-2'}); break; }
      case 'role': { const c=this.con(p.id); db.lists.roles.forEach(r => I(r, () => this.mut(()=>c.role=r), {on:c.role===r})); break; }
      case 'kind': { const o=this.org(p.id); db.lists.orgKinds.forEach(k => I(k, () => this.mut(()=>o.kind=k), {on:o.kind===k})); break; }
      case 'hist-add': { const c=this.con(p.id); db.orgs.filter(o=>match(o.name)).slice(0,8).forEach(o => I(o.name, () => this.mut(()=>c.hist.push({org:o.id,title:'',from:M.TODAY.slice(0,7),to:null}),'Organization linked'), {icon:'building-2',sub:o.kind}));
        if (q) I(`Create organization “${raw}”`, () => { const o=this.newOrg(raw); this.mut(()=>c.hist.push({org:o.id,title:'',from:M.TODAY.slice(0,7),to:null}),'Organization created'); }, {create:true,icon:'plus'}); break; }
    }
    return it;
  },

  // ---- keyboard
  onKey(e) {
    const t=e.target, typing = t && (t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable);
    if ((e.metaKey||e.ctrlKey) && e.key.toLowerCase()==='k') { e.preventDefault(); this.setState(s=>({palette:!s.palette,pq:'',pi:0,pop:null})); return; }
    if (e.key==='Escape') { if (this.state.pop) this.setState({pop:null}); else if (this.state.confirm) this.setState({confirm:null}); else if (this.state.gallery) this.setState({gallery:false}); else if (this.state.palette) this.setState({palette:false}); else if (this.state.log) this.setState({log:null}); else if (this.state.sel) this.setState({sel:null}); return; }
    if ((e.metaKey||e.ctrlKey) && e.key==='Enter' && this.state.log) { e.preventDefault(); this.saveLog(); return; }
    if (typing || e.metaKey || e.ctrlKey || e.altKey || this.state.palette || this.state.log || this.state.confirm || this.state.gallery) return;
    const k=e.key.toLowerCase(); const nav={d:'dashboard',w:'planner',e:'plan',p:'pipeline',s:'stats'}; const ents={o:'orgs',c:'contacts',a:'apps',j:'projects',f:'docs'};
    if (nav[k]) { e.preventDefault(); this.go(nav[k]); }
    else if (ents[k]) { e.preventDefault(); this.go('list',{entity:ents[k]}); }
    else if (k==='l') { e.preventDefault(); this.openLog(); }
    else if (k===',') { e.preventDefault(); this.go('settings',{setSec:'profile'}); }
    else if (k==='?') { e.preventDefault(); this.go('settings',{setSec:'keys'}); }
    else if (k==='t') { this.setState(s=>({theme:s.theme==='dark'?'light':'dark'})); }
    else if (k==='/') { e.preventDefault(); this.searchRef.current && this.searchRef.current.focus(); }
    else if (k==='backspace' && this.state.hist.length) this.back();
  },

  // ---- toolkit state
  tkDefault(ctx) { const E=this.ent(ctx==='pipeline'?'apps':ctx); return {q:'',tags:[],f:{},sort:E.defSort,dir:E.defDir||1,group:ctx==='pipeline'?'stage':'none',view:ctx==='pipeline'?'kanban':'table',saved:'all',dirty:false}; },
  tk(ctx) { return this.state.tk[ctx] || this.tkDefault(ctx); },
  setTk(ctx, patch, clean) { this.setState(s => ({tk:{...s.tk,[ctx]:{...(s.tk[ctx]||this.tkDefault(ctx)),...patch,dirty:clean?false:true}}})); },
  toggleF(ctx,k,v) { const t=this.tk(ctx); const cur=t.f[k]||[]; this.setTk(ctx,{f:{...t.f,[k]:cur.includes(v)?cur.filter(x=>x!==v):[...cur,v]}}); },
  toggleTag(ctx,tg) { const t=this.tk(ctx); this.setTk(ctx,{tags:t.tags.includes(tg)?t.tags.filter(x=>x!==tg):[...t.tags,tg]}); },
  views(ctx) { const E=this.ent(ctx==='pipeline'?'apps':ctx); const db=this.state.db; db.views=db.views||{}; return E.saved.concat(db.views[ctx]||[]); },
  applyView(ctx, v) { const d=this.tkDefault(ctx); const t=this.tk(ctx); this.setTk(ctx,{...d,view:v.view||t.view,group:v.group||(ctx==='pipeline'?'stage':d.group),sort:v.sort||d.sort,f:v.f||{},tags:v.tags||[],saved:v.id},true); },
  saveView(ctx) { const t=this.tk(ctx); const db=this.state.db; db.views=db.views||{}; const list=db.views[ctx]=db.views[ctx]||[]; const v={id:'v'+Date.now(),label:'My view '+(list.length+1),f:t.f,tags:t.tags,sort:t.sort,group:t.group,view:t.view,custom:true};
    this.mut(()=>list.push(v)); this.setTk(ctx,{saved:v.id},true); this.toast(`Saved view “${v.label}” — use its menu to rename or delete`); },

  // ---- entity specs
  ent(name) {
    const db=this.state.db, M=this.M;
    const stageIdx = id => db.stages.findIndex(s=>s.id===id);
    const WAITS = [['me','Waiting on me'],['due','Follow-up due'],['them','Waiting on them'],['quiet','Quiet'],['scheduled','Follow-up set'],['none','Not started'],['closed','Closed']];
    const lastDays = w => w.days==null ? 9999 : w.days;
    const pinnedBy = d => db.apps.filter(a=>(a.cv&&a.cv.doc===d.id)||a.docs.some(x=>x.doc===d.id));
    if (name==='apps') return {
      label:'Applications', one:'application', icon:'briefcase', items:db.apps, type:'app',
      cols:[['Organization','minmax(150px,1.2fr)','org'],['Role','minmax(200px,2fr)',null],['Stage','124px','stage'],['Source','minmax(140px,1fr)',null],['Waiting','170px','last'],['Last','64px','last'],['CV','116px',null],['Tags','minmax(110px,1fr)',null]],
      cells: a => { const w=this.wA(a), st=M.stageOf(db,a), v=this.wv(w); return [cell(this.appTitle(a),{b:1}),cell(a.role),cell(st.name,{dot:this.catv(st.cat)}),cell(this.src(a),{c:'var(--muted)'}),cell(w.label,{dot:[v.dotBg,v.dotBd],c:v.wColor}),cell(w.days==null?'—':w.days+'d',{c:w.state==='quiet'?'var(--accent-ink)':'var(--muted)'}),cell(a.cv?`${M.byId(db.docs,a.cv.doc).name.replace('CV — ','')} v${a.cv.v}`:'—',{c:'var(--muted)'}),cell('',{tags:a.tags})]; },
      search: a => this.appTitle(a)+' '+a.role+' '+a.channel+' '+a.tags.join(' '),
      fields:{ stage:{label:'Stage',get:a=>a.stageId,opts:db.stages.map(s=>[s.id,s.name]),set:(a,v)=>this.setStage(a,v)},
        cat:{label:'Category',get:a=>M.stageOf(db,a).cat,opts:M.STAGE_CATS.map(c=>[c,c[0].toUpperCase()+c.slice(1)])},
        channel:{label:'Source',get:a=>a.channel,opts:db.lists.channels.map(c=>[c,c]),set:(a,v)=>this.mut(()=>a.channel=v,`${this.appTitle(a)} source → ${v}`)},
        wait:{label:'Waiting',get:a=>this.wA(a).state,opts:WAITS} },
      filterBy:['wait','cat','channel'], groupBy:['stage','channel','wait'], kanbanBy:'stage', defSort:'last',
      sorts:{last:{label:'Days since last Interaction',v:a=>-lastDays(this.wA(a))},org:{label:'Organization',v:a=>this.appTitle(a)},stage:{label:'Stage',v:a=>stageIdx(a.stageId)},applied:{label:'Applied on',v:a=>a.appliedOn||'9'}},
      saved:[{id:'all',label:'All'},{id:'active',label:'Active',f:{cat:['active']}},{id:'me',label:'Waiting on me',f:{wait:['me','due']}},{id:'quiet',label:'Quiet',f:{wait:['quiet']}}],
      card: a => { const w=this.wA(a), v=this.wv(w); return {title:this.appTitle(a), sub:a.role, chips:[this.src(a)].concat(a.tags.slice(0,2)), ...v, days:w.days==null?'':w.days+'d', daysColor:w.state==='quiet'?'var(--accent-ink)':'var(--muted)'}; },
      cal: a => { const ev=[]; a.steps.forEach(s=>{ if (s.date) ev.push({date:s.date,label:`${s.time||''} ${s.kind} · ${this.appTitle(a)}`.trim(),strong:true}); }); if (a.followUp) ev.push({date:a.followUp,label:`Follow up · ${this.appTitle(a)}`,accent:true}); if (a.appliedOn) ev.push({date:a.appliedOn,label:`Applied · ${this.appTitle(a)}`}); return ev; },
    };
    if (name==='contacts') return {
      label:'Contacts', one:'contact', icon:'users', items:db.contacts, type:'contact',
      cols:[['Name','minmax(160px,1.3fr)','name'],['Role','124px','role'],['Organization','minmax(160px,1.4fr)','org'],['Waiting','170px','last'],['Last','92px','last'],['Interactions','96px','n'],['Tags','minmax(110px,1fr)',null]],
      cells: c => { const w=this.wC(c), v=this.wv(w), o=M.currentOrg(db,c); return [cell(c.name,{b:1}),cell(c.role,{c:'var(--muted)'}),cell(o?o.name:'—'),cell(w.label,{dot:[v.dotBg,v.dotBd],c:v.wColor}),cell(w.last?M.rel(w.last.date):'—',{c:'var(--muted)'}),cell(db.inter.filter(i=>i.contactId===c.id).length,{c:'var(--muted)'}),cell('',{tags:c.tags})]; },
      search: c => c.name+' '+c.role+' '+(M.currentOrg(db,c)||{}).name+' '+c.tags.join(' '),
      fields:{ role:{label:'Role',get:c=>c.role,opts:db.lists.roles.map(r=>[r,r]),set:(c,v)=>this.mut(()=>c.role=v,`${c.name} → ${v}`)},
        wait:{label:'Waiting',get:c=>this.wC(c).state,opts:WAITS.filter(x=>x[0]!=='closed')},
        org:{label:'Organization',get:c=>(M.currentOrg(db,c)||{}).org||'',opts:db.orgs.filter(o=>db.contacts.some(c=>(M.currentOrg(db,c)||{}).org===o.id)).map(o=>[o.id,o.name])} },
      filterBy:['role','wait'], groupBy:['role','wait','org'], kanbanBy:'role', defSort:'last',
      sorts:{last:{label:'Last Interaction',v:c=>lastDays(this.wC(c))},name:{label:'Name',v:c=>c.name},org:{label:'Organization',v:c=>(M.currentOrg(db,c)||{}).name||'~'},n:{label:'Interactions',v:c=>-db.inter.filter(i=>i.contactId===c.id).length}},
      saved:[{id:'all',label:'All'},{id:'rec',label:'Recruiters',f:{role:['Recruiter']}},{id:'ref',label:'Referrers & friends',f:{role:['Referrer','Friend']}},{id:'me',label:'Waiting on me',f:{wait:['me','due']}}],
      card: c => { const w=this.wC(c), v=this.wv(w), o=M.currentOrg(db,c); return {title:c.name, sub:(o?o.name:''), chips:[db.inter.filter(i=>i.contactId===c.id).length+' interactions'].concat(c.tags.slice(0,2)), ...v, days:w.days==null?'':w.days+'d', daysColor:w.state==='quiet'?'var(--accent-ink)':'var(--muted)'}; },
      cal: c => { const ev=[]; db.inter.filter(i=>i.contactId===c.id).forEach(i=>ev.push({date:i.date,label:`${first(c.name)} · ${i.type}`,accent:i.who==='them'})); if (c.followUp) ev.push({date:c.followUp,label:`Follow up · ${c.name}`,accent:true}); return ev; },
    };
    if (name==='orgs') return {
      label:'Organizations', one:'organization', icon:'building-2', items:db.orgs, type:'org',
      cols:[['Name','minmax(180px,1.4fr)','name'],['Kind','120px','kind'],['Location','minmax(130px,1fr)',null],['Contacts','90px','contacts'],['Applications','104px','apps'],['Furthest stage','140px',null],['Tags','minmax(110px,1fr)',null]],
      cells: o => { const ap=db.apps.filter(a=>a.orgId===o.id); const best=ap.map(a=>M.stageOf(db,a)).sort((x,y)=>stageIdx(y.id)-stageIdx(x.id)).find(s=>s.cat!=='lost')||(ap.length?M.stageOf(db,ap[0]):null);
        return [cell(o.name,{b:1}),cell(o.kind,{c:'var(--muted)'}),cell(o.loc,{c:'var(--muted)'}),cell(db.contacts.filter(c=>c.hist.some(h=>h.org===o.id)).length||'—',{c:'var(--muted)'}),cell(ap.length||'—',{c:'var(--muted)'}),best?cell(best.name,{dot:this.catv(best.cat)}):cell('—',{c:'var(--faint)'}),cell('',{tags:o.tags})]; },
      search: o => o.name+' '+o.kind+' '+o.loc+' '+o.tags.join(' '),
      fields:{ kind:{label:'Kind',get:o=>o.kind,opts:db.lists.orgKinds.map(k=>[k,k]),set:(o,v)=>this.mut(()=>o.kind=v,`${o.name} → ${v}`)} },
      filterBy:['kind'], groupBy:['kind'], kanbanBy:'kind', defSort:'apps',
      sorts:{apps:{label:'Applications',v:o=>-db.apps.filter(a=>a.orgId===o.id).length},name:{label:'Name',v:o=>o.name},contacts:{label:'Contacts',v:o=>-db.contacts.filter(c=>c.hist.some(h=>h.org===o.id)).length},kind:{label:'Kind',v:o=>o.kind}},
      saved:[{id:'all',label:'All'},{id:'emp',label:'Employers',f:{kind:['Employer']}},{id:'ag',label:'Agencies',f:{kind:['Agency']}},{id:'com',label:'Communities & learning',f:{kind:['Association','Academy','Course']}}],
      card: o => ({title:o.name, sub:o.loc, chips:[db.apps.filter(a=>a.orgId===o.id).length+' apps', db.contacts.filter(c=>c.hist.some(h=>h.org===o.id)).length+' contacts'], wLabel:'', dotBg:'transparent', dotBd:'transparent', wColor:'', days:'', daysColor:''}),
      cal: null,
    };
    if (name==='docs') return {
      label:'Docs', one:'document', icon:'file-text', items:db.docs, type:'doc',
      cols:[['Name','minmax(220px,2fr)','name'],['Kind','130px','kind'],['Latest','80px',null],['Updated','100px','updated'],['Pinned by','100px','pinned'],['Response rate','minmax(120px,1fr)',null]],
      cells: d => { const L=d.versions[d.versions.length-1]; const pb=pinnedBy(d); const r=d.kind==='CV'&&pb.length?Math.round(100*pb.filter(a=>M.responded(db,a)).length/pb.length):null;
        return [cell(d.name,{b:1}),cell(d.kind,{c:'var(--muted)'}),cell('v'+L.v),cell(M.fmtD(L.date),{c:'var(--muted)'}),cell(pb.length?pb.length+' apps':'—',{c:'var(--muted)'}),cell(r==null?'—':`${r}% (${pb.length})`,{c:r==null?'var(--faint)':'var(--text)'})]; },
      search: d => d.name+' '+d.kind,
      fields:{ kind:{label:'Kind',get:d=>d.kind,opts:db.lists.docKinds.map(k=>[k,k]),set:(d,v)=>this.mut(()=>d.kind=v)} },
      filterBy:['kind'], groupBy:['kind'], kanbanBy:'kind', defSort:'updated',
      sorts:{updated:{label:'Updated',v:d=>d.versions[d.versions.length-1].date},name:{label:'Name',v:d=>d.name},pinned:{label:'Pinned by',v:d=>pinnedBy(d).length},kind:{label:'Kind',v:d=>d.kind}}, defDir:-1,
      saved:[{id:'all',label:'All'},{id:'cv',label:'CVs',f:{kind:['CV']}},{id:'cl',label:'Cover letters',f:{kind:['Cover letter']}},{id:'jd',label:'Job descriptions',f:{kind:['Job description']}}],
      card: d => ({title:d.name, sub:`v${d.versions.length} · ${M.fmtD(d.versions[d.versions.length-1].date)}`, chips:[pinnedBy(d).length+' pinned'], wLabel:'', dotBg:'transparent', dotBd:'transparent', wColor:'', days:'', daysColor:''}),
      cal: d => d.versions.map(v=>({date:v.date,label:`${d.name.replace(/^(CV|JD|Cover letter) — /,'')} v${v.v}`})),
    };
    return {
      label:'Projects', one:'project', icon:'folder-git-2', items:db.projects, type:'project',
      cols:[['Name','minmax(150px,1fr)','name'],['Description','minmax(260px,3fr)',null],['Stack','minmax(130px,1fr)',null],['Pitched in','100px','pitched'],['Link','minmax(180px,1.2fr)',null]],
      cells: p => [cell(p.name,{b:1}),cell(p.desc,{c:'var(--muted)'}),cell('',{tags:p.stack}),cell((db.apps.filter(a=>a.projects.includes(p.id)).length||'—')+'',{c:'var(--muted)'}),cell(p.link,{c:'var(--accent-ink)'})],
      search: p => p.name+' '+p.desc+' '+p.stack.join(' '),
      fields:{}, filterBy:[], groupBy:[], kanbanBy:null, defSort:'name',
      sorts:{name:{label:'Name',v:p=>p.name},pitched:{label:'Pitched in',v:p=>-db.apps.filter(a=>a.projects.includes(p.id)).length}},
      saved:[{id:'all',label:'All'}], card:null, cal:null,
    };
  },

  // ---- generic collection view-model
  collection(ctx) {
    const db=this.state.db, M=this.M, entName=ctx==='pipeline'?'apps':ctx, E=this.ent(entName), t=this.tk(ctx);
    const ql=t.q.trim().toLowerCase();
    let rs = E.items.filter(r => (!ql || E.search(r).toLowerCase().includes(ql)) && (!t.tags.length || t.tags.some(tg=>(r.tags||[]).includes(tg))) && Object.entries(t.f).every(([k,vs]) => !vs.length || vs.includes(E.fields[k].get(r))));
    const S=E.sorts[t.sort]||Object.values(E.sorts)[0]; rs = rs.slice().sort((a,b) => cmp(S.v(a),S.v(b))*t.dir);
    const view = (t.view==='kanban'&&!E.kanbanBy)||(t.view==='calendar'&&!E.cal) ? 'table' : t.view;
    const open = r => () => this.open(E.type, r.id);
    const chips = [];
    Object.entries(t.f).forEach(([k,vs]) => vs.forEach(v => { const F=E.fields[k]; const l=(F.opts.find(o=>o[0]===v)||[v,v])[1]; chips.push({label:`${F.label}: ${l}`, remove:ST(()=>this.toggleF(ctx,k,v))}); }));
    t.tags.forEach(tg => chips.push({label:`Tag: ${tg}`, remove:ST(()=>this.toggleTag(ctx,tg))}));
    const groupKey = view==='kanban' ? (t.group!=='none'&&E.fields[t.group]?t.group:E.kanbanBy) : t.group;
    const vm = { ctx, label:E.label, q:t.q, onQ:e=>this.setTk(ctx,{q:e.target.value}), ph:`Search ${E.label.toLowerCase()}`,
      chips, hasChips:chips.length>0, clearChips:()=>this.setTk(ctx,{f:{},tags:[]}), filterN:chips.length?String(chips.length):'', filterColor:chips.length?'var(--accent-ink)':'var(--muted)',
      canFilter:true, openFilter:e=>this.openPop(e,{kind:'filter',ctx,ent:entName,search:true,ph:'Filter by…',w:240}),
      sortLabel:S.label, dirIcon:t.dir===1?'arrow-up':'arrow-down', openSort:e=>this.openPop(e,{kind:'sort',ctx,ent:entName,w:240}),
      canGroup:E.groupBy.length>0, groupLabel:groupKey&&groupKey!=='none'?E.fields[groupKey].label:'', openGroup:e=>this.openPop(e,{kind:'group',ctx,ent:entName,w:200}),
      count:`${rs.length} ${rs.length===1?E.one:E.one+'s'}`,
      views:this.views(ctx).map(v => { const on=t.saved===v.id; return {label:v.label, color:on?'var(--text)':'var(--muted)', bd:on?'var(--accent)':'transparent', fw:on?700:500, go:()=>this.applyView(ctx,v)}; }),
      dirty:t.dirty, saveView:()=>this.saveView(ctx),
      viewOpts:[['table','table-2','Table'],['kanban','columns-3','Kanban'],['calendar','calendar','Calendar']].filter(([k])=>k==='table'||(k==='kanban'&&E.kanbanBy)||(k==='calendar'&&E.cal)).map(([k,icon,tip]) => ({icon,tip:tip+' view',bg:view===k? 'var(--seg)' : 'transparent',color:view===k? 'var(--seg-fg)' :'var(--muted)',go:()=>this.setTk(ctx,{view:k,group:k==='kanban'&&(t.group==='none'||!E.fields[t.group])?E.kanbanBy:t.group})})),
      isTable:view==='table', isKanban:view==='kanban', isCal:view==='calendar', empty:rs.length===0, searchRef:this.searchRef, entIcon:E.icon,
      newLabel:'New '+E.one, create:()=>this.createEntity(entName),
    };
    if (view==='table') {
      vm.gridCols = E.cols.map(c=>c[1]).join(' ');
      vm.cols = E.cols.map(([label,,sk]) => ({label, sort: sk&&E.sorts[sk] ? ()=>this.setTk(ctx, t.sort===sk?{dir:-t.dir}:{sort:sk}) : null, cursor:sk&&E.sorts[sk]?'pointer':'default', sorted:t.sort===sk, dirIcon:t.dir===1?'arrow-up':'arrow-down'}));
      const mk = r => ({id:r.id, cells:E.cells(r), open:open(r)});
      if (t.group!=='none' && E.fields[t.group]) { const F=E.fields[t.group];
        vm.groups = F.opts.map(([v,l]) => { const rows=rs.filter(r=>F.get(r)===v); const st = t.group==='stage' ? M.byId(db.stages,v) : null; const cv = st?this.catv(st.cat):['var(--chip)','var(--muted)'];
          return {label:l, count:rows.length, showHead:true, dotBg:cv[0], dotBd:cv[1], rows:rows.map(mk)}; }).filter(g=>g.count>0);
      } else vm.groups = [{label:'',count:rs.length,showHead:false,rows:rs.map(mk)}];
      vm.minW = entName==='projects'?900:1000;
    }
    if (view==='kanban') {
      const F=E.fields[groupKey]; const settable=!!F.set; const isPipe=ctx==='pipeline'||groupKey==='stage';
      vm.kcols = F.opts.map(([v,l]) => { const items=rs.filter(r=>F.get(r)===v); const st = groupKey==='stage'?M.byId(db.stages,v):null; const cv = st?this.catv(st.cat):['var(--chip)','var(--faint)'];
        const over=this.state.overCol===v && this.state.dragId;
        return { v, label:l, count:items.length, isStage:!!st, cat:st?st.cat:'', dotBg:cv[0], dotBd:cv[1], bg:over?'var(--accent-bg)':'transparent',
          rename: st ? e => { const val=e.target.value; this.mut(()=>st.name=val); } : null, menu: st ? e=>this.openPop(e,{kind:'stage-menu',id:st.id,w:220}) : null,
          canAdd: entName==='apps'&&!!st, add: ST(()=>this.setState({inlineAdd:v,addVal:''})), adding:this.state.inlineAdd===v,
          addVal:this.state.addVal, onAddVal:e=>this.setState({addVal:e.target.value}),
          onAddKey:e=>{ if (e.key==='Enter'&&this.state.addVal.trim()) { const a=this.newApp(this.state.addVal.trim(), v); this.mut(()=>{},`Added ${this.appTitle(a)} to ${l}`); this.setState({inlineAdd:null,addVal:''}); } if (e.key==='Escape') this.setState({inlineAdd:null}); },
          dov: e => { if (!settable||!this.state.dragId) return; e.preventDefault(); if (this.state.overCol!==v) this.setState({overCol:v}); },
          drop: e => { e.preventDefault(); const r=E.items.find(x=>x.id===this.state.dragId); this.setState({dragId:null,overCol:null}); if (r && settable && F.get(r)!==v) F.set(r,v); },
          cards: items.map(r => { const c=E.card(r); return {...c, chips:c.chips.filter(Boolean).map(x=>({t:x})), hasWait:!!c.wLabel, open:open(r), op:this.state.dragId===r.id?0.4:1, draggable:settable?'true':'false',
            ds: e => { e.dataTransfer.setData('text/plain', r.id); e.dataTransfer.effectAllowed='move'; this.setState({dragId:r.id}); } }; }) };
      });
      vm.dragEnd = () => this.setState({dragId:null,overCol:null});
      vm.canAddStage = groupKey==='stage'; vm.stageAdd=this.state.stageAdd; vm.stageText=this.state.stageText;
      vm.openStageAdd = () => this.setState({stageAdd:true,stageText:''});
      vm.onStageText = e => this.setState({stageText:e.target.value});
      vm.onStageKey = e => { if (e.key==='Enter'&&this.state.stageText.trim()) { const s={id:M.uid('s'),name:this.state.stageText.trim(),cat:'active'}; const st=db.stages; const lastActive=st.map(x=>x.cat).lastIndexOf('active'); this.mut(()=>st.splice(lastActive+1,0,s),`Stage “${s.name}” added — click its menu to set the category`); this.setState({stageAdd:false}); } if (e.key==='Escape') this.setState({stageAdd:false}); };
      vm.hint = settable ? `Drag cards between columns to change ${F.label.toLowerCase()}` : `Grouped by ${F.label.toLowerCase()} (read-only)`;
    }
    if (view==='calendar') {
      const ms='2026-11-01', start=M.addDays(ms,-M.dow(ms)); const evs={};
      rs.forEach(r => (E.cal(r)||[]).forEach(ev => { (evs[ev.date]=evs[ev.date]||[]).push({...ev, open:open(r)}); }));
      vm.calDays = Array.from({length:42},(_,i) => { const d=M.addDays(start,i); const list=(evs[d]||[]); const inM=d.slice(5,7)==='11'; const today=d===M.TODAY;
        return {num:+d.slice(8), color:today?'var(--on-accent)':inM?'var(--text)':'var(--faint)', numBg:today?'var(--accent)':'transparent', bg:inM?'var(--bg)':'var(--side)',
          items:list.slice(0,4).map(ev=>({label:ev.label, open:ev.open, bg:ev.strong?'var(--accent)':ev.accent?'var(--accent-bg)':'var(--chip)', color:ev.strong?'var(--on-accent)':ev.accent?'var(--accent-ink)':'var(--text)'})),
          more:list.length>4?`+${list.length-4} more`:''}; });
      vm.monthLabel='November 2026'; vm.dows=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    }
    return vm;
  },
  createEntity(ent) { const M=this.M, db=this.state.db;
    if (ent==='apps') { const a=this.newApp(''); this.mut(()=>{}); this.open('app',a.id); this.toast('New application in Wishlist — pick its Organization'); }
    else if (ent==='contacts') { const c=this.newContact('New contact'); this.mut(()=>{}); this.open('contact',c.id); }
    else if (ent==='orgs') { const o=this.newOrg('New organization'); this.mut(()=>{}); this.open('org',o.id); }
    else if (ent==='docs') { const d={id:M.uid('d'),name:'Untitled document',kind:'CV',tags:[],versions:[{v:1,date:M.TODAY,note:''}]}; this.mut(()=>db.docs.push(d)); this.open('doc',d.id); }
    else { const p={id:M.uid('p'),name:'New project',desc:'',stack:[],link:'',tags:[]}; this.mut(()=>db.projects.push(p)); this.open('project',p.id); } },
  ensureWeek(ws) { const db=this.state.db, M=this.M; if (!db.blocks.some(b=>b.date>=ws&&b.date<M.addDays(ws,7))) db.blocks.push(...M.blocksFromRoutine(db.routine, ws)); return ws; },
};

export function install(cmp) { Object.keys(methods).forEach(k => { cmp[k] = methods[k].bind(cmp); }); cmp._w = new Map(); }
