// JobTracker mock data + shared derivations (used by desktop + mobile DCs)
export const TODAY = '2026-11-11';
export const NOW = 11 * 60 + 40;
export let WEEK0 = '2026-11-09';
let WSOFF = 0;
export const setWeekStart = sun => { WSOFF = sun ? 1 : 0; WEEK0 = weekStart(TODAY); };
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export const DAYS_L = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
export const d2n = s => Date.UTC(+s.slice(0,4), +s.slice(5,7)-1, +s.slice(8,10)) / 864e5;
export const n2d = n => new Date(n * 864e5).toISOString().slice(0,10);
export const addDays = (s,k) => n2d(d2n(s)+k);
export const between = (a,b) => Math.round(d2n(b)-d2n(a));
export const dow = s => (new Date(d2n(s)*864e5).getUTCDay()+6)%7;
export const fmtD = s => s ? MON[+s.slice(5,7)-1]+' '+(+s.slice(8,10)) : '';
export const fmtDW = s => DAYS[dow(s)]+' '+fmtD(s);
export const hm = m => String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
export const toMin = t => +t.slice(0,2)*60 + +t.slice(3,5);
export const rel = s => { if(!s) return ''; const k = between(TODAY,s); return k===0?'Today':k===1?'Tomorrow':k===-1?'Yesterday':k>0?(k<7?DAYS[dow(s)]:fmtD(s)):(k>-7?`${-k}d ago`:fmtD(s)); };
export const weekStart = s => addDays(s, -((dow(s) + WSOFF) % 7));
let _id = 1000; export const uid = p => p + (++_id);
export const bumpUid = n => { if (n > _id) _id = n; };
export const DB_VERSION = 3;

export const STAGE_CATS = ['open','active','won','lost'];
export const CHANNELS = ['Referral','LinkedIn','Agency','Direct','Meetup'];
export const TYPES = ['message','reply','call','meeting'];
export const STEP_KINDS = ['Intro','Technical','Home assignment','HR','Final','Other'];
export const METRICS = { messages:'messages', applications:'applications', followups:'follow-ups' };
export const TAG_COLORS = ['gray','red','orange','yellow','green','teal','blue','violet','pink'];
export const FIELD_TYPES = [['text','Text'],['longtext','Long text'],['number','Number'],['date','Date'],['select','Select'],['checkbox','Checkbox'],['url','Link']];
export const ROLES = ['Recruiter','Referrer','Engineer','Hiring manager','HR','Friend'];
export const ORG_KINDS = ['Employer','Agency','Academy','Course','Association'];
export const DOC_KINDS = ['CV','Cover letter','Job description'];

export function makeData() {
  const stages = [
    {id:'s1',name:'Wishlist',cat:'open'},{id:'s2',name:'Applied',cat:'open'},
    {id:'s3',name:'Screening',cat:'active'},{id:'s4',name:'Interviewing',cat:'active'},{id:'s5',name:'Offer',cat:'active'},
    {id:'s6',name:'Accepted',cat:'won'},{id:'s7',name:'Rejected',cat:'lost'},{id:'s8',name:'Closed',cat:'lost'}];
  const O = (id,name,kind,site,loc,tags=[],note='') => ({id,name,kind,site,loc,tags,note,cf:{},created:'2026-10-01'});
  const orgs = [
    O('o1','Halcyon Payments','Employer','halcyon.dev','Berlin',['fintech','go'],'Card issuing + payments core. ~40 engineers, Go + Postgres.'),
    O('o2','Tessellate','Employer','tessellate.io','Remote (EU)',['remote','dream'],'Developer tooling. Strong platform team, public RFCs.'),
    O('o3','Fernway Logistics','Employer','fernway.com','Hamburg · hybrid',['go']),
    O('o4','Quillbit','Employer','quillbit.app','Berlin',[]),
    O('o5','Ostrava Health','Employer','ostrava.health','Munich',['relocation']),
    O('o6','Brightline Mobility','Employer','brightline.eu','Berlin',['go']),
    O('o7','Cobalt Grid','Employer','cobaltgrid.energy','Berlin',['go','rust']),
    O('o8','Lumen Analytics','Employer','lumenanalytics.com','Remote',[]),
    O('o9','Parcel & Pine','Employer','parcelandpine.com','Berlin',[]),
    O('o10','Vantage Cloud','Employer','vantagecloud.io','Remote',['remote']),
    O('o11','Atlas Maps','Employer','atlasmaps.dev','Amsterdam',['relocation','go']),
    O('o12','Meridian Insurance','Employer','meridian-ins.de','Frankfurt',[]),
    O('o13','Northbeam','Employer','northbeam.io','London',[]),
    O('o14','Kiln Studio','Employer','kiln.studio','Berlin',[]),
    O('o15','Halden Robotics','Employer','haldenrobotics.com','Berlin',['rust']),
    O('o16','Orbitly','Employer','orbitly.space','Remote',['remote']),
    O('o17','Ridgeway Talent','Agency','ridgewaytalent.com','Berlin',['agency']),
    O('o18','Kestrel Recruiting','Agency','kestrel-rec.com','London',['agency']),
    O('o19','Berlin Go Meetup','Association','meetup.com/berlin-go','Berlin',['meetup','go']),
    O('o20','Rust Berlin','Association','rust.berlin','Berlin',['meetup','rust']),
    O('o21','Spree Code Academy','Academy','spreecode.de','Berlin',[]),
    O('o22','Distributed Systems in Practice','Course','dsip.course','Online',[]),
    O('o23','Plover','Employer','plover.so','Berlin'),O('o24','Sundial HR','Employer','sundialhr.com','Remote'),
    O('o25','Gridlock Games','Employer','gridlock.gg','Berlin'),O('o26','Mintcake','Employer','mintcake.io','Vienna'),
    O('o27','Ferrous Labs','Employer','ferrouslabs.dev','Berlin',['rust']),O('o28','Dovetail Freight','Employer','dovetailfreight.com','Hamburg'),
    O('o29','Saltmarsh','Employer','saltmarsh.cloud','Remote'),O('o30','Copperleaf','Employer','copperleaf.de','Berlin',['go']),
    O('o31','Wavelet','Employer','wavelet.fm','Berlin'),O('o32','Juniper Bank','Employer','juniperbank.de','Frankfurt',['fintech']),
  ];
  const C = (id,name,role,email,hist,tags=[],extra={}) => ({id,name,role,email,hist:hist.map(([org,title,from,to])=>({org,title,from,to})),tags,followUp:null,phone:'',cf:{},created:'2026-10-01',...extra});
  const contacts = [
    C('c1','Lena Hartmann','Recruiter','lena.hartmann@halcyon.dev',[['o18','Recruiter','2019-04','2023-08'],['o1','Senior Talent Partner','2023-09',null]],['fintech'],{phone:'+49 30 5550 1182'}),
    C('c2','Marco Bianchi','Referrer','marco@bianchi.dev',[['o2','Senior Engineer','2019-06','2022-11'],['o1','Staff Engineer','2022-12',null]],['go']),
    C('c3','Priya Raman','Hiring manager','priya.raman@fernway.com',[['o28','Tech Lead','2018-02','2022-05'],['o3','Engineering Manager, Routing','2022-06',null]]),
    C('c4','Jonas Weber','Recruiter','jonas@ridgewaytalent.com',[['o17','Senior Consultant','2021-01',null]],['agency']),
    C('c5','Aisha Bello','Friend','aisha.bello@gmail.com',[['o21','Mentor','2020-03','2022-09'],['o4','Senior Engineer','2023-01',null]]),
    C('c6','Tom Fischer','Engineer','tom@cobaltgrid.energy',[['o19','Co-organizer','2019-05',null],['o7','Engineering Manager','2024-02',null]],['meetup','go']),
    C('c7','Sofia Alves','Recruiter','sofia@lumenanalytics.com',[['o8','Talent Acquisition','2022-03',null]]),
    C('c8','Daniel Kim','Engineer','dkim@vantagecloud.io',[['o19','Speaker','2023-10','2023-10'],['o10','Senior SRE','2021-07',null]],['meetup']),
    C('c9','Nora Schulz','HR','nora.schulz@ostrava.health',[['o5','People Partner','2023-04',null]]),
    C('c10','Felix Braun','Hiring manager','felix@parcelandpine.com',[['o14','Lead Engineer','2016-08','2020-01'],['o9','CTO','2020-02',null]]),
    C('c11','Hana Ito','Recruiter','hana.ito@brightline.eu',[['o17','Consultant','2021-03','2024-04'],['o6','Technical Recruiter','2024-05',null]]),
    C('c12','Ben Carter','Recruiter','ben.carter@kestrel-rec.com',[['o18','Principal Consultant','2020-09',null]],['agency']),
    C('c13','Eva Lindqvist','Engineer','eva@tessellate.io',[['o2','Staff Engineer','2021-02',null]],['dream']),
    C('c14','Ravi Menon','Friend','ravi.menon@hey.com',[['o21','Bootcamp cohort','2019-09','2020-02'],['o13','Principal Engineer','2022-01',null]]),
    C('c15','Julia Novak','Recruiter','julia@tessellate.io',[['o2','Recruiter, Engineering','2022-08',null]]),
    C('c16','Mia Schröder','Engineer','mia@atlasmaps.dev',[['o20','Organizer','2021-01',null],['o11','Backend Engineer','2023-06',null]],['rust']),
    C('c17','Leo Martins','Hiring manager','leo@haldenrobotics.com',[['o15','Engineering Manager','2024-01',null]]),
    C('c18','Clara Voss','Recruiter','clara@orbitly.space',[['o16','Head of Talent','2025-02',null]],['remote']),
  ];
  const cv = (doc, date) => { const d = docs.find(x=>x.id===doc); let v = 1; d.versions.forEach(x=>{ if (x.date <= date) v = x.v; }); return {doc, v}; };
  const docs = [
    {id:'d1',name:'CV — Backend',kind:'CV',tags:[],versions:[{v:1,date:'2026-09-24',note:'First pass from old resume'},{v:2,date:'2026-10-02',note:'Quantified impact, cut to one page'},{v:3,date:'2026-10-09',note:'Lead with Go + Postgres'},{v:4,date:'2026-10-19',note:'Added pgqueue + on-call story'}]},
    {id:'d2',name:'CV — Platform / SRE',kind:'CV',tags:[],versions:[{v:1,date:'2026-10-10',note:'Fork of Backend v3, infra first'},{v:2,date:'2026-10-17',note:'Kubernetes migration story up top'}]},
    {id:'d3',name:'Cover letter — Base',kind:'Cover letter',tags:[],versions:[{v:1,date:'2026-09-25',note:''},{v:2,date:'2026-10-18',note:'Shorter, 180 words'}]},
    {id:'d4',name:'Cover letter — Halcyon',kind:'Cover letter',tags:['fintech'],versions:[{v:1,date:'2026-10-21',note:'Payments Core focus'}]},
    {id:'d5',name:'JD — Halcyon Payments Core',kind:'Job description',tags:[],versions:[{v:1,date:'2026-10-20',note:'Saved from careers page'}]},
    {id:'d6',name:'JD — Tessellate Developer Platform',kind:'Job description',tags:[],versions:[{v:1,date:'2026-10-19',note:''},{v:2,date:'2026-11-02',note:'Posting updated: Staff level'}]},
    {id:'d7',name:'JD — Fernway Routing',kind:'Job description',tags:[],versions:[{v:1,date:'2026-10-09',note:'Sent by Jonas'}]},
    {id:'d8',name:'JD — Parcel & Pine Lead',kind:'Job description',tags:[],versions:[{v:1,date:'2026-10-13',note:''}]},
  ];
  const projects = [
    {id:'p1',name:'pgqueue',desc:'Postgres-backed job queue for Go with exactly-once handlers and a tiny admin UI.',stack:['Go','Postgres'],link:'github.com/samokafor/pgqueue',tags:['go']},
    {id:'p2',name:'ledgerlite',desc:'Double-entry ledger service in Rust. 40k tx/s on a laptop, property-tested.',stack:['Rust','gRPC'],link:'github.com/samokafor/ledgerlite',tags:['rust','fintech']},
    {id:'p3',name:'tilecache',desc:'Vector tile cache in front of PostGIS with request coalescing.',stack:['Go','Redis','PostGIS'],link:'github.com/samokafor/tilecache',tags:['go']},
    {id:'p4',name:'Talk: Backpressure in Go',desc:'Berlin Go Meetup, Sep 2026. Slides + recording.',stack:['Talk'],link:'speakerdeck.com/samokafor/backpressure',tags:['meetup','go']},
  ];
  const A = (id,orgId,role,stageId,channel,ref,cvDoc,appliedOn,o={}) => ({id,orgId,role,stageId,channel,refContact:ref&&ref[0]==='c'?ref:null,refOrg:ref&&ref[0]==='o'?ref:null,cv:appliedOn&&cvDoc?cv(cvDoc,appliedOn):(cvDoc?{doc:cvDoc,v:docs.find(d=>d.id===cvDoc).versions.length}:null),appliedOn,created:appliedOn||'2026-11-08',followUp:null,cf:{},contacts:[],tags:[],steps:[],docs:[],projects:[],link:'',notes:'',...o});
  const S = (kind,date,time,dur,status) => ({id:uid('st'),kind,date,time,dur,status});
  const apps = [
    A('a1','o1','Senior Backend Engineer, Payments Core','s4','Referral','c2','d1','2026-10-21',{contacts:['c1','c2'],tags:['fintech','go','dream'],link:'halcyon.dev/careers/payments-core',docs:[{doc:'d5',v:1},{doc:'d4',v:1}],projects:['p1','p2'],
      notes:'Go + Postgres, ~40 engineers. Ask about on-call rotation and how incidents are reviewed. Band 85–95k.',
      steps:[S('Intro','2026-10-27','10:00',30,'done'),S('Technical','2026-11-05','13:00',90,'done'),S('HR','2026-11-12','15:00',45,'scheduled'),S('Home assignment','2026-11-13',null,0,'scheduled')]}),
    A('a2','o2','Staff Engineer, Developer Platform','s4','LinkedIn',null,'d2','2026-10-19',{contacts:['c15','c13'],tags:['remote','dream'],link:'tessellate.io/jobs/staff-platform',docs:[{doc:'d6',v:2}],projects:['p1','p4'],
      notes:'Panel: Eva (Staff) + EM. Expect build-system + CI questions. Read their RFC on remote caching.',
      steps:[S('Intro','2026-10-29','15:00',30,'done'),S('Technical','2026-11-11','14:00',90,'scheduled')]}),
    A('a3','o3','Backend Engineer, Routing','s4','Agency','o17','d1','2026-10-12',{contacts:['c4','c3'],tags:['go'],docs:[{doc:'d7',v:1}],projects:['p3'],
      notes:'Hybrid, 2 days Hamburg — ask about travel budget. Final with Priya + CTO.',
      steps:[S('Intro','2026-10-16','11:00',30,'done'),S('Technical','2026-10-28','10:00',60,'done'),S('Home assignment','2026-11-02',null,0,'done'),S('Final','2026-11-13','16:00',60,'scheduled')]}),
    A('a4','o4','Senior Software Engineer, Learning Platform','s3','Referral','c5','d1','2026-10-22',{contacts:['c5']}),
    A('a5','o5','Platform Engineer','s2','Direct',null,'d1','2026-11-02',{contacts:['c9'],tags:['relocation']}),
    A('a6','o6','Go Engineer, Fleet Services','s3','LinkedIn','c11','d1','2026-11-04',{contacts:['c11'],tags:['go'],steps:[S('Intro','2026-11-06','16:00',20,'done')]}),
    A('a7','o7','Senior Backend Engineer, Trading Systems','s2','Meetup','c6','d1','2026-11-09',{contacts:['c6'],tags:['go','rust'],projects:['p2']}),
    A('a8','o8','Data Platform Engineer','s7','LinkedIn',null,'d1','2026-10-05',{contacts:['c7']}),
    A('a9','o9','Lead Backend Engineer','s5','Direct',null,'d1','2026-10-13',{contacts:['c10'],followUp:'2026-11-12',docs:[{doc:'d8',v:1}],projects:['p1'],
      notes:'Offer €92k + 0.3% equity. Deadline Fri 13 Nov. Counter at €98k or 0.5%? Compare with Halcyon timeline first.',
      steps:[S('Intro','2026-10-17','16:00',30,'done'),S('Technical','2026-10-24','10:00',90,'done'),S('Final','2026-10-31','14:00',120,'done')]}),
    A('a10','o10','Backend Engineer, SRE','s1','Meetup','c8','d2',null,{contacts:['c8'],tags:['remote'],created:'2026-11-10'}),
    A('a11','o11','Senior Go Developer','s1','Direct',null,null,null,{contacts:['c16'],tags:['relocation','go'],created:'2026-11-09'}),
    A('a12','o12','Backend Engineer, Claims','s2','Agency','o18','d1','2026-10-20',{contacts:['c12'],followUp:'2026-11-10'}),
    A('a13','o13','Senior Engineer','s8','Referral','c14','d1','2026-09-30',{contacts:['c14']}),
    A('a14','o14','Backend Developer','s7','LinkedIn',null,'d1','2026-10-15',{steps:[S('Intro','2026-10-20','11:00',30,'done'),S('Technical','2026-10-27','14:00',60,'done')]}),
    A('a15','o15','Software Engineer, Robot Fleet API','s2','LinkedIn',null,'d1','2026-11-10',{contacts:['c17'],tags:['rust']}),
    A('a16','o16','Backend Engineer','s1','Direct',null,null,null,{contacts:['c18'],tags:['remote'],created:'2026-11-05'}),
  ];
  const inter = [];
  const X = (date,time,type,who,contactId,appId,summary,f={}) => inter.push({id:uid('i'),date:'2026-'+date,time,type,who,contactId,appId,summary,sys:f.sys||null,fu:!!f.fu});
  X('10-14','18:20','message','me','c2','a1','Asked Marco about the Payments Core opening');
  X('10-15','09:02','reply','them','c2','a1','Happy to refer — submitted the internal referral');
  X('10-21','10:30','message','me','c2','a1','Applied through referral link',{sys:'applied'});
  X('10-23','11:15','message','them','c1','a1','Invite to a 30-min intro call');
  X('10-27','10:00','meeting','me','c1','a1','Intro call — team structure, on-call, salary band');
  X('10-30','14:20','message','them','c1','a1','Scheduling the technical round');
  X('10-30','15:05','reply','me','c1','a1','Confirmed Thu 5 Nov, 13:00');
  X('11-05','13:00','meeting','me','c1','a1','Technical: live coding a token-bucket rate limiter');
  X('11-09','16:40','message','them','c1','a1','Home assignment sent — due Fri 13 Nov. HR call Thu 15:00');
  X('10-19','21:40','message','me',null,'a2','Applied on LinkedIn',{sys:'applied'});
  X('10-24','10:05','message','them','c15','a2','Screening invite');
  X('10-24','12:30','reply','me','c15','a2','Booked intro for Oct 29');
  X('10-29','15:00','meeting','me','c15','a2','Intro — platform team scope, fully remote EU');
  X('11-03','09:40','message','them','c15','a2','Technical round options');
  X('11-04','08:55','reply','me','c15','a2','Confirmed Wed 11 Nov, 14:00');
  X('10-08','16:10','message','them','c4','a3','Backend role at Fernway — interested?');
  X('10-09','08:30','reply','me','c4','a3','Yes — sent CV, asked about team and stack');
  X('10-12','14:00','message','me','c4','a3','Jonas submitted my profile',{sys:'applied'});
  X('10-16','11:00','meeting','me','c3','a3','Intro with Priya');
  X('10-28','10:00','meeting','me','c3','a3','Technical: routing service design');
  X('11-02','19:30','message','me','c4','a3','Submitted take-home (route batching)');
  X('11-06','17:20','call','them','c4','a3','Feedback positive — final with Priya + CTO');
  X('11-07','09:10','reply','me','c4','a3','Confirmed final for Fri 13 Nov, 16:00');
  X('10-20','19:00','message','me','c5','a4','Asked Aisha about the Learning Platform team');
  X('10-21','08:15','reply','them','c5','a4','Referred you — recruiter is Ola');
  X('10-22','10:00','message','me','c5','a4','Applied via referral',{sys:'applied'});
  X('10-28','09:30','message','me','c5','a4','Asked if the recruiter had seen it',{fu:true});
  X('11-02','11:20','message','me',null,'a5','Applied on careers page',{sys:'applied'});
  X('11-03','13:40','message','them','c11','a6','Reached out about Fleet Services');
  X('11-04','09:00','reply','me','c11','a6','Interested — shared CV',{sys:'applied'});
  X('11-06','16:00','call','me','c11','a6','Screening call, 20 min');
  X('11-10','17:45','message','them','c11','a6','Proposed technical slots: Mon 16 or Tue 17 Nov');
  X('10-29','20:30','meeting','them','c6','a7','Met at Berlin Go Meetup — suggested I apply');
  X('11-09','09:05','message','me','c6','a7','Thanks for the intro — applying today');
  X('11-09','11:10','message','me',null,'a7','Applied with CV — Backend v4',{sys:'applied'});
  X('10-05','10:00','message','me',null,'a8','Applied on LinkedIn',{sys:'applied'});
  X('10-14','15:00','message','them','c7','a8','Moving forward with other candidates');
  X('11-09','10:15','message','me','c7','a8','Asked for feedback on the rejection',{fu:true});
  X('10-13','09:00','message','me','c10','a9','Applied directly, emailed Felix',{sys:'applied'});
  X('10-15','12:00','reply','them','c10','a9','Let\u2019s talk this week');
  X('10-17','16:00','meeting','me','c10','a9','Intro with Felix');
  X('10-24','10:00','meeting','me','c10','a9','Technical: system design (order routing)');
  X('10-31','14:00','meeting','me','c10','a9','Final: team panel');
  X('11-06','18:05','message','them','c10','a9','Offer — €92k + 0.3% equity, reply by 13 Nov');
  X('11-10','09:20','message','me','c8','a10','Asked about the SRE team at Vantage');
  X('10-16','11:00','message','them','c12','a12','Claims platform role at Meridian');
  X('10-17','09:00','reply','me','c12','a12','Interested, sent CV');
  X('10-20','13:00','message','me','c12','a12','Ben submitted my profile',{sys:'applied'});
  X('10-30','10:00','message','me','c12','a12','Any news from Meridian?',{fu:true});
  X('09-30','10:00','message','me','c14','a13','Ravi referred me',{sys:'applied'});
  X('10-06','14:00','call','me',null,'a13','Recruiter screen');
  X('10-20','09:00','message','me',null,'a13','Withdrew — role moved to on-site London');
  X('10-15','10:10','message','me',null,'a14','Applied on LinkedIn',{sys:'applied'});
  X('10-20','11:00','meeting','me',null,'a14','Intro call');
  X('10-27','14:00','meeting','me',null,'a14','Technical: pairing session');
  X('11-03','16:00','message','them',null,'a14','Rejected after technical — wanted more frontend');
  X('11-10','10:40','message','me',null,'a15','Applied on LinkedIn',{sys:'applied'});
  // this week's outreach + follow-ups (drive Block targets)
  X('11-09','09:15','message','me','c5',null,'Coffee next week? Want your read on Quillbit');
  X('11-09','09:25','message','me','c16','a11','Interested in the Atlas Maps Go team');
  X('11-09','09:40','message','me','c17','a15','Asked about the Robot Fleet API team');
  X('11-09','09:50','message','me','c18','a16','Intro re: Orbitly backend role');
  X('11-09','16:10','message','me','c4',null,'Asked for feedback on Dovetail',{fu:true});
  X('11-09','16:30','message','me','c14',null,'Checked in on Northbeam feedback',{fu:true});
  X('11-10','09:30','message','me','c14',null,'Asked Ravi for intros at Vantage');
  X('11-10','09:45','message','me','c2',null,'Quick update, thanks again');
  X('11-10','09:55','message','me','c16','a11','Sent pgqueue repo link');
  X('11-10','16:05','message','me','c18','a16','Followed up on the Orbitly role',{fu:true});
  X('11-10','16:20','message','me','c13',null,'Asked a question on the remote caching RFC',{fu:true});
  X('11-11','09:10','message','me','c17',null,'Sent notes after the call');
  X('11-11','09:30','message','me','c13',null,'Thanks for the RFC pointers');
  X('11-11','10:50','reply','them','c16',null,'Happy to chat Friday — 30 min?');
  // last week's outreach + follow-ups (drives the weekly review); kept off contact timelines
  [['11-02',5,3],['11-03',4,3],['11-04',5,3],['11-05',4,2],['11-06',4,2]].forEach(([d, m, fu]) => { for (let k = 0; k < m; k++) X(d, `09:${String(10 + k * 9).padStart(2,'0')}`, 'message', 'me', null, null, 'Outreach message'); for (let k = 0; k < fu; k++) X(d, `16:${String(5 + k * 11).padStart(2,'0')}`, 'message', 'me', null, null, 'Follow-up', {fu:true}); });
  // older closed applications
  const older = [
    ['a17','o23','Backend Engineer','s7','LinkedIn','2026-09-29','2026-10-08'],
    ['a18','o24','Senior Node.js Engineer','s8','Direct','2026-09-30',null],
    ['a19','o25','Server Engineer','s7','LinkedIn','2026-10-06','2026-10-09'],
    ['a20','o26','Backend Engineer','s8','Direct','2026-10-07',null],
    ['a21','o27','Rust Engineer','s7','Meetup','2026-10-12','2026-10-14','d2'],
    ['a22','o28','Senior Backend Engineer','s8','Agency','2026-10-08','2026-10-10'],
    ['a23','o29','Platform Engineer','s7','LinkedIn','2026-10-13','2026-10-20','d2'],
    ['a24','o30','Go Engineer','s2','Direct','2026-10-16',null],
    ['a25','o31','Backend Engineer','s8','LinkedIn','2026-09-28',null],
    ['a26','o32','Senior Backend Engineer','s7','Agency','2026-10-19','2026-10-23'],
  ];
  older.forEach(([id,o,role,st,ch,ap,resp,doc]) => {
    apps.push(A(id,o,role,st,ch,ch==='Agency'?(id==='a22'?'o17':'o18'):(ch==='Meetup'?'o20':null),doc||'d1',ap,id==='a21'?{steps:[S('Technical','2026-10-21','11:00',60,'done')]}:(id==='a19'||id==='a26'?{steps:[S('Intro',resp,'10:00',30,'done')]}:{})));
    X(ap.slice(5),'10:00','message','me',null,id,'Applied',{sys:'applied'});
    if (resp) X(resp.slice(5),'12:00','message','them',null,id,st==='s7'&&!['a19','a21','a26'].includes(id)?'Not moving forward':'Recruiter replied');
    if (['a19','a21','a26'].includes(id)) X(addDays(resp,7).slice(5),'15:00','message','them',null,id,'Not moving forward');
  });
  const routine = {
    0:[{s:'08:30',e:'09:00',focus:'Plan the day'},{s:'09:00',e:'10:00',focus:'Outreach',target:{metric:'messages',n:5}},{s:'10:00',e:'12:00',focus:'Applications',target:{metric:'applications',n:2}},{s:'13:00',e:'14:00',focus:'Interview prep'},{s:'16:00',e:'17:00',focus:'Follow-ups',target:{metric:'followups',n:3}}],
    5:[{s:'10:00',e:'11:30',focus:'Side project'}], 6:[],
  };
  [1,2,3].forEach(k => routine[k] = routine[0].map(b=>({...b})));
  routine[4] = routine[0].slice(0,4).map(b=>({...b})).concat([{s:'16:00',e:'17:00',focus:'Weekly review'}]);
  const blocks = blocksFromRoutine(routine, WEEK0);
  const adj = (date, focus, s, e) => { const b = blocks.find(x=>x.date===date && x.focus===focus); if (b) { b.start = toMin(s); b.end = toMin(e); b.edited = true; } return b; };
  adj('2026-11-11','Interview prep','12:30','13:45').notes = 'Tessellate: build graph, remote caching, incident story (Q3 outage).';
  adj('2026-11-12','Interview prep','13:30','14:45').notes = 'Halcyon HR: comp expectations, notice period, on-call.';
  adj('2026-11-13','Weekly review','17:15','18:00');
  blocks.push({id:uid('b'),date:'2026-11-12',start:toMin('18:30'),end:toMin('21:00'),focus:'Berlin Go Meetup',target:{metric:'messages',n:3},notes:'Talk on structured logging. Find Tom + the Atlas Maps folks.',links:[{type:'org',id:'o19'}],done:false});
  blocks.forEach(b => { if (b.date < TODAY || (b.date===TODAY && b.end <= NOW)) b.done = true; });
  blocks.find(b=>b.date==='2026-11-11'&&b.focus==='Outreach').links = [{type:'contact',id:'c17'},{type:'contact',id:'c13'}];
  blocks.find(b=>b.date==='2026-11-11'&&b.focus==='Applications').links = [{type:'app',id:'a10'},{type:'app',id:'a11'}];
  blocks.find(b=>b.date==='2026-11-11'&&b.focus==='Interview prep').links = [{type:'app',id:'a2'}];
  const bid = (date,focus) => (blocks.find(b=>b.date===date&&b.focus===focus)||{}).id || null;
  const T = (date,title,o={}) => ({id:uid('t'),date,title,done:false,blockId:null,appId:null,recur:null,...o});
  const tasks = [
    T('2026-11-09','Set week targets',{done:true,recur:'Weekly · Mon',blockId:bid('2026-11-09','Plan the day')}),
    T('2026-11-10','Polish pgqueue README',{done:true}),
    T('2026-11-11','DM 3 people from the Go Meetup list',{done:true,blockId:bid('2026-11-11','Outreach')}),
    T('2026-11-11','Tailor CV — Platform for Vantage',{blockId:bid('2026-11-11','Applications'),appId:'a10'}),
    T('2026-11-11','Draft Atlas Maps application',{blockId:bid('2026-11-11','Applications'),appId:'a11'}),
    T('2026-11-11','Review Tessellate RFCs on remote caching',{done:true,blockId:bid('2026-11-11','Interview prep'),appId:'a2'}),
    T('2026-11-11','Reply to Hana with a technical slot',{appId:'a6'}),
    T('2026-11-11','Nudge Meridian via Ben',{appId:'a12',blockId:bid('2026-11-11','Follow-ups')}),
    T('2026-11-12','Thank-you note to Tessellate panel',{appId:'a2'}),
    T('2026-11-12','Decide on Parcel & Pine counter',{appId:'a9'}),
    T('2026-11-13','Submit Halcyon home assignment',{appId:'a1'}),
    T('2026-11-13','Review Stats: response rate by CV',{recur:'Weekly · Fri',blockId:bid('2026-11-13','Weekly review')}),
  ];
  const tags = ['go','rust','fintech','remote','relocation','dream','agency','meetup','urgent'];
  const tagColors = {go:'blue',rust:'orange',fintech:'green',remote:'violet',relocation:'teal',dream:'pink',agency:'gray',meetup:'yellow',urgent:'red'};
  const fields = {
    apps:[{id:'f1',label:'Salary range',type:'text',table:true},{id:'f2',label:'Work mode',type:'select',options:['On-site','Hybrid','Remote'],table:true},{id:'f3',label:'Excitement (1–5)',type:'number',table:false}],
    contacts:[{id:'f4',label:'LinkedIn',type:'url',table:false},{id:'f5',label:'Met at',type:'text',table:true}],
    orgs:[{id:'f6',label:'Company size',type:'select',options:['1–50','51–200','201–1000','1000+'],table:true},{id:'f7',label:'Glassdoor rating',type:'number',table:false}],
    docs:[], projects:[{id:'f8',label:'Status',type:'select',options:['Active','Shipped','Archived'],table:true}],
  };
  const setCf = (list, id, v) => { const r = list.find(x => x.id === id); if (r) r.cf = {...r.cf, ...v}; };
  setCf(apps,'a1',{f1:'€85–95k',f2:'Hybrid',f3:5}); setCf(apps,'a2',{f1:'€100–115k',f2:'Remote',f3:5}); setCf(apps,'a3',{f1:'€80–90k',f2:'Hybrid',f3:4}); setCf(apps,'a9',{f1:'€92k + 0.3%',f2:'On-site',f3:4}); setCf(apps,'a6',{f2:'On-site',f3:3});
  setCf(orgs,'o1',{f6:'51–200',f7:4.1}); setCf(orgs,'o2',{f6:'201–1000',f7:4.5}); setCf(orgs,'o3',{f6:'1000+',f7:3.8});
  setCf(contacts,'c2',{f4:'linkedin.com/in/marcobianchi',f5:'Tessellate (ex-colleague)'}); setCf(contacts,'c6',{f5:'Berlin Go Meetup'}); setCf(contacts,'c16',{f5:'Rust Berlin'});
  projects.forEach((p,i) => { p.cf = {f8: i === 3 ? 'Shipped' : 'Active'}; p.created = '2026-09-01'; });
  docs.forEach(d => { d.created = d.versions[0].date; d.versions.forEach(v => { v.file = null; }); });
  const lists = {channels:[...CHANNELS], roles:[...ROLES], orgKinds:[...ORG_KINDS], docKinds:[...DOC_KINDS], stepKinds:[...STEP_KINDS]};
  const W = (type, size, cfg={}) => ({id:uid('w'), type, size, cfg});
  const dash = [W('kpis',3), W('today',1), W('waiting',1), W('quiet',1), W('followups',1), W('upcoming',1), W('targets',1),
    W('note',1,{title:'Scratchpad',text:'Ask Halcyon about on-call load.\nCounter Parcel & Pine at €98k before Fri.'}), W('chart',2,{metric:'apps',kind:'bar'}), W('pipeline',3)];
  const views = {apps:[{id:'v-hot',label:'Dream + active',f:{cat:['active']},tags:['dream'],sort:'last',group:'none',view:'table'}], contacts:[], orgs:[], docs:[], projects:[], pipeline:[]};
  const weeks = {
    '2026-11-09': {goals:[{id:uid('g'),text:'Submit Halcyon home assignment by Fri',done:false},{id:uid('g'),text:'Decide on Parcel & Pine offer (counter by Thu)',done:false},{id:uid('g'),text:'3 new referral conversations',done:true},{id:uid('g'),text:'Ship pgqueue v0.4 for the portfolio',done:false}],
      focus:['a1','a2','a9','a3'], review:'', targets:null},
    '2026-11-02': {goals:[{id:uid('g'),text:'Finish Fernway take-home',done:true},{id:uid('g'),text:'Apply to 10 roles',done:false},{id:uid('g'),text:'Prep Halcyon technical',done:true}], focus:['a1','a3'],
      review:'Strong interview week — Fernway take-home and Halcyon technical both landed. Applications slipped (2/10): batch them Tue + Thu mornings next week.', targets:{messages:25,applications:10,followups:15}},
  };
  const history = [{wk:'2026-09-28',msgs:14},{wk:'2026-10-05',msgs:18},{wk:'2026-10-12',msgs:22},{wk:'2026-10-19',msgs:21},{wk:'2026-10-26',msgs:19},{wk:'2026-11-02',msgs:20}];
  return {stages,orgs,contacts,apps,inter,docs,projects,routine,blocks,tasks,tags,history,weekTargets:{messages:25,applications:10,followups:15},
    tagColors, fields, lists, dash, views, weeks, routineDraft:null, routineLog:[{from:'2026-09-28',note:'First routine'},{from:'2026-11-02',note:'Moved interview prep to 13:00'}],
    user:{name:'Sam Okafor',title:'Senior Backend Engineer',location:'Berlin, Germany',email:'sam.okafor@hey.com',phone:'+49 151 2345 6789',linkedin:'linkedin.com/in/samokafor',github:'github.com/samokafor',website:'samokafor.dev',avatar:null,
      summary:'Backend engineer, 7 years in Go and Postgres. Payments, logistics and developer platforms. Looking for a senior or staff role on a product-minded infra team.',
      targetRoles:['Senior Backend Engineer','Staff Engineer','Platform Engineer'],targetLocations:['Berlin','Remote (EU)'],salaryMin:85000,salaryMax:105000,currency:'EUR',notice:'1 month',availableFrom:'2027-01-01',workAuth:'EU citizen',defaultCv:'d1'},
    settings:{quietDays:7,dayStart:8,dayEnd:22,landing:'dashboard',theme:'dark',calView:'week',remind:{followups:true,interviews:true,digest:true,digestTime:'08:30',lead:60,weekly:true}},
    v:DB_VERSION};
}

export function blocksFromRoutine(routine, ws) {
  const out = [];
  for (let k=0;k<7;k++) (routine[dow(addDays(ws,k))]||[]).forEach(r => out.push({id:uid('b'),date:addDays(ws,k),start:toMin(r.s),end:toMin(r.e),focus:r.focus,target:r.target?{...r.target}:null,notes:'',links:[],done:false,src:'routine',edited:false}));
  return out;
}

// ---------- derivations ----------
export const byId = (arr,id) => arr.find(x=>x.id===id);
export const stageOf = (db,a) => byId(db.stages,a.stageId) || db.stages[0];
export const orgName = (db,id) => (byId(db.orgs,id)||{}).name || '—';
const stamp = i => i.date + ' ' + (i.time||'00:00');
export function lastInter(db, pred) { let l = null; for (const i of db.inter) if (pred(i) && (!l || stamp(i) > stamp(l))) l = i; return l; }
export function currentOrg(db, c) { const h = c.hist.filter(x=>!x.to && byId(db.orgs,x.org)?.kind==='Employer'); const x = h[h.length-1] || c.hist.filter(x=>!x.to).slice(-1)[0] || c.hist.slice(-1)[0]; return x ? {...x, name: orgName(db,x.org)} : null; }

export function waitFor(db, kind, rec, N = 7) {
  const last = lastInter(db, kind==='app' ? i=>i.appId===rec.id : i=>i.contactId===rec.id);
  const days = last ? between(last.date, TODAY) : null;
  if (kind==='app') { const cat = stageOf(db,rec).cat; if (cat==='won'||cat==='lost') return {state:'closed',label:'Closed',days,last}; }
  if (rec.followUp) { const k = between(TODAY, rec.followUp); return k<=0 ? {state:'due',label:k<0?`Follow-up ${-k}d overdue`:'Follow-up today',days,last,k} : {state:'scheduled',label:'Follow up '+rel(rec.followUp),days,last,k}; }
  if (!last) return {state:'none',label:'Not started',days:null,last:null};
  if (last.who==='them') return {state:'me',label:'Waiting on me',days,last};
  if (days > N) return {state:'quiet',label:`Quiet ${days}d`,days,last};
  return {state:'them',label:'Waiting on them',days,last};
}
export const WAIT_LABEL = {me:'Waiting on me',due:'Follow-up due',them:'Waiting on them',quiet:'Quiet',scheduled:'Follow-up set',none:'Not started',closed:'Closed'};

export function metricCount(db, metric, date) {
  if (metric==='applications') return db.inter.filter(i=>i.date===date && i.sys==='applied').length;
  if (metric==='followups') return db.inter.filter(i=>i.date===date && i.who==='me' && i.fu).length;
  return db.inter.filter(i=>i.date===date && i.who==='me' && (i.type==='message'||i.type==='reply') && !i.sys && !i.fu).length;
}
export function weekCount(db, metric, ws) { let n = 0; for (let k=0;k<7;k++) n += metricCount(db, metric, addDays(ws,k)); return n; }
export function responded(db, a) { return db.inter.some(i=>i.appId===a.id && i.who==='them'); }

export function computeStats(db) {
  const applied = db.apps.filter(a=>a.appliedOn);
  const rate = list => { const r = list.filter(a=>responded(db,a)).length; return {n:list.length, r, pct: list.length? Math.round(100*r/list.length):0}; };
  const bySource = ['Referral','Meetup','Agency','Direct','LinkedIn'].map(ch => ({label:ch, ...rate(applied.filter(a=>a.channel===ch))}));
  const cvKeys = []; applied.forEach(a => { if (a.cv) { const k = a.cv.doc+'@'+a.cv.v; if (!cvKeys.includes(k)) cvKeys.push(k); } });
  cvKeys.sort();
  const byCv = cvKeys.map(k => { const [doc,v] = k.split('@'); const d = byId(db.docs,doc); return {label:`${d.name.replace('CV — ','')} v${v}`, doc, v:+v, ...rate(applied.filter(a=>a.cv && a.cv.doc===doc && a.cv.v===+v))}; });
  const reached = (a, cats) => cats.includes(stageOf(db,a).cat);
  const hadStep = a => a.steps.some(s=>s.status==='done');
  const funnel = [
    {label:'Applied', n: applied.length},
    {label:'Responded', n: applied.filter(a=>responded(db,a)).length},
    {label:'Interviewed', n: applied.filter(hadStep).length},
    {label:'Final round', n: applied.filter(a=>a.steps.some(s=>s.kind==='Final')).length},
    {label:'Offer', n: applied.filter(a=>stageOf(db,a).name==='Offer'||reached(a,['won'])).length},
  ];
  funnel.forEach((f,i)=>{ f.pct = i===0?100:Math.round(100*f.n/Math.max(1,funnel[i-1].n)); f.of = Math.round(100*f.n/Math.max(1,funnel[0].n)); });
  const weeks = db.history.map(h=>h.wk).concat([WEEK0]);
  const weekly = weeks.map((wk,i) => {
    const end = addDays(wk,7);
    const apps = applied.filter(a=>a.appliedOn>=wk && a.appliedOn<end).length;
    const interviews = db.apps.reduce((n,a)=>n+a.steps.filter(s=>s.date>=wk&&s.date<end&&s.status!=='cancelled'&&s.time).length,0);
    const msgs = wk===WEEK0 ? weekCount(db,'messages',wk)+weekCount(db,'followups',wk) : db.history[i].msgs;
    return {wk, label: fmtD(wk), apps, msgs, interviews, current: wk===WEEK0};
  });
  const responseDays = applied.map(a=>{ const f = db.inter.filter(i=>i.appId===a.id&&i.who==='them'&&i.date>=a.appliedOn).sort((x,y)=>stamp(x)<stamp(y)?-1:1)[0]; return f? between(a.appliedOn,f.date):null; }).filter(x=>x!==null).sort((a,b)=>a-b);
  const median = responseDays.length ? responseDays[Math.floor(responseDays.length/2)] : 0;
  const total = rate(applied);
  return {applied: applied.length, responseRate: total.pct, responded: total.r, bySource, byCv, funnel, weekly, median,
    interviewRate: Math.round(100*funnel[2].n/Math.max(1,applied.length)), offers: funnel[4].n,
    active: db.apps.filter(a=>stageOf(db,a).cat==='active').length};
}
