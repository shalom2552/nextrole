// GENERATED from src/*.js by esbuild (IIFE) so the prototype runs from file:// without a server. Read src/ instead.
(() => {
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // ../export/source/src/jt-data.js
  var jt_data_exports = {};
  __export(jt_data_exports, {
    CHANNELS: () => CHANNELS,
    DAYS: () => DAYS,
    DAYS_L: () => DAYS_L,
    DB_VERSION: () => DB_VERSION,
    DOC_KINDS: () => DOC_KINDS,
    FIELD_TYPES: () => FIELD_TYPES,
    METRICS: () => METRICS,
    NOW: () => NOW,
    ORG_KINDS: () => ORG_KINDS,
    ROLES: () => ROLES,
    STAGE_CATS: () => STAGE_CATS,
    STEP_KINDS: () => STEP_KINDS,
    TAG_COLORS: () => TAG_COLORS,
    TODAY: () => TODAY,
    TYPES: () => TYPES,
    WAIT_LABEL: () => WAIT_LABEL,
    WEEK0: () => WEEK0,
    addDays: () => addDays,
    between: () => between,
    blocksFromRoutine: () => blocksFromRoutine,
    bumpUid: () => bumpUid,
    byId: () => byId,
    computeStats: () => computeStats,
    currentOrg: () => currentOrg,
    d2n: () => d2n,
    dow: () => dow,
    fmtD: () => fmtD,
    fmtDW: () => fmtDW,
    hm: () => hm,
    lastInter: () => lastInter,
    makeData: () => makeData,
    metricCount: () => metricCount,
    n2d: () => n2d,
    orgName: () => orgName,
    rel: () => rel,
    responded: () => responded,
    setWeekStart: () => setWeekStart,
    stageOf: () => stageOf,
    toMin: () => toMin,
    uid: () => uid,
    waitFor: () => waitFor,
    weekCount: () => weekCount,
    weekStart: () => weekStart
  });
  var TODAY = "2026-11-11";
  var NOW = 11 * 60 + 40;
  var WEEK0 = "2026-11-09";
  var WSOFF = 0;
  var setWeekStart = (sun) => {
    WSOFF = sun ? 1 : 0;
    WEEK0 = weekStart(TODAY);
  };
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  var DAYS_L = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  var d2n = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
  var n2d = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  var addDays = (s, k) => n2d(d2n(s) + k);
  var between = (a, b) => Math.round(d2n(b) - d2n(a));
  var dow = (s) => (new Date(d2n(s) * 864e5).getUTCDay() + 6) % 7;
  var fmtD = (s) => s ? MON[+s.slice(5, 7) - 1] + " " + +s.slice(8, 10) : "";
  var fmtDW = (s) => DAYS[dow(s)] + " " + fmtD(s);
  var hm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  var toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  var rel = (s) => {
    if (!s) return "";
    const k = between(TODAY, s);
    return k === 0 ? "Today" : k === 1 ? "Tomorrow" : k === -1 ? "Yesterday" : k > 0 ? k < 7 ? DAYS[dow(s)] : fmtD(s) : k > -7 ? `${-k}d ago` : fmtD(s);
  };
  var weekStart = (s) => addDays(s, -((dow(s) + WSOFF) % 7));
  var _id = 1e3;
  var uid = (p) => p + ++_id;
  var bumpUid = (n) => {
    if (n > _id) _id = n;
  };
  var DB_VERSION = 3;
  var STAGE_CATS = ["open", "active", "won", "lost"];
  var CHANNELS = ["Referral", "LinkedIn", "Agency", "Direct", "Meetup"];
  var TYPES = ["message", "reply", "call", "meeting"];
  var STEP_KINDS = ["Intro", "Technical", "Home assignment", "HR", "Final", "Other"];
  var METRICS = { messages: "messages", applications: "applications", followups: "follow-ups" };
  var TAG_COLORS = ["gray", "red", "orange", "yellow", "green", "teal", "blue", "violet", "pink"];
  var FIELD_TYPES = [["text", "Text"], ["longtext", "Long text"], ["number", "Number"], ["date", "Date"], ["select", "Select"], ["checkbox", "Checkbox"], ["url", "Link"]];
  var ROLES = ["Recruiter", "Referrer", "Engineer", "Hiring manager", "HR", "Friend"];
  var ORG_KINDS = ["Employer", "Agency", "Academy", "Course", "Association"];
  var DOC_KINDS = ["CV", "Cover letter", "Job description"];
  function makeData() {
    const stages = [
      { id: "s1", name: "Wishlist", cat: "open" },
      { id: "s2", name: "Applied", cat: "open" },
      { id: "s3", name: "Screening", cat: "active" },
      { id: "s4", name: "Interviewing", cat: "active" },
      { id: "s5", name: "Offer", cat: "active" },
      { id: "s6", name: "Accepted", cat: "won" },
      { id: "s7", name: "Rejected", cat: "lost" },
      { id: "s8", name: "Closed", cat: "lost" }
    ];
    const O = (id, name, kind, site, loc, tags2 = [], note = "") => ({ id, name, kind, site, loc, tags: tags2, note, cf: {}, created: "2026-10-01" });
    const orgs = [
      O("o1", "Halcyon Payments", "Employer", "halcyon.dev", "Berlin", ["fintech", "go"], "Card issuing + payments core. ~40 engineers, Go + Postgres."),
      O("o2", "Tessellate", "Employer", "tessellate.io", "Remote (EU)", ["remote", "dream"], "Developer tooling. Strong platform team, public RFCs."),
      O("o3", "Fernway Logistics", "Employer", "fernway.com", "Hamburg \xB7 hybrid", ["go"]),
      O("o4", "Quillbit", "Employer", "quillbit.app", "Berlin", []),
      O("o5", "Ostrava Health", "Employer", "ostrava.health", "Munich", ["relocation"]),
      O("o6", "Brightline Mobility", "Employer", "brightline.eu", "Berlin", ["go"]),
      O("o7", "Cobalt Grid", "Employer", "cobaltgrid.energy", "Berlin", ["go", "rust"]),
      O("o8", "Lumen Analytics", "Employer", "lumenanalytics.com", "Remote", []),
      O("o9", "Parcel & Pine", "Employer", "parcelandpine.com", "Berlin", []),
      O("o10", "Vantage Cloud", "Employer", "vantagecloud.io", "Remote", ["remote"]),
      O("o11", "Atlas Maps", "Employer", "atlasmaps.dev", "Amsterdam", ["relocation", "go"]),
      O("o12", "Meridian Insurance", "Employer", "meridian-ins.de", "Frankfurt", []),
      O("o13", "Northbeam", "Employer", "northbeam.io", "London", []),
      O("o14", "Kiln Studio", "Employer", "kiln.studio", "Berlin", []),
      O("o15", "Halden Robotics", "Employer", "haldenrobotics.com", "Berlin", ["rust"]),
      O("o16", "Orbitly", "Employer", "orbitly.space", "Remote", ["remote"]),
      O("o17", "Ridgeway Talent", "Agency", "ridgewaytalent.com", "Berlin", ["agency"]),
      O("o18", "Kestrel Recruiting", "Agency", "kestrel-rec.com", "London", ["agency"]),
      O("o19", "Berlin Go Meetup", "Association", "meetup.com/berlin-go", "Berlin", ["meetup", "go"]),
      O("o20", "Rust Berlin", "Association", "rust.berlin", "Berlin", ["meetup", "rust"]),
      O("o21", "Spree Code Academy", "Academy", "spreecode.de", "Berlin", []),
      O("o22", "Distributed Systems in Practice", "Course", "dsip.course", "Online", []),
      O("o23", "Plover", "Employer", "plover.so", "Berlin"),
      O("o24", "Sundial HR", "Employer", "sundialhr.com", "Remote"),
      O("o25", "Gridlock Games", "Employer", "gridlock.gg", "Berlin"),
      O("o26", "Mintcake", "Employer", "mintcake.io", "Vienna"),
      O("o27", "Ferrous Labs", "Employer", "ferrouslabs.dev", "Berlin", ["rust"]),
      O("o28", "Dovetail Freight", "Employer", "dovetailfreight.com", "Hamburg"),
      O("o29", "Saltmarsh", "Employer", "saltmarsh.cloud", "Remote"),
      O("o30", "Copperleaf", "Employer", "copperleaf.de", "Berlin", ["go"]),
      O("o31", "Wavelet", "Employer", "wavelet.fm", "Berlin"),
      O("o32", "Juniper Bank", "Employer", "juniperbank.de", "Frankfurt", ["fintech"])
    ];
    const C = (id, name, role, email, hist, tags2 = [], extra = {}) => ({ id, name, role, email, hist: hist.map(([org, title, from, to]) => ({ org, title, from, to })), tags: tags2, followUp: null, phone: "", cf: {}, created: "2026-10-01", ...extra });
    const contacts = [
      C("c1", "Lena Hartmann", "Recruiter", "lena.hartmann@halcyon.dev", [["o18", "Recruiter", "2019-04", "2023-08"], ["o1", "Senior Talent Partner", "2023-09", null]], ["fintech"], { phone: "+49 30 5550 1182" }),
      C("c2", "Marco Bianchi", "Referrer", "marco@bianchi.dev", [["o2", "Senior Engineer", "2019-06", "2022-11"], ["o1", "Staff Engineer", "2022-12", null]], ["go"]),
      C("c3", "Priya Raman", "Hiring manager", "priya.raman@fernway.com", [["o28", "Tech Lead", "2018-02", "2022-05"], ["o3", "Engineering Manager, Routing", "2022-06", null]]),
      C("c4", "Jonas Weber", "Recruiter", "jonas@ridgewaytalent.com", [["o17", "Senior Consultant", "2021-01", null]], ["agency"]),
      C("c5", "Aisha Bello", "Friend", "aisha.bello@gmail.com", [["o21", "Mentor", "2020-03", "2022-09"], ["o4", "Senior Engineer", "2023-01", null]]),
      C("c6", "Tom Fischer", "Engineer", "tom@cobaltgrid.energy", [["o19", "Co-organizer", "2019-05", null], ["o7", "Engineering Manager", "2024-02", null]], ["meetup", "go"]),
      C("c7", "Sofia Alves", "Recruiter", "sofia@lumenanalytics.com", [["o8", "Talent Acquisition", "2022-03", null]]),
      C("c8", "Daniel Kim", "Engineer", "dkim@vantagecloud.io", [["o19", "Speaker", "2023-10", "2023-10"], ["o10", "Senior SRE", "2021-07", null]], ["meetup"]),
      C("c9", "Nora Schulz", "HR", "nora.schulz@ostrava.health", [["o5", "People Partner", "2023-04", null]]),
      C("c10", "Felix Braun", "Hiring manager", "felix@parcelandpine.com", [["o14", "Lead Engineer", "2016-08", "2020-01"], ["o9", "CTO", "2020-02", null]]),
      C("c11", "Hana Ito", "Recruiter", "hana.ito@brightline.eu", [["o17", "Consultant", "2021-03", "2024-04"], ["o6", "Technical Recruiter", "2024-05", null]]),
      C("c12", "Ben Carter", "Recruiter", "ben.carter@kestrel-rec.com", [["o18", "Principal Consultant", "2020-09", null]], ["agency"]),
      C("c13", "Eva Lindqvist", "Engineer", "eva@tessellate.io", [["o2", "Staff Engineer", "2021-02", null]], ["dream"]),
      C("c14", "Ravi Menon", "Friend", "ravi.menon@hey.com", [["o21", "Bootcamp cohort", "2019-09", "2020-02"], ["o13", "Principal Engineer", "2022-01", null]]),
      C("c15", "Julia Novak", "Recruiter", "julia@tessellate.io", [["o2", "Recruiter, Engineering", "2022-08", null]]),
      C("c16", "Mia Schr\xF6der", "Engineer", "mia@atlasmaps.dev", [["o20", "Organizer", "2021-01", null], ["o11", "Backend Engineer", "2023-06", null]], ["rust"]),
      C("c17", "Leo Martins", "Hiring manager", "leo@haldenrobotics.com", [["o15", "Engineering Manager", "2024-01", null]]),
      C("c18", "Clara Voss", "Recruiter", "clara@orbitly.space", [["o16", "Head of Talent", "2025-02", null]], ["remote"])
    ];
    const cv = (doc, date) => {
      const d = docs.find((x) => x.id === doc);
      let v = 1;
      d.versions.forEach((x) => {
        if (x.date <= date) v = x.v;
      });
      return { doc, v };
    };
    const docs = [
      { id: "d1", name: "CV \u2014 Backend", kind: "CV", tags: [], versions: [{ v: 1, date: "2026-09-24", note: "First pass from old resume" }, { v: 2, date: "2026-10-02", note: "Quantified impact, cut to one page" }, { v: 3, date: "2026-10-09", note: "Lead with Go + Postgres" }, { v: 4, date: "2026-10-19", note: "Added pgqueue + on-call story" }] },
      { id: "d2", name: "CV \u2014 Platform / SRE", kind: "CV", tags: [], versions: [{ v: 1, date: "2026-10-10", note: "Fork of Backend v3, infra first" }, { v: 2, date: "2026-10-17", note: "Kubernetes migration story up top" }] },
      { id: "d3", name: "Cover letter \u2014 Base", kind: "Cover letter", tags: [], versions: [{ v: 1, date: "2026-09-25", note: "" }, { v: 2, date: "2026-10-18", note: "Shorter, 180 words" }] },
      { id: "d4", name: "Cover letter \u2014 Halcyon", kind: "Cover letter", tags: ["fintech"], versions: [{ v: 1, date: "2026-10-21", note: "Payments Core focus" }] },
      { id: "d5", name: "JD \u2014 Halcyon Payments Core", kind: "Job description", tags: [], versions: [{ v: 1, date: "2026-10-20", note: "Saved from careers page" }] },
      { id: "d6", name: "JD \u2014 Tessellate Developer Platform", kind: "Job description", tags: [], versions: [{ v: 1, date: "2026-10-19", note: "" }, { v: 2, date: "2026-11-02", note: "Posting updated: Staff level" }] },
      { id: "d7", name: "JD \u2014 Fernway Routing", kind: "Job description", tags: [], versions: [{ v: 1, date: "2026-10-09", note: "Sent by Jonas" }] },
      { id: "d8", name: "JD \u2014 Parcel & Pine Lead", kind: "Job description", tags: [], versions: [{ v: 1, date: "2026-10-13", note: "" }] }
    ];
    const projects = [
      { id: "p1", name: "pgqueue", desc: "Postgres-backed job queue for Go with exactly-once handlers and a tiny admin UI.", stack: ["Go", "Postgres"], link: "github.com/samokafor/pgqueue", tags: ["go"] },
      { id: "p2", name: "ledgerlite", desc: "Double-entry ledger service in Rust. 40k tx/s on a laptop, property-tested.", stack: ["Rust", "gRPC"], link: "github.com/samokafor/ledgerlite", tags: ["rust", "fintech"] },
      { id: "p3", name: "tilecache", desc: "Vector tile cache in front of PostGIS with request coalescing.", stack: ["Go", "Redis", "PostGIS"], link: "github.com/samokafor/tilecache", tags: ["go"] },
      { id: "p4", name: "Talk: Backpressure in Go", desc: "Berlin Go Meetup, Sep 2026. Slides + recording.", stack: ["Talk"], link: "speakerdeck.com/samokafor/backpressure", tags: ["meetup", "go"] }
    ];
    const A = (id, orgId, role, stageId, channel, ref, cvDoc, appliedOn, o = {}) => ({ id, orgId, role, stageId, channel, refContact: ref && ref[0] === "c" ? ref : null, refOrg: ref && ref[0] === "o" ? ref : null, cv: appliedOn && cvDoc ? cv(cvDoc, appliedOn) : cvDoc ? { doc: cvDoc, v: docs.find((d) => d.id === cvDoc).versions.length } : null, appliedOn, created: appliedOn || "2026-11-08", followUp: null, cf: {}, contacts: [], tags: [], steps: [], docs: [], projects: [], link: "", notes: "", ...o });
    const S = (kind, date, time, dur, status) => ({ id: uid("st"), kind, date, time, dur, status });
    const apps = [
      A("a1", "o1", "Senior Backend Engineer, Payments Core", "s4", "Referral", "c2", "d1", "2026-10-21", {
        contacts: ["c1", "c2"],
        tags: ["fintech", "go", "dream"],
        link: "halcyon.dev/careers/payments-core",
        docs: [{ doc: "d5", v: 1 }, { doc: "d4", v: 1 }],
        projects: ["p1", "p2"],
        notes: "Go + Postgres, ~40 engineers. Ask about on-call rotation and how incidents are reviewed. Band 85\u201395k.",
        steps: [S("Intro", "2026-10-27", "10:00", 30, "done"), S("Technical", "2026-11-05", "13:00", 90, "done"), S("HR", "2026-11-12", "15:00", 45, "scheduled"), S("Home assignment", "2026-11-13", null, 0, "scheduled")]
      }),
      A("a2", "o2", "Staff Engineer, Developer Platform", "s4", "LinkedIn", null, "d2", "2026-10-19", {
        contacts: ["c15", "c13"],
        tags: ["remote", "dream"],
        link: "tessellate.io/jobs/staff-platform",
        docs: [{ doc: "d6", v: 2 }],
        projects: ["p1", "p4"],
        notes: "Panel: Eva (Staff) + EM. Expect build-system + CI questions. Read their RFC on remote caching.",
        steps: [S("Intro", "2026-10-29", "15:00", 30, "done"), S("Technical", "2026-11-11", "14:00", 90, "scheduled")]
      }),
      A("a3", "o3", "Backend Engineer, Routing", "s4", "Agency", "o17", "d1", "2026-10-12", {
        contacts: ["c4", "c3"],
        tags: ["go"],
        docs: [{ doc: "d7", v: 1 }],
        projects: ["p3"],
        notes: "Hybrid, 2 days Hamburg \u2014 ask about travel budget. Final with Priya + CTO.",
        steps: [S("Intro", "2026-10-16", "11:00", 30, "done"), S("Technical", "2026-10-28", "10:00", 60, "done"), S("Home assignment", "2026-11-02", null, 0, "done"), S("Final", "2026-11-13", "16:00", 60, "scheduled")]
      }),
      A("a4", "o4", "Senior Software Engineer, Learning Platform", "s3", "Referral", "c5", "d1", "2026-10-22", { contacts: ["c5"] }),
      A("a5", "o5", "Platform Engineer", "s2", "Direct", null, "d1", "2026-11-02", { contacts: ["c9"], tags: ["relocation"] }),
      A("a6", "o6", "Go Engineer, Fleet Services", "s3", "LinkedIn", "c11", "d1", "2026-11-04", { contacts: ["c11"], tags: ["go"], steps: [S("Intro", "2026-11-06", "16:00", 20, "done")] }),
      A("a7", "o7", "Senior Backend Engineer, Trading Systems", "s2", "Meetup", "c6", "d1", "2026-11-09", { contacts: ["c6"], tags: ["go", "rust"], projects: ["p2"] }),
      A("a8", "o8", "Data Platform Engineer", "s7", "LinkedIn", null, "d1", "2026-10-05", { contacts: ["c7"] }),
      A("a9", "o9", "Lead Backend Engineer", "s5", "Direct", null, "d1", "2026-10-13", {
        contacts: ["c10"],
        followUp: "2026-11-12",
        docs: [{ doc: "d8", v: 1 }],
        projects: ["p1"],
        notes: "Offer \u20AC92k + 0.3% equity. Deadline Fri 13 Nov. Counter at \u20AC98k or 0.5%? Compare with Halcyon timeline first.",
        steps: [S("Intro", "2026-10-17", "16:00", 30, "done"), S("Technical", "2026-10-24", "10:00", 90, "done"), S("Final", "2026-10-31", "14:00", 120, "done")]
      }),
      A("a10", "o10", "Backend Engineer, SRE", "s1", "Meetup", "c8", "d2", null, { contacts: ["c8"], tags: ["remote"], created: "2026-11-10" }),
      A("a11", "o11", "Senior Go Developer", "s1", "Direct", null, null, null, { contacts: ["c16"], tags: ["relocation", "go"], created: "2026-11-09" }),
      A("a12", "o12", "Backend Engineer, Claims", "s2", "Agency", "o18", "d1", "2026-10-20", { contacts: ["c12"], followUp: "2026-11-10" }),
      A("a13", "o13", "Senior Engineer", "s8", "Referral", "c14", "d1", "2026-09-30", { contacts: ["c14"] }),
      A("a14", "o14", "Backend Developer", "s7", "LinkedIn", null, "d1", "2026-10-15", { steps: [S("Intro", "2026-10-20", "11:00", 30, "done"), S("Technical", "2026-10-27", "14:00", 60, "done")] }),
      A("a15", "o15", "Software Engineer, Robot Fleet API", "s2", "LinkedIn", null, "d1", "2026-11-10", { contacts: ["c17"], tags: ["rust"] }),
      A("a16", "o16", "Backend Engineer", "s1", "Direct", null, null, null, { contacts: ["c18"], tags: ["remote"], created: "2026-11-05" })
    ];
    const inter = [];
    const X = (date, time, type, who, contactId, appId, summary, f = {}) => inter.push({ id: uid("i"), date: "2026-" + date, time, type, who, contactId, appId, summary, sys: f.sys || null, fu: !!f.fu });
    X("10-14", "18:20", "message", "me", "c2", "a1", "Asked Marco about the Payments Core opening");
    X("10-15", "09:02", "reply", "them", "c2", "a1", "Happy to refer \u2014 submitted the internal referral");
    X("10-21", "10:30", "message", "me", "c2", "a1", "Applied through referral link", { sys: "applied" });
    X("10-23", "11:15", "message", "them", "c1", "a1", "Invite to a 30-min intro call");
    X("10-27", "10:00", "meeting", "me", "c1", "a1", "Intro call \u2014 team structure, on-call, salary band");
    X("10-30", "14:20", "message", "them", "c1", "a1", "Scheduling the technical round");
    X("10-30", "15:05", "reply", "me", "c1", "a1", "Confirmed Thu 5 Nov, 13:00");
    X("11-05", "13:00", "meeting", "me", "c1", "a1", "Technical: live coding a token-bucket rate limiter");
    X("11-09", "16:40", "message", "them", "c1", "a1", "Home assignment sent \u2014 due Fri 13 Nov. HR call Thu 15:00");
    X("10-19", "21:40", "message", "me", null, "a2", "Applied on LinkedIn", { sys: "applied" });
    X("10-24", "10:05", "message", "them", "c15", "a2", "Screening invite");
    X("10-24", "12:30", "reply", "me", "c15", "a2", "Booked intro for Oct 29");
    X("10-29", "15:00", "meeting", "me", "c15", "a2", "Intro \u2014 platform team scope, fully remote EU");
    X("11-03", "09:40", "message", "them", "c15", "a2", "Technical round options");
    X("11-04", "08:55", "reply", "me", "c15", "a2", "Confirmed Wed 11 Nov, 14:00");
    X("10-08", "16:10", "message", "them", "c4", "a3", "Backend role at Fernway \u2014 interested?");
    X("10-09", "08:30", "reply", "me", "c4", "a3", "Yes \u2014 sent CV, asked about team and stack");
    X("10-12", "14:00", "message", "me", "c4", "a3", "Jonas submitted my profile", { sys: "applied" });
    X("10-16", "11:00", "meeting", "me", "c3", "a3", "Intro with Priya");
    X("10-28", "10:00", "meeting", "me", "c3", "a3", "Technical: routing service design");
    X("11-02", "19:30", "message", "me", "c4", "a3", "Submitted take-home (route batching)");
    X("11-06", "17:20", "call", "them", "c4", "a3", "Feedback positive \u2014 final with Priya + CTO");
    X("11-07", "09:10", "reply", "me", "c4", "a3", "Confirmed final for Fri 13 Nov, 16:00");
    X("10-20", "19:00", "message", "me", "c5", "a4", "Asked Aisha about the Learning Platform team");
    X("10-21", "08:15", "reply", "them", "c5", "a4", "Referred you \u2014 recruiter is Ola");
    X("10-22", "10:00", "message", "me", "c5", "a4", "Applied via referral", { sys: "applied" });
    X("10-28", "09:30", "message", "me", "c5", "a4", "Asked if the recruiter had seen it", { fu: true });
    X("11-02", "11:20", "message", "me", null, "a5", "Applied on careers page", { sys: "applied" });
    X("11-03", "13:40", "message", "them", "c11", "a6", "Reached out about Fleet Services");
    X("11-04", "09:00", "reply", "me", "c11", "a6", "Interested \u2014 shared CV", { sys: "applied" });
    X("11-06", "16:00", "call", "me", "c11", "a6", "Screening call, 20 min");
    X("11-10", "17:45", "message", "them", "c11", "a6", "Proposed technical slots: Mon 16 or Tue 17 Nov");
    X("10-29", "20:30", "meeting", "them", "c6", "a7", "Met at Berlin Go Meetup \u2014 suggested I apply");
    X("11-09", "09:05", "message", "me", "c6", "a7", "Thanks for the intro \u2014 applying today");
    X("11-09", "11:10", "message", "me", null, "a7", "Applied with CV \u2014 Backend v4", { sys: "applied" });
    X("10-05", "10:00", "message", "me", null, "a8", "Applied on LinkedIn", { sys: "applied" });
    X("10-14", "15:00", "message", "them", "c7", "a8", "Moving forward with other candidates");
    X("11-09", "10:15", "message", "me", "c7", "a8", "Asked for feedback on the rejection", { fu: true });
    X("10-13", "09:00", "message", "me", "c10", "a9", "Applied directly, emailed Felix", { sys: "applied" });
    X("10-15", "12:00", "reply", "them", "c10", "a9", "Let\u2019s talk this week");
    X("10-17", "16:00", "meeting", "me", "c10", "a9", "Intro with Felix");
    X("10-24", "10:00", "meeting", "me", "c10", "a9", "Technical: system design (order routing)");
    X("10-31", "14:00", "meeting", "me", "c10", "a9", "Final: team panel");
    X("11-06", "18:05", "message", "them", "c10", "a9", "Offer \u2014 \u20AC92k + 0.3% equity, reply by 13 Nov");
    X("11-10", "09:20", "message", "me", "c8", "a10", "Asked about the SRE team at Vantage");
    X("10-16", "11:00", "message", "them", "c12", "a12", "Claims platform role at Meridian");
    X("10-17", "09:00", "reply", "me", "c12", "a12", "Interested, sent CV");
    X("10-20", "13:00", "message", "me", "c12", "a12", "Ben submitted my profile", { sys: "applied" });
    X("10-30", "10:00", "message", "me", "c12", "a12", "Any news from Meridian?", { fu: true });
    X("09-30", "10:00", "message", "me", "c14", "a13", "Ravi referred me", { sys: "applied" });
    X("10-06", "14:00", "call", "me", null, "a13", "Recruiter screen");
    X("10-20", "09:00", "message", "me", null, "a13", "Withdrew \u2014 role moved to on-site London");
    X("10-15", "10:10", "message", "me", null, "a14", "Applied on LinkedIn", { sys: "applied" });
    X("10-20", "11:00", "meeting", "me", null, "a14", "Intro call");
    X("10-27", "14:00", "meeting", "me", null, "a14", "Technical: pairing session");
    X("11-03", "16:00", "message", "them", null, "a14", "Rejected after technical \u2014 wanted more frontend");
    X("11-10", "10:40", "message", "me", null, "a15", "Applied on LinkedIn", { sys: "applied" });
    X("11-09", "09:15", "message", "me", "c5", null, "Coffee next week? Want your read on Quillbit");
    X("11-09", "09:25", "message", "me", "c16", "a11", "Interested in the Atlas Maps Go team");
    X("11-09", "09:40", "message", "me", "c17", "a15", "Asked about the Robot Fleet API team");
    X("11-09", "09:50", "message", "me", "c18", "a16", "Intro re: Orbitly backend role");
    X("11-09", "16:10", "message", "me", "c4", null, "Asked for feedback on Dovetail", { fu: true });
    X("11-09", "16:30", "message", "me", "c14", null, "Checked in on Northbeam feedback", { fu: true });
    X("11-10", "09:30", "message", "me", "c14", null, "Asked Ravi for intros at Vantage");
    X("11-10", "09:45", "message", "me", "c2", null, "Quick update, thanks again");
    X("11-10", "09:55", "message", "me", "c16", "a11", "Sent pgqueue repo link");
    X("11-10", "16:05", "message", "me", "c18", "a16", "Followed up on the Orbitly role", { fu: true });
    X("11-10", "16:20", "message", "me", "c13", null, "Asked a question on the remote caching RFC", { fu: true });
    X("11-11", "09:10", "message", "me", "c17", null, "Sent notes after the call");
    X("11-11", "09:30", "message", "me", "c13", null, "Thanks for the RFC pointers");
    X("11-11", "10:50", "reply", "them", "c16", null, "Happy to chat Friday \u2014 30 min?");
    [["11-02", 5, 3], ["11-03", 4, 3], ["11-04", 5, 3], ["11-05", 4, 2], ["11-06", 4, 2]].forEach(([d, m, fu]) => {
      for (let k = 0; k < m; k++) X(d, `09:${String(10 + k * 9).padStart(2, "0")}`, "message", "me", null, null, "Outreach message");
      for (let k = 0; k < fu; k++) X(d, `16:${String(5 + k * 11).padStart(2, "0")}`, "message", "me", null, null, "Follow-up", { fu: true });
    });
    const older = [
      ["a17", "o23", "Backend Engineer", "s7", "LinkedIn", "2026-09-29", "2026-10-08"],
      ["a18", "o24", "Senior Node.js Engineer", "s8", "Direct", "2026-09-30", null],
      ["a19", "o25", "Server Engineer", "s7", "LinkedIn", "2026-10-06", "2026-10-09"],
      ["a20", "o26", "Backend Engineer", "s8", "Direct", "2026-10-07", null],
      ["a21", "o27", "Rust Engineer", "s7", "Meetup", "2026-10-12", "2026-10-14", "d2"],
      ["a22", "o28", "Senior Backend Engineer", "s8", "Agency", "2026-10-08", "2026-10-10"],
      ["a23", "o29", "Platform Engineer", "s7", "LinkedIn", "2026-10-13", "2026-10-20", "d2"],
      ["a24", "o30", "Go Engineer", "s2", "Direct", "2026-10-16", null],
      ["a25", "o31", "Backend Engineer", "s8", "LinkedIn", "2026-09-28", null],
      ["a26", "o32", "Senior Backend Engineer", "s7", "Agency", "2026-10-19", "2026-10-23"]
    ];
    older.forEach(([id, o, role, st, ch, ap, resp, doc]) => {
      apps.push(A(id, o, role, st, ch, ch === "Agency" ? id === "a22" ? "o17" : "o18" : ch === "Meetup" ? "o20" : null, doc || "d1", ap, id === "a21" ? { steps: [S("Technical", "2026-10-21", "11:00", 60, "done")] } : id === "a19" || id === "a26" ? { steps: [S("Intro", resp, "10:00", 30, "done")] } : {}));
      X(ap.slice(5), "10:00", "message", "me", null, id, "Applied", { sys: "applied" });
      if (resp) X(resp.slice(5), "12:00", "message", "them", null, id, st === "s7" && !["a19", "a21", "a26"].includes(id) ? "Not moving forward" : "Recruiter replied");
      if (["a19", "a21", "a26"].includes(id)) X(addDays(resp, 7).slice(5), "15:00", "message", "them", null, id, "Not moving forward");
    });
    const routine = {
      0: [{ s: "08:30", e: "09:00", focus: "Plan the day" }, { s: "09:00", e: "10:00", focus: "Outreach", target: { metric: "messages", n: 5 } }, { s: "10:00", e: "12:00", focus: "Applications", target: { metric: "applications", n: 2 } }, { s: "13:00", e: "14:00", focus: "Interview prep" }, { s: "16:00", e: "17:00", focus: "Follow-ups", target: { metric: "followups", n: 3 } }],
      5: [{ s: "10:00", e: "11:30", focus: "Side project" }],
      6: []
    };
    [1, 2, 3].forEach((k) => routine[k] = routine[0].map((b) => ({ ...b })));
    routine[4] = routine[0].slice(0, 4).map((b) => ({ ...b })).concat([{ s: "16:00", e: "17:00", focus: "Weekly review" }]);
    const blocks = blocksFromRoutine(routine, WEEK0);
    const adj = (date, focus, s, e) => {
      const b = blocks.find((x) => x.date === date && x.focus === focus);
      if (b) {
        b.start = toMin(s);
        b.end = toMin(e);
        b.edited = true;
      }
      return b;
    };
    adj("2026-11-11", "Interview prep", "12:30", "13:45").notes = "Tessellate: build graph, remote caching, incident story (Q3 outage).";
    adj("2026-11-12", "Interview prep", "13:30", "14:45").notes = "Halcyon HR: comp expectations, notice period, on-call.";
    adj("2026-11-13", "Weekly review", "17:15", "18:00");
    blocks.push({ id: uid("b"), date: "2026-11-12", start: toMin("18:30"), end: toMin("21:00"), focus: "Berlin Go Meetup", target: { metric: "messages", n: 3 }, notes: "Talk on structured logging. Find Tom + the Atlas Maps folks.", links: [{ type: "org", id: "o19" }], done: false });
    blocks.forEach((b) => {
      if (b.date < TODAY || b.date === TODAY && b.end <= NOW) b.done = true;
    });
    blocks.find((b) => b.date === "2026-11-11" && b.focus === "Outreach").links = [{ type: "contact", id: "c17" }, { type: "contact", id: "c13" }];
    blocks.find((b) => b.date === "2026-11-11" && b.focus === "Applications").links = [{ type: "app", id: "a10" }, { type: "app", id: "a11" }];
    blocks.find((b) => b.date === "2026-11-11" && b.focus === "Interview prep").links = [{ type: "app", id: "a2" }];
    const bid = (date, focus) => (blocks.find((b) => b.date === date && b.focus === focus) || {}).id || null;
    const T = (date, title, o = {}) => ({ id: uid("t"), date, title, done: false, blockId: null, appId: null, recur: null, ...o });
    const tasks = [
      T("2026-11-09", "Set week targets", { done: true, recur: "Weekly \xB7 Mon", blockId: bid("2026-11-09", "Plan the day") }),
      T("2026-11-10", "Polish pgqueue README", { done: true }),
      T("2026-11-11", "DM 3 people from the Go Meetup list", { done: true, blockId: bid("2026-11-11", "Outreach") }),
      T("2026-11-11", "Tailor CV \u2014 Platform for Vantage", { blockId: bid("2026-11-11", "Applications"), appId: "a10" }),
      T("2026-11-11", "Draft Atlas Maps application", { blockId: bid("2026-11-11", "Applications"), appId: "a11" }),
      T("2026-11-11", "Review Tessellate RFCs on remote caching", { done: true, blockId: bid("2026-11-11", "Interview prep"), appId: "a2" }),
      T("2026-11-11", "Reply to Hana with a technical slot", { appId: "a6" }),
      T("2026-11-11", "Nudge Meridian via Ben", { appId: "a12", blockId: bid("2026-11-11", "Follow-ups") }),
      T("2026-11-12", "Thank-you note to Tessellate panel", { appId: "a2" }),
      T("2026-11-12", "Decide on Parcel & Pine counter", { appId: "a9" }),
      T("2026-11-13", "Submit Halcyon home assignment", { appId: "a1" }),
      T("2026-11-13", "Review Stats: response rate by CV", { recur: "Weekly \xB7 Fri", blockId: bid("2026-11-13", "Weekly review") })
    ];
    const tags = ["go", "rust", "fintech", "remote", "relocation", "dream", "agency", "meetup", "urgent"];
    const tagColors = { go: "blue", rust: "orange", fintech: "green", remote: "violet", relocation: "teal", dream: "pink", agency: "gray", meetup: "yellow", urgent: "red" };
    const fields = {
      apps: [{ id: "f1", label: "Salary range", type: "text", table: true }, { id: "f2", label: "Work mode", type: "select", options: ["On-site", "Hybrid", "Remote"], table: true }, { id: "f3", label: "Excitement (1\u20135)", type: "number", table: false }],
      contacts: [{ id: "f4", label: "LinkedIn", type: "url", table: false }, { id: "f5", label: "Met at", type: "text", table: true }],
      orgs: [{ id: "f6", label: "Company size", type: "select", options: ["1\u201350", "51\u2013200", "201\u20131000", "1000+"], table: true }, { id: "f7", label: "Glassdoor rating", type: "number", table: false }],
      docs: [],
      projects: [{ id: "f8", label: "Status", type: "select", options: ["Active", "Shipped", "Archived"], table: true }]
    };
    const setCf = (list, id, v) => {
      const r = list.find((x) => x.id === id);
      if (r) r.cf = { ...r.cf, ...v };
    };
    setCf(apps, "a1", { f1: "\u20AC85\u201395k", f2: "Hybrid", f3: 5 });
    setCf(apps, "a2", { f1: "\u20AC100\u2013115k", f2: "Remote", f3: 5 });
    setCf(apps, "a3", { f1: "\u20AC80\u201390k", f2: "Hybrid", f3: 4 });
    setCf(apps, "a9", { f1: "\u20AC92k + 0.3%", f2: "On-site", f3: 4 });
    setCf(apps, "a6", { f2: "On-site", f3: 3 });
    setCf(orgs, "o1", { f6: "51\u2013200", f7: 4.1 });
    setCf(orgs, "o2", { f6: "201\u20131000", f7: 4.5 });
    setCf(orgs, "o3", { f6: "1000+", f7: 3.8 });
    setCf(contacts, "c2", { f4: "linkedin.com/in/marcobianchi", f5: "Tessellate (ex-colleague)" });
    setCf(contacts, "c6", { f5: "Berlin Go Meetup" });
    setCf(contacts, "c16", { f5: "Rust Berlin" });
    projects.forEach((p, i) => {
      p.cf = { f8: i === 3 ? "Shipped" : "Active" };
      p.created = "2026-09-01";
    });
    docs.forEach((d) => {
      d.created = d.versions[0].date;
      d.versions.forEach((v) => {
        v.file = null;
      });
    });
    const lists = { channels: [...CHANNELS], roles: [...ROLES], orgKinds: [...ORG_KINDS], docKinds: [...DOC_KINDS], stepKinds: [...STEP_KINDS] };
    const W = (type, size, cfg = {}) => ({ id: uid("w"), type, size, cfg });
    const dash = [
      W("kpis", 3),
      W("today", 1),
      W("waiting", 1),
      W("quiet", 1),
      W("followups", 1),
      W("upcoming", 1),
      W("targets", 1),
      W("note", 1, { title: "Scratchpad", text: "Ask Halcyon about on-call load.\nCounter Parcel & Pine at \u20AC98k before Fri." }),
      W("chart", 2, { metric: "apps", kind: "bar" }),
      W("pipeline", 3)
    ];
    const views = { apps: [{ id: "v-hot", label: "Dream + active", f: { cat: ["active"] }, tags: ["dream"], sort: "last", group: "none", view: "table" }], contacts: [], orgs: [], docs: [], projects: [], pipeline: [] };
    const weeks = {
      "2026-11-09": {
        goals: [{ id: uid("g"), text: "Submit Halcyon home assignment by Fri", done: false }, { id: uid("g"), text: "Decide on Parcel & Pine offer (counter by Thu)", done: false }, { id: uid("g"), text: "3 new referral conversations", done: true }, { id: uid("g"), text: "Ship pgqueue v0.4 for the portfolio", done: false }],
        focus: ["a1", "a2", "a9", "a3"],
        review: "",
        targets: null
      },
      "2026-11-02": {
        goals: [{ id: uid("g"), text: "Finish Fernway take-home", done: true }, { id: uid("g"), text: "Apply to 10 roles", done: false }, { id: uid("g"), text: "Prep Halcyon technical", done: true }],
        focus: ["a1", "a3"],
        review: "Strong interview week \u2014 Fernway take-home and Halcyon technical both landed. Applications slipped (2/10): batch them Tue + Thu mornings next week.",
        targets: { messages: 25, applications: 10, followups: 15 }
      }
    };
    const history = [{ wk: "2026-09-28", msgs: 14 }, { wk: "2026-10-05", msgs: 18 }, { wk: "2026-10-12", msgs: 22 }, { wk: "2026-10-19", msgs: 21 }, { wk: "2026-10-26", msgs: 19 }, { wk: "2026-11-02", msgs: 20 }];
    return {
      stages,
      orgs,
      contacts,
      apps,
      inter,
      docs,
      projects,
      routine,
      blocks,
      tasks,
      tags,
      history,
      weekTargets: { messages: 25, applications: 10, followups: 15 },
      tagColors,
      fields,
      lists,
      dash,
      views,
      weeks,
      routineDraft: null,
      routineLog: [{ from: "2026-09-28", note: "First routine" }, { from: "2026-11-02", note: "Moved interview prep to 13:00" }],
      user: {
        name: "Sam Okafor",
        title: "Senior Backend Engineer",
        location: "Berlin, Germany",
        email: "sam.okafor@hey.com",
        phone: "+49 151 2345 6789",
        linkedin: "linkedin.com/in/samokafor",
        github: "github.com/samokafor",
        website: "samokafor.dev",
        avatar: null,
        summary: "Backend engineer, 7 years in Go and Postgres. Payments, logistics and developer platforms. Looking for a senior or staff role on a product-minded infra team.",
        targetRoles: ["Senior Backend Engineer", "Staff Engineer", "Platform Engineer"],
        targetLocations: ["Berlin", "Remote (EU)"],
        salaryMin: 85e3,
        salaryMax: 105e3,
        currency: "EUR",
        notice: "1 month",
        availableFrom: "2027-01-01",
        workAuth: "EU citizen",
        defaultCv: "d1"
      },
      settings: { quietDays: 7, dayStart: 8, dayEnd: 22, landing: "dashboard", theme: "dark", calView: "week", remind: { followups: true, interviews: true, digest: true, digestTime: "08:30", lead: 60, weekly: true } },
      v: DB_VERSION
    };
  }
  function blocksFromRoutine(routine, ws) {
    const out = [];
    for (let k = 0; k < 7; k++) (routine[dow(addDays(ws, k))] || []).forEach((r) => out.push({ id: uid("b"), date: addDays(ws, k), start: toMin(r.s), end: toMin(r.e), focus: r.focus, target: r.target ? { ...r.target } : null, notes: "", links: [], done: false, src: "routine", edited: false }));
    return out;
  }
  var byId = (arr, id) => arr.find((x) => x.id === id);
  var stageOf = (db, a) => byId(db.stages, a.stageId) || db.stages[0];
  var orgName = (db, id) => (byId(db.orgs, id) || {}).name || "\u2014";
  var stamp = (i) => i.date + " " + (i.time || "00:00");
  function lastInter(db, pred) {
    let l = null;
    for (const i of db.inter) if (pred(i) && (!l || stamp(i) > stamp(l))) l = i;
    return l;
  }
  function currentOrg(db, c) {
    const h = c.hist.filter((x2) => !x2.to && byId(db.orgs, x2.org)?.kind === "Employer");
    const x = h[h.length - 1] || c.hist.filter((x2) => !x2.to).slice(-1)[0] || c.hist.slice(-1)[0];
    return x ? { ...x, name: orgName(db, x.org) } : null;
  }
  function waitFor(db, kind, rec, N = 7) {
    const last = lastInter(db, kind === "app" ? (i) => i.appId === rec.id : (i) => i.contactId === rec.id);
    const days = last ? between(last.date, TODAY) : null;
    if (kind === "app") {
      const cat = stageOf(db, rec).cat;
      if (cat === "won" || cat === "lost") return { state: "closed", label: "Closed", days, last };
    }
    if (rec.followUp) {
      const k = between(TODAY, rec.followUp);
      return k <= 0 ? { state: "due", label: k < 0 ? `Follow-up ${-k}d overdue` : "Follow-up today", days, last, k } : { state: "scheduled", label: "Follow up " + rel(rec.followUp), days, last, k };
    }
    if (!last) return { state: "none", label: "Not started", days: null, last: null };
    if (last.who === "them") return { state: "me", label: "Waiting on me", days, last };
    if (days > N) return { state: "quiet", label: `Quiet ${days}d`, days, last };
    return { state: "them", label: "Waiting on them", days, last };
  }
  var WAIT_LABEL = { me: "Waiting on me", due: "Follow-up due", them: "Waiting on them", quiet: "Quiet", scheduled: "Follow-up set", none: "Not started", closed: "Closed" };
  function metricCount(db, metric, date) {
    if (metric === "applications") return db.inter.filter((i) => i.date === date && i.sys === "applied").length;
    if (metric === "followups") return db.inter.filter((i) => i.date === date && i.who === "me" && i.fu).length;
    return db.inter.filter((i) => i.date === date && i.who === "me" && (i.type === "message" || i.type === "reply") && !i.sys && !i.fu).length;
  }
  function weekCount(db, metric, ws) {
    let n = 0;
    for (let k = 0; k < 7; k++) n += metricCount(db, metric, addDays(ws, k));
    return n;
  }
  function responded(db, a) {
    return db.inter.some((i) => i.appId === a.id && i.who === "them");
  }
  function computeStats(db) {
    const applied = db.apps.filter((a) => a.appliedOn);
    const rate = (list) => {
      const r = list.filter((a) => responded(db, a)).length;
      return { n: list.length, r, pct: list.length ? Math.round(100 * r / list.length) : 0 };
    };
    const bySource = ["Referral", "Meetup", "Agency", "Direct", "LinkedIn"].map((ch) => ({ label: ch, ...rate(applied.filter((a) => a.channel === ch)) }));
    const cvKeys = [];
    applied.forEach((a) => {
      if (a.cv) {
        const k = a.cv.doc + "@" + a.cv.v;
        if (!cvKeys.includes(k)) cvKeys.push(k);
      }
    });
    cvKeys.sort();
    const byCv = cvKeys.map((k) => {
      const [doc, v] = k.split("@");
      const d = byId(db.docs, doc);
      return { label: `${d.name.replace("CV \u2014 ", "")} v${v}`, doc, v: +v, ...rate(applied.filter((a) => a.cv && a.cv.doc === doc && a.cv.v === +v)) };
    });
    const reached = (a, cats) => cats.includes(stageOf(db, a).cat);
    const hadStep = (a) => a.steps.some((s) => s.status === "done");
    const funnel = [
      { label: "Applied", n: applied.length },
      { label: "Responded", n: applied.filter((a) => responded(db, a)).length },
      { label: "Interviewed", n: applied.filter(hadStep).length },
      { label: "Final round", n: applied.filter((a) => a.steps.some((s) => s.kind === "Final")).length },
      { label: "Offer", n: applied.filter((a) => stageOf(db, a).name === "Offer" || reached(a, ["won"])).length }
    ];
    funnel.forEach((f, i) => {
      f.pct = i === 0 ? 100 : Math.round(100 * f.n / Math.max(1, funnel[i - 1].n));
      f.of = Math.round(100 * f.n / Math.max(1, funnel[0].n));
    });
    const weeks = db.history.map((h) => h.wk).concat([WEEK0]);
    const weekly = weeks.map((wk, i) => {
      const end = addDays(wk, 7);
      const apps = applied.filter((a) => a.appliedOn >= wk && a.appliedOn < end).length;
      const interviews = db.apps.reduce((n, a) => n + a.steps.filter((s) => s.date >= wk && s.date < end && s.status !== "cancelled" && s.time).length, 0);
      const msgs = wk === WEEK0 ? weekCount(db, "messages", wk) + weekCount(db, "followups", wk) : db.history[i].msgs;
      return { wk, label: fmtD(wk), apps, msgs, interviews, current: wk === WEEK0 };
    });
    const responseDays = applied.map((a) => {
      const f = db.inter.filter((i) => i.appId === a.id && i.who === "them" && i.date >= a.appliedOn).sort((x, y) => stamp(x) < stamp(y) ? -1 : 1)[0];
      return f ? between(a.appliedOn, f.date) : null;
    }).filter((x) => x !== null).sort((a, b) => a - b);
    const median = responseDays.length ? responseDays[Math.floor(responseDays.length / 2)] : 0;
    const total = rate(applied);
    return {
      applied: applied.length,
      responseRate: total.pct,
      responded: total.r,
      bySource,
      byCv,
      funnel,
      weekly,
      median,
      interviewRate: Math.round(100 * funnel[2].n / Math.max(1, applied.length)),
      offers: funnel[4].n,
      active: db.apps.filter((a) => stageOf(db, a).cat === "active").length
    };
  }

  // ../export/source/src/jt-app.js
  var jt_app_exports = {};
  __export(jt_app_exports, {
    H0: () => H0,
    H1: () => H1,
    HH: () => HH,
    ST: () => ST,
    TYPE_ICON: () => TYPE_ICON,
    first: () => first,
    initials: () => initials,
    install: () => install,
    setHours: () => setHours
  });
  var H0 = 8;
  var H1 = 22;
  var HH = 44;
  var setHours = (a, b) => {
    H0 = a;
    H1 = b;
  };
  var ST = (fn) => (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    fn(e);
  };
  var WV = { me: ["var(--accent)", "var(--accent)", "var(--text)"], due: ["var(--accent)", "var(--accent)", "var(--accent-ink)"], quiet: ["transparent", "var(--accent)", "var(--accent-ink)"], them: ["transparent", "var(--muted)", "var(--muted)"], scheduled: ["transparent", "var(--faint)", "var(--muted)"], none: ["transparent", "var(--faint)", "var(--faint)"], closed: ["var(--faint)", "var(--faint)", "var(--faint)"] };
  var CATV = { open: ["transparent", "var(--text)"], active: ["var(--accent)", "var(--accent)"], won: ["var(--text)", "var(--text)"], lost: ["transparent", "var(--faint)"] };
  var TYPE_ICON = { message: "mail", reply: "reply", call: "phone", meeting: "users" };
  var initials = (n) => (n || "?").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();
  var first = (n) => (n || "").split(" ")[0];
  var cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  var cell = (t, o = {}) => ({ t: t == null ? "" : String(t), fw: o.b ? 600 : 400, color: o.c || "var(--text)", dot: !!o.dot, dotBg: o.dot ? o.dot[0] : "", dotBd: o.dot ? o.dot[1] : "", tags: o.tags || [] });
  var methods = {
    N() {
      const n = +((this.state.db.settings || {}).quietDays || this.props.quietDays);
      return n > 0 ? n : 7;
    },
    wA(a) {
      const k = "a" + a.id;
      if (!this._w.has(k)) this._w.set(k, this.M.waitFor(this.state.db, "app", a, this.N()));
      return this._w.get(k);
    },
    wC(c) {
      const k = "c" + c.id;
      if (!this._w.has(k)) this._w.set(k, this.M.waitFor(this.state.db, "contact", c, this.N()));
      return this._w.get(k);
    },
    wv(w) {
      const [bg, bd, c] = WV[w.state] || WV.none;
      return { dotBg: bg, dotBd: bd, wColor: c, wLabel: w.label };
    },
    catv(cat) {
      return CATV[cat] || CATV.open;
    },
    org(id) {
      return this.M.byId(this.state.db.orgs, id);
    },
    con(id) {
      return this.M.byId(this.state.db.contacts, id);
    },
    app(id) {
      return this.M.byId(this.state.db.apps, id);
    },
    blk(id) {
      return this.M.byId(this.state.db.blocks, id);
    },
    rec(t, id) {
      const db = this.state.db;
      return this.M.byId({ app: db.apps, contact: db.contacts, org: db.orgs, doc: db.docs, project: db.projects }[t] || [], id);
    },
    appTitle(a) {
      return this.M.orgName(this.state.db, a.orgId);
    },
    src(a) {
      const r = a.refContact ? this.con(a.refContact)?.name : a.refOrg ? this.org(a.refOrg)?.name : "";
      return a.channel + (r ? " \xB7 " + r : "");
    },
    mut(fn, toast) {
      fn(this.state.db);
      this.setState((s) => ({ tick: s.tick + 1 }));
      if (toast) this.toast(toast);
    },
    toast(t) {
      clearTimeout(this._tt);
      this.setState({ toast: t });
      this._tt = setTimeout(() => this.setState({ toast: null }), 2800);
    },
    go(screen, extra = {}) {
      this.setState((s) => ({ hist: [...s.hist.slice(-30), { screen: s.screen, entity: s.entity, recId: s.recId }], screen, pop: null, sel: null, palette: false, comp: { ...s.comp, text: "", contactId: null }, ...extra }));
      if (this.mainRef.current) this.mainRef.current.scrollTop = 0;
    },
    open(type, id) {
      this.go(type, { recId: id });
    },
    back() {
      this.setState((s) => {
        const h = [...s.hist];
        const p = h.pop();
        return p ? { ...p, hist: h, pop: null, sel: null } : {};
      });
    },
    scale() {
      const r = this.rootRef.current;
      if (!r) return 1;
      return r.getBoundingClientRect().width / r.offsetWidth || 1;
    },
    newContact(name) {
      const M = this.M, c = { id: M.uid("c"), name, role: this.state.db.lists.roles[0] || "", email: "", phone: "", hist: [], tags: [], followUp: null, cf: {}, created: M.TODAY };
      this.state.db.contacts.push(c);
      return c;
    },
    newOrg(name) {
      const M = this.M, o = { id: M.uid("o"), name, kind: this.state.db.lists.orgKinds[0] || "Employer", site: "", loc: "", tags: [], note: "", cf: {}, created: M.TODAY };
      this.state.db.orgs.push(o);
      return o;
    },
    newApp(orgName2, stageId) {
      const db = this.state.db, M = this.M;
      let o = orgName2 ? db.orgs.find((x) => x.name.toLowerCase() === orgName2.toLowerCase()) : null;
      if (!o) o = this.newOrg(orgName2 || "New organization");
      const a = { id: M.uid("a"), orgId: o.id, role: "Untitled role", stageId: stageId || db.stages[0].id, channel: db.lists.channels.includes("Direct") ? "Direct" : db.lists.channels[0], refContact: null, refOrg: null, cv: null, appliedOn: null, created: M.TODAY, cf: {}, followUp: null, contacts: [], tags: [], steps: [], docs: [], projects: [], link: "", notes: "" };
      db.apps.push(a);
      return a;
    },
    setStage(a, sid) {
      const s = this.M.byId(this.state.db.stages, sid);
      this.mut((db) => {
        a.stageId = sid;
        if (s.cat !== "open" && !a.appliedOn) a.appliedOn = this.M.TODAY;
      }, `${this.appTitle(a)} moved to ${s.name}`);
    },
    moveStage(s, d) {
      const st = this.state.db.stages, i = st.indexOf(s), j = i + d;
      if (j < 0 || j >= st.length) return;
      this.mut(() => {
        st.splice(i, 1);
        st.splice(j, 0, s);
      });
    },
    // ---- log interaction
    openLog(pre = {}) {
      const s = this.state;
      let contactId = pre.contactId || null, appId = pre.appId || null;
      if (!pre.appId && !pre.contactId) {
        if (s.screen === "app") appId = s.recId;
        if (s.screen === "contact") contactId = s.recId;
      }
      if (appId && !contactId) {
        const a = this.app(appId);
        const l = this.M.lastInter(s.db, (i) => i.appId === appId && i.contactId);
        contactId = l ? l.contactId : a.contacts[0] || null;
      }
      this.setState({ log: { contactId, appId, type: pre.type || "message", who: pre.who || "me", text: pre.text || "", fu: !!pre.fu, followIn: 0 }, palette: false, pop: null });
    },
    setLog(p) {
      this.setState((s) => ({ log: { ...s.log, ...p }, pop: null }));
    },
    addInter(o) {
      const M = this.M;
      this._bump = (this._bump || 0) + 1;
      const it = { id: M.uid("i"), date: M.TODAY, time: M.hm(M.NOW + this._bump), type: "message", who: "me", contactId: null, appId: null, summary: "", sys: null, fu: false, ...o };
      this.state.db.inter.push(it);
      const a = it.appId && this.app(it.appId);
      const c = it.contactId && this.con(it.contactId);
      [a, c].forEach((r) => {
        if (r && r.followUp && r.followUp <= M.TODAY) r.followUp = null;
      });
      return it;
    },
    saveLog() {
      const L = this.state.log, M = this.M;
      if (!L.contactId && !L.appId) {
        this.toast("Pick a Contact or an Application");
        return;
      }
      const c = L.contactId && this.con(L.contactId), a = L.appId && this.app(L.appId);
      const summary = L.text.trim() || (L.who === "me" ? `${L.fu ? "Followed up" : "Sent " + L.type} ${c ? "to " + first(c.name) : ""}` : `${c ? first(c.name) : "They"} sent a ${L.type}`).trim();
      this.mut(() => {
        this.addInter({ type: L.type, who: L.who, contactId: L.contactId, appId: L.appId, summary, fu: L.fu && L.who === "me" });
        if (L.followIn) {
          const d = M.addDays(M.TODAY, L.followIn);
          if (a) a.followUp = d;
          else if (c) c.followUp = d;
        }
      });
      this._w = /* @__PURE__ */ new Map();
      const w = a ? this.wA(a) : this.wC(c);
      this.setState({ log: null });
      this.toast(`Logged \xB7 ${a ? this.appTitle(a) : c.name} is now ${w.label.toLowerCase()}`);
    },
    quickLog(o, msg) {
      this.mut(() => this.addInter(o));
      this._w = /* @__PURE__ */ new Map();
      this.toast(msg || "Interaction logged");
    },
    followDone(rec, kind) {
      const M = this.M;
      this.mut(() => {
        this.addInter({ who: "me", type: "message", fu: true, contactId: kind === "contact" ? rec.id : (this.M.lastInter(this.state.db, (i) => i.appId === rec.id && i.contactId) || {}).contactId || null, appId: kind === "app" ? rec.id : null, summary: "Followed up" });
        rec.followUp = null;
      }, "Follow-up logged \u2014 counts toward today\u2019s target");
    },
    snooze(rec, days) {
      const M = this.M;
      this.mut(() => rec.followUp = M.addDays(M.TODAY, days), `Follow-up set for ${M.fmtDW(M.addDays(M.TODAY, days))}`);
    },
    // ---- popovers
    openPop(e, spec) {
      e.stopPropagation();
      e.preventDefault && e.preventDefault();
      const root = this.rootRef.current;
      const sc = this.scale();
      const r = e.currentTarget.getBoundingClientRect(), R = root.getBoundingClientRect();
      const w = spec.w || 248;
      const W = root.offsetWidth, Hh = root.offsetHeight;
      let x = (r.left - R.left) / sc, y = (r.bottom - R.top) / sc + 4;
      if (x + w > W - 8) x = Math.max(8, W - w - 8);
      const up = y > Hh - 320;
      this.setState({ pop: { ...spec, x, y: up ? null : y, bottom: up ? Hh - (r.top - R.top) / sc + 4 : null, w, q: "" } });
    },
    closePop() {
      this.setState({ pop: null });
    },
    popRun(it) {
      if (!it.act) return;
      it.act();
      if (!it.keep) this.setState({ pop: null });
      else this.setState((s) => ({ tick: s.tick + 1 }));
    },
    buildPop(p) {
      const db = this.state.db, M = this.M, q = (p.q || "").trim().toLowerCase(), raw = (p.q || "").trim(), it = [];
      const H = (label) => it.push({ header: true, label });
      const I = (label, act, o = {}) => it.push({ item: true, label, act, ...o });
      const match = (s) => !q || s.toLowerCase().includes(q);
      const createC = (then) => {
        if (q && !db.contacts.some((c) => c.name.toLowerCase() === q)) I(`Create contact \u201C${raw}\u201D`, () => {
          const c = this.newContact(raw);
          then(c);
          this.toast(`Contact \u201C${raw}\u201D created`);
        }, { create: true, icon: "plus" });
      };
      switch (p.kind) {
        case "stage": {
          const a = this.app(p.id);
          M.STAGE_CATS.forEach((c) => {
            const st = db.stages.filter((s) => s.cat === c);
            if (!st.length) return;
            H(c);
            st.forEach((s) => I(s.name, () => this.setStage(a, s.id), { on: a.stageId === s.id }));
          });
          break;
        }
        case "channel": {
          const a = this.app(p.id);
          db.lists.channels.forEach((c) => I(c, () => this.mut(() => a.channel = c), { on: a.channel === c }));
          break;
        }
        case "ref": {
          const a = this.app(p.id);
          if (!q) I("None", () => this.mut(() => {
            a.refContact = null;
            a.refOrg = null;
          }), { on: !a.refContact && !a.refOrg });
          H("Contacts");
          db.contacts.filter((c) => match(c.name)).slice(0, 6).forEach((c) => I(c.name, () => this.mut(() => {
            a.refContact = c.id;
            a.refOrg = null;
          }), { on: a.refContact === c.id, icon: "user", sub: c.role }));
          H("Organizations");
          db.orgs.filter((o) => match(o.name)).slice(0, 5).forEach((o) => I(o.name, () => this.mut(() => {
            a.refOrg = o.id;
            a.refContact = null;
          }), { on: a.refOrg === o.id, icon: "building-2", sub: o.kind }));
          createC((c) => this.mut(() => {
            a.refContact = c.id;
            a.refOrg = null;
          }));
          break;
        }
        case "org": {
          const a = this.app(p.id);
          db.orgs.filter((o) => match(o.name)).slice(0, 8).forEach((o) => I(o.name, () => this.mut(() => a.orgId = o.id), { on: a.orgId === o.id, icon: "building-2", sub: o.kind }));
          if (q && !db.orgs.some((o) => o.name.toLowerCase() === q)) I(`Create organization \u201C${raw}\u201D`, () => {
            const o = this.newOrg(raw);
            this.mut(() => a.orgId = o.id, `Organization \u201C${raw}\u201D created`);
          }, { create: true, icon: "plus" });
          break;
        }
        case "cv": {
          const a = this.app(p.id);
          db.docs.filter((d) => d.kind === "CV").forEach((d) => {
            H(d.name);
            d.versions.slice().reverse().forEach((v) => I(`v${v.v} \xB7 ${M.fmtD(v.date)}`, () => this.mut(() => a.cv = { doc: d.id, v: v.v }), { on: !!(a.cv && a.cv.doc === d.id && a.cv.v === v.v), sub: v.note }));
          });
          break;
        }
        case "contact-add": {
          const a = this.app(p.id);
          db.contacts.filter((c) => match(c.name)).slice(0, 8).forEach((c) => I(c.name, () => this.mut(() => {
            const i = a.contacts.indexOf(c.id);
            i < 0 ? a.contacts.push(c.id) : a.contacts.splice(i, 1);
          }), { on: a.contacts.includes(c.id), icon: "user", sub: c.role, keep: true }));
          createC((c) => this.mut(() => a.contacts.push(c.id)));
          break;
        }
        case "tag": {
          const r = this.rec(p.etype, p.id);
          r.tags = r.tags || [];
          db.tags.filter(match).forEach((tg) => I(tg, () => this.mut(() => {
            const i = r.tags.indexOf(tg);
            i < 0 ? r.tags.push(tg) : r.tags.splice(i, 1);
          }), { on: r.tags.includes(tg), icon: "tag", keep: true }));
          if (q && !db.tags.includes(q)) I(`Create tag \u201C${q}\u201D`, () => this.mut(() => {
            db.tags.push(q);
            r.tags.push(q);
          }, `Tag \u201C${q}\u201D created`), { create: true, icon: "plus" });
          break;
        }
        case "project-add": {
          const a = this.app(p.id);
          db.projects.filter((x) => match(x.name)).forEach((x) => I(x.name, () => this.mut(() => {
            const i = a.projects.indexOf(x.id);
            i < 0 ? a.projects.push(x.id) : a.projects.splice(i, 1);
          }), { on: a.projects.includes(x.id), icon: "folder-git-2", keep: true }));
          if (q) I(`Create project \u201C${raw}\u201D`, () => {
            const np = { id: M.uid("p"), name: raw, desc: "", stack: [], link: "", tags: [] };
            this.mut(() => {
              db.projects.push(np);
              a.projects.push(np.id);
            }, "Project created");
          }, { create: true, icon: "plus" });
          break;
        }
        case "doc-add": {
          const a = this.app(p.id);
          db.docs.filter((d) => d.kind !== "CV" && match(d.name)).forEach((d) => {
            const on = a.docs.some((x) => x.doc === d.id);
            I(d.name, () => this.mut(() => {
              const i = a.docs.findIndex((x) => x.doc === d.id);
              i < 0 ? a.docs.push({ doc: d.id, v: d.versions.length }) : a.docs.splice(i, 1);
            }), { on, icon: "file-text", sub: "v" + d.versions.length, keep: true });
          });
          if (q) I(`Create document \u201C${raw}\u201D`, () => {
            const nd = { id: M.uid("d"), name: raw, kind: "Job description", tags: [], versions: [{ v: 1, date: M.TODAY, note: "" }] };
            this.mut(() => {
              db.docs.push(nd);
              a.docs.push({ doc: nd.id, v: 1 });
            }, "Document created and pinned");
          }, { create: true, icon: "plus" });
          break;
        }
        case "step-add": {
          const a = this.app(p.id);
          db.lists.stepKinds.forEach((k) => I(k, () => this.mut(() => a.steps.push({ id: M.uid("st"), kind: k, date: null, time: null, dur: 60, status: "planned" }), `${k} step added`)));
          break;
        }
        case "step": {
          const a = this.app(p.id);
          const s = a.steps.find((x) => x.id === p.sid);
          if (!s) break;
          I(s.status === "done" ? "Mark as not done" : "Mark as done", () => this.mut(() => s.status = s.status === "done" ? s.date ? "scheduled" : "planned" : "done"), { icon: "check" });
          if (s.date) I("Show in Planner", () => this.go("planner", { plannerMode: "week", weekStart: this.ensureWeek(M.weekStart(s.date)), sel: s.time ? { kind: "step", id: s.id, appId: a.id } : null }), { icon: "calendar-range" });
          I("Remove step", () => this.mut(() => a.steps.splice(a.steps.indexOf(s), 1), "Step removed"), { icon: "trash-2" });
          break;
        }
        case "filter": {
          const E = this.ent(p.ent), t = this.tk(p.ctx);
          E.filterBy.forEach((k) => {
            const F = E.fields[k];
            H(F.label);
            F.opts.filter(([v, l]) => match(l)).forEach(([v, l]) => I(l, () => this.toggleF(p.ctx, k, v), { on: (t.f[k] || []).includes(v), keep: true }));
          });
          const tg = db.tags.filter(match);
          if (tg.length) {
            H("Tags");
            tg.forEach((x) => I(x, () => this.toggleTag(p.ctx, x), { on: t.tags.includes(x), keep: true, icon: "tag" }));
          }
          break;
        }
        case "sort": {
          const E = this.ent(p.ent), t = this.tk(p.ctx);
          H("Sort by");
          Object.entries(E.sorts).forEach(([k, s]) => I(s.label, () => this.setTk(p.ctx, { sort: k }), { on: t.sort === k, keep: true }));
          H("Direction");
          I("Ascending", () => this.setTk(p.ctx, { dir: 1 }), { on: t.dir === 1, icon: "arrow-up", keep: true });
          I("Descending", () => this.setTk(p.ctx, { dir: -1 }), { on: t.dir === -1, icon: "arrow-down", keep: true });
          break;
        }
        case "group": {
          const E = this.ent(p.ent), t = this.tk(p.ctx);
          if (t.view !== "kanban") I("No grouping", () => this.setTk(p.ctx, { group: "none" }), { on: t.group === "none" });
          E.groupBy.forEach((k) => I(E.fields[k].label, () => this.setTk(p.ctx, { group: k }), { on: t.group === k || t.view === "kanban" && t.group === "none" && k === E.kanbanBy }));
          break;
        }
        case "log-contact": {
          const L = this.state.log;
          db.contacts.filter((c) => match(c.name)).slice(0, 8).forEach((c) => I(c.name, () => this.setLog({ contactId: c.id }), { on: L.contactId === c.id, icon: "user", sub: M.currentOrg(db, c)?.name || c.role }));
          createC((c) => this.setLog({ contactId: c.id }));
          break;
        }
        case "log-app": {
          const L = this.state.log;
          if (!q) I("No application", () => this.setLog({ appId: null }), { on: !L.appId });
          db.apps.filter((a) => match(this.appTitle(a) + " " + a.role) && (q || M.stageOf(db, a).cat !== "lost")).slice(0, 8).forEach((a) => I(this.appTitle(a), () => this.setLog({ appId: a.id }), { on: L.appId === a.id, icon: "briefcase", sub: a.role }));
          if (q) I(`Create application at \u201C${raw}\u201D`, () => {
            const a = this.newApp(raw);
            this.setLog({ appId: a.id });
            this.toast("Application created in Wishlist");
          }, { create: true, icon: "plus" });
          break;
        }
        case "comp-contact": {
          const ids = p.ids || [];
          db.contacts.filter((c) => match(c.name)).sort((x, y) => (ids.includes(y.id) ? 1 : 0) - (ids.includes(x.id) ? 1 : 0)).slice(0, 8).forEach((c) => I(c.name, () => this.setState((s) => ({ comp: { ...s.comp, contactId: c.id } })), { on: this.compContact() === c.id, icon: "user", sub: c.role }));
          createC((c) => this.setState((s) => ({ comp: { ...s.comp, contactId: c.id } })));
          break;
        }
        case "metric": {
          const b = this.blk(p.id);
          I("No target", () => this.mut(() => b.target = null), { on: !b.target });
          Object.entries(M.METRICS).forEach(([k, l]) => I(l[0].toUpperCase() + l.slice(1), () => this.mut(() => b.target = { metric: k, n: b.target && b.target.n || 3 }), { on: !!(b.target && b.target.metric === k), sub: "auto-counted" }));
          break;
        }
        case "link-add": {
          const b = this.blk(p.id);
          const has = (t, id) => b.links.some((l) => l.type === t && l.id === id);
          const tog = (t, id) => this.mut(() => {
            const i = b.links.findIndex((l) => l.type === t && l.id === id);
            i < 0 ? b.links.push({ type: t, id }) : b.links.splice(i, 1);
          });
          H("Applications");
          db.apps.filter((a) => match(this.appTitle(a)) && M.stageOf(db, a).cat !== "lost").slice(0, 5).forEach((a) => I(this.appTitle(a), () => tog("app", a.id), { on: has("app", a.id), icon: "briefcase", keep: true, sub: a.role }));
          H("Contacts");
          db.contacts.filter((c) => match(c.name)).slice(0, 5).forEach((c) => I(c.name, () => tog("contact", c.id), { on: has("contact", c.id), icon: "user", keep: true }));
          createC((c) => tog("contact", c.id));
          break;
        }
        case "stage-menu": {
          const s = M.byId(db.stages, p.id);
          H("Category");
          M.STAGE_CATS.forEach((c) => I(c, () => this.mut(() => s.cat = c), { on: s.cat === c, keep: true }));
          H("Column");
          I("Move left", () => this.moveStage(s, -1), { icon: "arrow-left", keep: true });
          I("Move right", () => this.moveStage(s, 1), { icon: "arrow-right", keep: true });
          const n = db.apps.filter((a) => a.stageId === s.id).length;
          I(n ? `Delete \u2014 move ${n} out first` : "Delete stage", () => {
            if (!n) this.mut(() => db.stages.splice(db.stages.indexOf(s), 1), "Stage deleted");
          }, { icon: "trash-2" });
          break;
        }
        case "role": {
          const c = this.con(p.id);
          db.lists.roles.forEach((r) => I(r, () => this.mut(() => c.role = r), { on: c.role === r }));
          break;
        }
        case "kind": {
          const o = this.org(p.id);
          db.lists.orgKinds.forEach((k) => I(k, () => this.mut(() => o.kind = k), { on: o.kind === k }));
          break;
        }
        case "hist-add": {
          const c = this.con(p.id);
          db.orgs.filter((o) => match(o.name)).slice(0, 8).forEach((o) => I(o.name, () => this.mut(() => c.hist.push({ org: o.id, title: "", from: M.TODAY.slice(0, 7), to: null }), "Organization linked"), { icon: "building-2", sub: o.kind }));
          if (q) I(`Create organization \u201C${raw}\u201D`, () => {
            const o = this.newOrg(raw);
            this.mut(() => c.hist.push({ org: o.id, title: "", from: M.TODAY.slice(0, 7), to: null }), "Organization created");
          }, { create: true, icon: "plus" });
          break;
        }
      }
      return it;
    },
    // ---- keyboard
    onKey(e) {
      const t = e.target, typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        this.setState((s) => ({ palette: !s.palette, pq: "", pi: 0, pop: null }));
        return;
      }
      if (e.key === "Escape") {
        if (this.state.pop) this.setState({ pop: null });
        else if (this.state.confirm) this.setState({ confirm: null });
        else if (this.state.gallery) this.setState({ gallery: false });
        else if (this.state.palette) this.setState({ palette: false });
        else if (this.state.log) this.setState({ log: null });
        else if (this.state.sel) this.setState({ sel: null });
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && this.state.log) {
        e.preventDefault();
        this.saveLog();
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey || this.state.palette || this.state.log || this.state.confirm || this.state.gallery) return;
      const k = e.key.toLowerCase();
      const nav = { d: "dashboard", w: "planner", e: "plan", p: "pipeline", s: "stats" };
      const ents = { o: "orgs", c: "contacts", a: "apps", j: "projects", f: "docs" };
      if (nav[k]) {
        e.preventDefault();
        this.go(nav[k]);
      } else if (ents[k]) {
        e.preventDefault();
        this.go("list", { entity: ents[k] });
      } else if (k === "l") {
        e.preventDefault();
        this.openLog();
      } else if (k === ",") {
        e.preventDefault();
        this.go("settings", { setSec: "profile" });
      } else if (k === "?") {
        e.preventDefault();
        this.go("settings", { setSec: "keys" });
      } else if (k === "t") {
        this.setState((s) => ({ theme: s.theme === "dark" ? "light" : "dark" }));
      } else if (k === "/") {
        e.preventDefault();
        this.searchRef.current && this.searchRef.current.focus();
      } else if (k === "backspace" && this.state.hist.length) this.back();
    },
    // ---- toolkit state
    tkDefault(ctx) {
      const E = this.ent(ctx === "pipeline" ? "apps" : ctx);
      return { q: "", tags: [], f: {}, sort: E.defSort, dir: E.defDir || 1, group: ctx === "pipeline" ? "stage" : "none", view: ctx === "pipeline" ? "kanban" : "table", saved: "all", dirty: false };
    },
    tk(ctx) {
      return this.state.tk[ctx] || this.tkDefault(ctx);
    },
    setTk(ctx, patch, clean) {
      this.setState((s) => ({ tk: { ...s.tk, [ctx]: { ...s.tk[ctx] || this.tkDefault(ctx), ...patch, dirty: clean ? false : true } } }));
    },
    toggleF(ctx, k, v) {
      const t = this.tk(ctx);
      const cur = t.f[k] || [];
      this.setTk(ctx, { f: { ...t.f, [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] } });
    },
    toggleTag(ctx, tg) {
      const t = this.tk(ctx);
      this.setTk(ctx, { tags: t.tags.includes(tg) ? t.tags.filter((x) => x !== tg) : [...t.tags, tg] });
    },
    views(ctx) {
      const E = this.ent(ctx === "pipeline" ? "apps" : ctx);
      const db = this.state.db;
      db.views = db.views || {};
      return E.saved.concat(db.views[ctx] || []);
    },
    applyView(ctx, v) {
      const d = this.tkDefault(ctx);
      const t = this.tk(ctx);
      this.setTk(ctx, { ...d, view: v.view || t.view, group: v.group || (ctx === "pipeline" ? "stage" : d.group), sort: v.sort || d.sort, f: v.f || {}, tags: v.tags || [], saved: v.id }, true);
    },
    saveView(ctx) {
      const t = this.tk(ctx);
      const db = this.state.db;
      db.views = db.views || {};
      const list = db.views[ctx] = db.views[ctx] || [];
      const v = { id: "v" + Date.now(), label: "My view " + (list.length + 1), f: t.f, tags: t.tags, sort: t.sort, group: t.group, view: t.view, custom: true };
      this.mut(() => list.push(v));
      this.setTk(ctx, { saved: v.id }, true);
      this.toast(`Saved view \u201C${v.label}\u201D \u2014 use its menu to rename or delete`);
    },
    // ---- entity specs
    ent(name) {
      const db = this.state.db, M = this.M;
      const stageIdx = (id) => db.stages.findIndex((s) => s.id === id);
      const WAITS = [["me", "Waiting on me"], ["due", "Follow-up due"], ["them", "Waiting on them"], ["quiet", "Quiet"], ["scheduled", "Follow-up set"], ["none", "Not started"], ["closed", "Closed"]];
      const lastDays = (w) => w.days == null ? 9999 : w.days;
      const pinnedBy = (d) => db.apps.filter((a) => a.cv && a.cv.doc === d.id || a.docs.some((x) => x.doc === d.id));
      if (name === "apps") return {
        label: "Applications",
        one: "application",
        icon: "briefcase",
        items: db.apps,
        type: "app",
        cols: [["Organization", "minmax(150px,1.2fr)", "org"], ["Role", "minmax(200px,2fr)", null], ["Stage", "124px", "stage"], ["Source", "minmax(140px,1fr)", null], ["Waiting", "170px", "last"], ["Last", "64px", "last"], ["CV", "116px", null], ["Tags", "minmax(110px,1fr)", null]],
        cells: (a) => {
          const w = this.wA(a), st = M.stageOf(db, a), v = this.wv(w);
          return [cell(this.appTitle(a), { b: 1 }), cell(a.role), cell(st.name, { dot: this.catv(st.cat) }), cell(this.src(a), { c: "var(--muted)" }), cell(w.label, { dot: [v.dotBg, v.dotBd], c: v.wColor }), cell(w.days == null ? "\u2014" : w.days + "d", { c: w.state === "quiet" ? "var(--accent-ink)" : "var(--muted)" }), cell(a.cv ? `${M.byId(db.docs, a.cv.doc).name.replace("CV \u2014 ", "")} v${a.cv.v}` : "\u2014", { c: "var(--muted)" }), cell("", { tags: a.tags })];
        },
        search: (a) => this.appTitle(a) + " " + a.role + " " + a.channel + " " + a.tags.join(" "),
        fields: {
          stage: { label: "Stage", get: (a) => a.stageId, opts: db.stages.map((s) => [s.id, s.name]), set: (a, v) => this.setStage(a, v) },
          cat: { label: "Category", get: (a) => M.stageOf(db, a).cat, opts: M.STAGE_CATS.map((c) => [c, c[0].toUpperCase() + c.slice(1)]) },
          channel: { label: "Source", get: (a) => a.channel, opts: db.lists.channels.map((c) => [c, c]), set: (a, v) => this.mut(() => a.channel = v, `${this.appTitle(a)} source \u2192 ${v}`) },
          wait: { label: "Waiting", get: (a) => this.wA(a).state, opts: WAITS }
        },
        filterBy: ["wait", "cat", "channel"],
        groupBy: ["stage", "channel", "wait"],
        kanbanBy: "stage",
        defSort: "last",
        sorts: { last: { label: "Days since last Interaction", v: (a) => -lastDays(this.wA(a)) }, org: { label: "Organization", v: (a) => this.appTitle(a) }, stage: { label: "Stage", v: (a) => stageIdx(a.stageId) }, applied: { label: "Applied on", v: (a) => a.appliedOn || "9" } },
        saved: [{ id: "all", label: "All" }, { id: "active", label: "Active", f: { cat: ["active"] } }, { id: "me", label: "Waiting on me", f: { wait: ["me", "due"] } }, { id: "quiet", label: "Quiet", f: { wait: ["quiet"] } }],
        card: (a) => {
          const w = this.wA(a), v = this.wv(w);
          return { title: this.appTitle(a), sub: a.role, chips: [this.src(a)].concat(a.tags.slice(0, 2)), ...v, days: w.days == null ? "" : w.days + "d", daysColor: w.state === "quiet" ? "var(--accent-ink)" : "var(--muted)" };
        },
        cal: (a) => {
          const ev = [];
          a.steps.forEach((s) => {
            if (s.date) ev.push({ date: s.date, label: `${s.time || ""} ${s.kind} \xB7 ${this.appTitle(a)}`.trim(), strong: true });
          });
          if (a.followUp) ev.push({ date: a.followUp, label: `Follow up \xB7 ${this.appTitle(a)}`, accent: true });
          if (a.appliedOn) ev.push({ date: a.appliedOn, label: `Applied \xB7 ${this.appTitle(a)}` });
          return ev;
        }
      };
      if (name === "contacts") return {
        label: "Contacts",
        one: "contact",
        icon: "users",
        items: db.contacts,
        type: "contact",
        cols: [["Name", "minmax(160px,1.3fr)", "name"], ["Role", "124px", "role"], ["Organization", "minmax(160px,1.4fr)", "org"], ["Waiting", "170px", "last"], ["Last", "92px", "last"], ["Interactions", "96px", "n"], ["Tags", "minmax(110px,1fr)", null]],
        cells: (c) => {
          const w = this.wC(c), v = this.wv(w), o = M.currentOrg(db, c);
          return [cell(c.name, { b: 1 }), cell(c.role, { c: "var(--muted)" }), cell(o ? o.name : "\u2014"), cell(w.label, { dot: [v.dotBg, v.dotBd], c: v.wColor }), cell(w.last ? M.rel(w.last.date) : "\u2014", { c: "var(--muted)" }), cell(db.inter.filter((i) => i.contactId === c.id).length, { c: "var(--muted)" }), cell("", { tags: c.tags })];
        },
        search: (c) => c.name + " " + c.role + " " + (M.currentOrg(db, c) || {}).name + " " + c.tags.join(" "),
        fields: {
          role: { label: "Role", get: (c) => c.role, opts: db.lists.roles.map((r) => [r, r]), set: (c, v) => this.mut(() => c.role = v, `${c.name} \u2192 ${v}`) },
          wait: { label: "Waiting", get: (c) => this.wC(c).state, opts: WAITS.filter((x) => x[0] !== "closed") },
          org: { label: "Organization", get: (c) => (M.currentOrg(db, c) || {}).org || "", opts: db.orgs.filter((o) => db.contacts.some((c) => (M.currentOrg(db, c) || {}).org === o.id)).map((o) => [o.id, o.name]) }
        },
        filterBy: ["role", "wait"],
        groupBy: ["role", "wait", "org"],
        kanbanBy: "role",
        defSort: "last",
        sorts: { last: { label: "Last Interaction", v: (c) => lastDays(this.wC(c)) }, name: { label: "Name", v: (c) => c.name }, org: { label: "Organization", v: (c) => (M.currentOrg(db, c) || {}).name || "~" }, n: { label: "Interactions", v: (c) => -db.inter.filter((i) => i.contactId === c.id).length } },
        saved: [{ id: "all", label: "All" }, { id: "rec", label: "Recruiters", f: { role: ["Recruiter"] } }, { id: "ref", label: "Referrers & friends", f: { role: ["Referrer", "Friend"] } }, { id: "me", label: "Waiting on me", f: { wait: ["me", "due"] } }],
        card: (c) => {
          const w = this.wC(c), v = this.wv(w), o = M.currentOrg(db, c);
          return { title: c.name, sub: o ? o.name : "", chips: [db.inter.filter((i) => i.contactId === c.id).length + " interactions"].concat(c.tags.slice(0, 2)), ...v, days: w.days == null ? "" : w.days + "d", daysColor: w.state === "quiet" ? "var(--accent-ink)" : "var(--muted)" };
        },
        cal: (c) => {
          const ev = [];
          db.inter.filter((i) => i.contactId === c.id).forEach((i) => ev.push({ date: i.date, label: `${first(c.name)} \xB7 ${i.type}`, accent: i.who === "them" }));
          if (c.followUp) ev.push({ date: c.followUp, label: `Follow up \xB7 ${c.name}`, accent: true });
          return ev;
        }
      };
      if (name === "orgs") return {
        label: "Organizations",
        one: "organization",
        icon: "building-2",
        items: db.orgs,
        type: "org",
        cols: [["Name", "minmax(180px,1.4fr)", "name"], ["Kind", "120px", "kind"], ["Location", "minmax(130px,1fr)", null], ["Contacts", "90px", "contacts"], ["Applications", "104px", "apps"], ["Furthest stage", "140px", null], ["Tags", "minmax(110px,1fr)", null]],
        cells: (o) => {
          const ap = db.apps.filter((a) => a.orgId === o.id);
          const best = ap.map((a) => M.stageOf(db, a)).sort((x, y) => stageIdx(y.id) - stageIdx(x.id)).find((s) => s.cat !== "lost") || (ap.length ? M.stageOf(db, ap[0]) : null);
          return [cell(o.name, { b: 1 }), cell(o.kind, { c: "var(--muted)" }), cell(o.loc, { c: "var(--muted)" }), cell(db.contacts.filter((c) => c.hist.some((h) => h.org === o.id)).length || "\u2014", { c: "var(--muted)" }), cell(ap.length || "\u2014", { c: "var(--muted)" }), best ? cell(best.name, { dot: this.catv(best.cat) }) : cell("\u2014", { c: "var(--faint)" }), cell("", { tags: o.tags })];
        },
        search: (o) => o.name + " " + o.kind + " " + o.loc + " " + o.tags.join(" "),
        fields: { kind: { label: "Kind", get: (o) => o.kind, opts: db.lists.orgKinds.map((k) => [k, k]), set: (o, v) => this.mut(() => o.kind = v, `${o.name} \u2192 ${v}`) } },
        filterBy: ["kind"],
        groupBy: ["kind"],
        kanbanBy: "kind",
        defSort: "apps",
        sorts: { apps: { label: "Applications", v: (o) => -db.apps.filter((a) => a.orgId === o.id).length }, name: { label: "Name", v: (o) => o.name }, contacts: { label: "Contacts", v: (o) => -db.contacts.filter((c) => c.hist.some((h) => h.org === o.id)).length }, kind: { label: "Kind", v: (o) => o.kind } },
        saved: [{ id: "all", label: "All" }, { id: "emp", label: "Employers", f: { kind: ["Employer"] } }, { id: "ag", label: "Agencies", f: { kind: ["Agency"] } }, { id: "com", label: "Communities & learning", f: { kind: ["Association", "Academy", "Course"] } }],
        card: (o) => ({ title: o.name, sub: o.loc, chips: [db.apps.filter((a) => a.orgId === o.id).length + " apps", db.contacts.filter((c) => c.hist.some((h) => h.org === o.id)).length + " contacts"], wLabel: "", dotBg: "transparent", dotBd: "transparent", wColor: "", days: "", daysColor: "" }),
        cal: null
      };
      if (name === "docs") return {
        label: "Docs",
        one: "document",
        icon: "file-text",
        items: db.docs,
        type: "doc",
        cols: [["Name", "minmax(220px,2fr)", "name"], ["Kind", "130px", "kind"], ["Latest", "80px", null], ["Updated", "100px", "updated"], ["Pinned by", "100px", "pinned"], ["Response rate", "minmax(120px,1fr)", null]],
        cells: (d) => {
          const L = d.versions[d.versions.length - 1];
          const pb = pinnedBy(d);
          const r = d.kind === "CV" && pb.length ? Math.round(100 * pb.filter((a) => M.responded(db, a)).length / pb.length) : null;
          return [cell(d.name, { b: 1 }), cell(d.kind, { c: "var(--muted)" }), cell("v" + L.v), cell(M.fmtD(L.date), { c: "var(--muted)" }), cell(pb.length ? pb.length + " apps" : "\u2014", { c: "var(--muted)" }), cell(r == null ? "\u2014" : `${r}% (${pb.length})`, { c: r == null ? "var(--faint)" : "var(--text)" })];
        },
        search: (d) => d.name + " " + d.kind,
        fields: { kind: { label: "Kind", get: (d) => d.kind, opts: db.lists.docKinds.map((k) => [k, k]), set: (d, v) => this.mut(() => d.kind = v) } },
        filterBy: ["kind"],
        groupBy: ["kind"],
        kanbanBy: "kind",
        defSort: "updated",
        sorts: { updated: { label: "Updated", v: (d) => d.versions[d.versions.length - 1].date }, name: { label: "Name", v: (d) => d.name }, pinned: { label: "Pinned by", v: (d) => pinnedBy(d).length }, kind: { label: "Kind", v: (d) => d.kind } },
        defDir: -1,
        saved: [{ id: "all", label: "All" }, { id: "cv", label: "CVs", f: { kind: ["CV"] } }, { id: "cl", label: "Cover letters", f: { kind: ["Cover letter"] } }, { id: "jd", label: "Job descriptions", f: { kind: ["Job description"] } }],
        card: (d) => ({ title: d.name, sub: `v${d.versions.length} \xB7 ${M.fmtD(d.versions[d.versions.length - 1].date)}`, chips: [pinnedBy(d).length + " pinned"], wLabel: "", dotBg: "transparent", dotBd: "transparent", wColor: "", days: "", daysColor: "" }),
        cal: (d) => d.versions.map((v) => ({ date: v.date, label: `${d.name.replace(/^(CV|JD|Cover letter) — /, "")} v${v.v}` }))
      };
      return {
        label: "Projects",
        one: "project",
        icon: "folder-git-2",
        items: db.projects,
        type: "project",
        cols: [["Name", "minmax(150px,1fr)", "name"], ["Description", "minmax(260px,3fr)", null], ["Stack", "minmax(130px,1fr)", null], ["Pitched in", "100px", "pitched"], ["Link", "minmax(180px,1.2fr)", null]],
        cells: (p) => [cell(p.name, { b: 1 }), cell(p.desc, { c: "var(--muted)" }), cell("", { tags: p.stack }), cell((db.apps.filter((a) => a.projects.includes(p.id)).length || "\u2014") + "", { c: "var(--muted)" }), cell(p.link, { c: "var(--accent-ink)" })],
        search: (p) => p.name + " " + p.desc + " " + p.stack.join(" "),
        fields: {},
        filterBy: [],
        groupBy: [],
        kanbanBy: null,
        defSort: "name",
        sorts: { name: { label: "Name", v: (p) => p.name }, pitched: { label: "Pitched in", v: (p) => -db.apps.filter((a) => a.projects.includes(p.id)).length } },
        saved: [{ id: "all", label: "All" }],
        card: null,
        cal: null
      };
    },
    // ---- generic collection view-model
    collection(ctx) {
      const db = this.state.db, M = this.M, entName = ctx === "pipeline" ? "apps" : ctx, E = this.ent(entName), t = this.tk(ctx);
      const ql = t.q.trim().toLowerCase();
      let rs = E.items.filter((r) => (!ql || E.search(r).toLowerCase().includes(ql)) && (!t.tags.length || t.tags.some((tg) => (r.tags || []).includes(tg))) && Object.entries(t.f).every(([k, vs]) => !vs.length || vs.includes(E.fields[k].get(r))));
      const S = E.sorts[t.sort] || Object.values(E.sorts)[0];
      rs = rs.slice().sort((a, b) => cmp(S.v(a), S.v(b)) * t.dir);
      const view = t.view === "kanban" && !E.kanbanBy || t.view === "calendar" && !E.cal ? "table" : t.view;
      const open = (r) => () => this.open(E.type, r.id);
      const chips = [];
      Object.entries(t.f).forEach(([k, vs]) => vs.forEach((v) => {
        const F = E.fields[k];
        const l = (F.opts.find((o) => o[0] === v) || [v, v])[1];
        chips.push({ label: `${F.label}: ${l}`, remove: ST(() => this.toggleF(ctx, k, v)) });
      }));
      t.tags.forEach((tg) => chips.push({ label: `Tag: ${tg}`, remove: ST(() => this.toggleTag(ctx, tg)) }));
      const groupKey = view === "kanban" ? t.group !== "none" && E.fields[t.group] ? t.group : E.kanbanBy : t.group;
      const vm = {
        ctx,
        label: E.label,
        q: t.q,
        onQ: (e) => this.setTk(ctx, { q: e.target.value }),
        ph: `Search ${E.label.toLowerCase()}`,
        chips,
        hasChips: chips.length > 0,
        clearChips: () => this.setTk(ctx, { f: {}, tags: [] }),
        filterN: chips.length ? String(chips.length) : "",
        filterColor: chips.length ? "var(--accent-ink)" : "var(--muted)",
        canFilter: true,
        openFilter: (e) => this.openPop(e, { kind: "filter", ctx, ent: entName, search: true, ph: "Filter by\u2026", w: 240 }),
        sortLabel: S.label,
        dirIcon: t.dir === 1 ? "arrow-up" : "arrow-down",
        openSort: (e) => this.openPop(e, { kind: "sort", ctx, ent: entName, w: 240 }),
        canGroup: E.groupBy.length > 0,
        groupLabel: groupKey && groupKey !== "none" ? E.fields[groupKey].label : "",
        openGroup: (e) => this.openPop(e, { kind: "group", ctx, ent: entName, w: 200 }),
        count: `${rs.length} ${rs.length === 1 ? E.one : E.one + "s"}`,
        views: this.views(ctx).map((v) => {
          const on = t.saved === v.id;
          return { label: v.label, color: on ? "var(--text)" : "var(--muted)", bd: on ? "var(--accent)" : "transparent", fw: on ? 700 : 500, go: () => this.applyView(ctx, v) };
        }),
        dirty: t.dirty,
        saveView: () => this.saveView(ctx),
        viewOpts: [["table", "table-2", "Table"], ["kanban", "columns-3", "Kanban"], ["calendar", "calendar", "Calendar"]].filter(([k]) => k === "table" || k === "kanban" && E.kanbanBy || k === "calendar" && E.cal).map(([k, icon, tip]) => ({ icon, tip: tip + " view", bg: view === k ? "var(--seg)" : "transparent", color: view === k ? "var(--seg-fg)" : "var(--muted)", go: () => this.setTk(ctx, { view: k, group: k === "kanban" && (t.group === "none" || !E.fields[t.group]) ? E.kanbanBy : t.group }) })),
        isTable: view === "table",
        isKanban: view === "kanban",
        isCal: view === "calendar",
        empty: rs.length === 0,
        searchRef: this.searchRef,
        entIcon: E.icon,
        newLabel: "New " + E.one,
        create: () => this.createEntity(entName)
      };
      if (view === "table") {
        vm.gridCols = E.cols.map((c) => c[1]).join(" ");
        vm.cols = E.cols.map(([label, , sk]) => ({ label, sort: sk && E.sorts[sk] ? () => this.setTk(ctx, t.sort === sk ? { dir: -t.dir } : { sort: sk }) : null, cursor: sk && E.sorts[sk] ? "pointer" : "default", sorted: t.sort === sk, dirIcon: t.dir === 1 ? "arrow-up" : "arrow-down" }));
        const mk = (r) => ({ id: r.id, cells: E.cells(r), open: open(r) });
        if (t.group !== "none" && E.fields[t.group]) {
          const F = E.fields[t.group];
          vm.groups = F.opts.map(([v, l]) => {
            const rows = rs.filter((r) => F.get(r) === v);
            const st = t.group === "stage" ? M.byId(db.stages, v) : null;
            const cv = st ? this.catv(st.cat) : ["var(--chip)", "var(--muted)"];
            return { label: l, count: rows.length, showHead: true, dotBg: cv[0], dotBd: cv[1], rows: rows.map(mk) };
          }).filter((g) => g.count > 0);
        } else vm.groups = [{ label: "", count: rs.length, showHead: false, rows: rs.map(mk) }];
        vm.minW = entName === "projects" ? 900 : 1e3;
      }
      if (view === "kanban") {
        const F = E.fields[groupKey];
        const settable = !!F.set;
        const isPipe = ctx === "pipeline" || groupKey === "stage";
        vm.kcols = F.opts.map(([v, l]) => {
          const items = rs.filter((r) => F.get(r) === v);
          const st = groupKey === "stage" ? M.byId(db.stages, v) : null;
          const cv = st ? this.catv(st.cat) : ["var(--chip)", "var(--faint)"];
          const over = this.state.overCol === v && this.state.dragId;
          return {
            v,
            label: l,
            count: items.length,
            isStage: !!st,
            cat: st ? st.cat : "",
            dotBg: cv[0],
            dotBd: cv[1],
            bg: over ? "var(--accent-bg)" : "transparent",
            rename: st ? (e) => {
              const val = e.target.value;
              this.mut(() => st.name = val);
            } : null,
            menu: st ? (e) => this.openPop(e, { kind: "stage-menu", id: st.id, w: 220 }) : null,
            canAdd: entName === "apps" && !!st,
            add: ST(() => this.setState({ inlineAdd: v, addVal: "" })),
            adding: this.state.inlineAdd === v,
            addVal: this.state.addVal,
            onAddVal: (e) => this.setState({ addVal: e.target.value }),
            onAddKey: (e) => {
              if (e.key === "Enter" && this.state.addVal.trim()) {
                const a = this.newApp(this.state.addVal.trim(), v);
                this.mut(() => {
                }, `Added ${this.appTitle(a)} to ${l}`);
                this.setState({ inlineAdd: null, addVal: "" });
              }
              if (e.key === "Escape") this.setState({ inlineAdd: null });
            },
            dov: (e) => {
              if (!settable || !this.state.dragId) return;
              e.preventDefault();
              if (this.state.overCol !== v) this.setState({ overCol: v });
            },
            drop: (e) => {
              e.preventDefault();
              const r = E.items.find((x) => x.id === this.state.dragId);
              this.setState({ dragId: null, overCol: null });
              if (r && settable && F.get(r) !== v) F.set(r, v);
            },
            cards: items.map((r) => {
              const c = E.card(r);
              return {
                ...c,
                chips: c.chips.filter(Boolean).map((x) => ({ t: x })),
                hasWait: !!c.wLabel,
                open: open(r),
                op: this.state.dragId === r.id ? 0.4 : 1,
                draggable: settable ? "true" : "false",
                ds: (e) => {
                  e.dataTransfer.setData("text/plain", r.id);
                  e.dataTransfer.effectAllowed = "move";
                  this.setState({ dragId: r.id });
                }
              };
            })
          };
        });
        vm.dragEnd = () => this.setState({ dragId: null, overCol: null });
        vm.canAddStage = groupKey === "stage";
        vm.stageAdd = this.state.stageAdd;
        vm.stageText = this.state.stageText;
        vm.openStageAdd = () => this.setState({ stageAdd: true, stageText: "" });
        vm.onStageText = (e) => this.setState({ stageText: e.target.value });
        vm.onStageKey = (e) => {
          if (e.key === "Enter" && this.state.stageText.trim()) {
            const s = { id: M.uid("s"), name: this.state.stageText.trim(), cat: "active" };
            const st = db.stages;
            const lastActive = st.map((x) => x.cat).lastIndexOf("active");
            this.mut(() => st.splice(lastActive + 1, 0, s), `Stage \u201C${s.name}\u201D added \u2014 click its menu to set the category`);
            this.setState({ stageAdd: false });
          }
          if (e.key === "Escape") this.setState({ stageAdd: false });
        };
        vm.hint = settable ? `Drag cards between columns to change ${F.label.toLowerCase()}` : `Grouped by ${F.label.toLowerCase()} (read-only)`;
      }
      if (view === "calendar") {
        const ms = "2026-11-01", start = M.addDays(ms, -M.dow(ms));
        const evs = {};
        rs.forEach((r) => (E.cal(r) || []).forEach((ev) => {
          (evs[ev.date] = evs[ev.date] || []).push({ ...ev, open: open(r) });
        }));
        vm.calDays = Array.from({ length: 42 }, (_, i) => {
          const d = M.addDays(start, i);
          const list = evs[d] || [];
          const inM = d.slice(5, 7) === "11";
          const today = d === M.TODAY;
          return {
            num: +d.slice(8),
            color: today ? "var(--on-accent)" : inM ? "var(--text)" : "var(--faint)",
            numBg: today ? "var(--accent)" : "transparent",
            bg: inM ? "var(--bg)" : "var(--side)",
            items: list.slice(0, 4).map((ev) => ({ label: ev.label, open: ev.open, bg: ev.strong ? "var(--accent)" : ev.accent ? "var(--accent-bg)" : "var(--chip)", color: ev.strong ? "var(--on-accent)" : ev.accent ? "var(--accent-ink)" : "var(--text)" })),
            more: list.length > 4 ? `+${list.length - 4} more` : ""
          };
        });
        vm.monthLabel = "November 2026";
        vm.dows = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      }
      return vm;
    },
    createEntity(ent) {
      const M = this.M, db = this.state.db;
      if (ent === "apps") {
        const a = this.newApp("");
        this.mut(() => {
        });
        this.open("app", a.id);
        this.toast("New application in Wishlist \u2014 pick its Organization");
      } else if (ent === "contacts") {
        const c = this.newContact("New contact");
        this.mut(() => {
        });
        this.open("contact", c.id);
      } else if (ent === "orgs") {
        const o = this.newOrg("New organization");
        this.mut(() => {
        });
        this.open("org", o.id);
      } else if (ent === "docs") {
        const d = { id: M.uid("d"), name: "Untitled document", kind: "CV", tags: [], versions: [{ v: 1, date: M.TODAY, note: "" }] };
        this.mut(() => db.docs.push(d));
        this.open("doc", d.id);
      } else {
        const p = { id: M.uid("p"), name: "New project", desc: "", stack: [], link: "", tags: [] };
        this.mut(() => db.projects.push(p));
        this.open("project", p.id);
      }
    },
    ensureWeek(ws) {
      const db = this.state.db, M = this.M;
      if (!db.blocks.some((b) => b.date >= ws && b.date < M.addDays(ws, 7))) db.blocks.push(...M.blocksFromRoutine(db.routine, ws));
      return ws;
    }
  };
  function install(cmp2) {
    Object.keys(methods).forEach((k) => {
      cmp2[k] = methods[k].bind(cmp2);
    });
    cmp2._w = /* @__PURE__ */ new Map();
  }

  // ../export/source/src/jt-views.js
  var jt_views_exports = {};
  __export(jt_views_exports, {
    install: () => install2
  });
  var cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : "";
  var segs = (n, of) => Array.from({ length: Math.min(of, 12) }, (_, i) => ({ bg: i < n ? "var(--accent)" : "transparent", bd: i < n ? "var(--accent)" : "var(--rule-strong)" }));
  var cb = (done) => ({ cbBg: done ? "var(--accent)" : "transparent", cbBd: done ? "var(--accent)" : "var(--rule-strong)", tColor: done ? "var(--faint)" : "var(--text)", deco: done ? "line-through" : "none" });
  var SHORT = { messages: "msg", applications: "apps", followups: "f-up" };
  var recent = (x, y) => ((y.appliedOn || y.created || "") + "").localeCompare((x.appliedOn || x.created || "") + "");
  var methods2 = {
    // ---------- lifecycle ----------
    afterLoad() {
      const p = this.props, s = this.state, db = s.db;
      const defs = { app: "a1", contact: "c1", org: "o1", doc: "d1", project: "p1" };
      if (defs[s.screen] && !s.recId) this.setState({ recId: defs[s.screen] });
      if (p.openLog) this.openLog({ appId: "a1" });
      if (p.selectBlock) {
        const b = db.blocks.find((b2) => b2.date === "2026-11-11" && b2.focus === "Interview prep");
        if (b) this.setState({ sel: { kind: "block", id: b.id } });
      }
      this._key = (e) => this.onKey(e);
      this._mv = (e) => this.plMove(e);
      this._up = (e) => this.plUp(e);
      if (p.keys !== false) window.addEventListener("keydown", this._key);
      window.addEventListener("pointermove", this._mv);
      window.addEventListener("pointerup", this._up);
      if (this.rootRef.current && window.ResizeObserver) {
        this._ro = new ResizeObserver(([en]) => {
          const w = Math.round(en.contentRect.width);
          if (Math.abs(w - this.state.w) > 8) this.setState({ w });
        });
        this._ro.observe(this.rootRef.current);
      }
    },
    teardown() {
      window.removeEventListener("keydown", this._key);
      window.removeEventListener("pointermove", this._mv);
      window.removeEventListener("pointerup", this._up);
      this._ro && this._ro.disconnect();
    },
    onUpdate(pp, ps) {
      const s = this.state;
      if (pp.theme !== this.props.theme && this.props.theme) this.setState({ theme: this.props.theme });
      if (pp.screen !== this.props.screen && this.props.screen) this.go(this.props.screen, { recId: { app: "a1", contact: "c1", org: "o1", doc: "d1", project: "p1" }[this.props.screen] || null });
      if (s.palette && !ps.palette) setTimeout(() => this.palRef.current && this.palRef.current.focus(), 0);
      if (s.pop && s.pop !== ps.pop && s.pop.search && (!ps.pop || ps.pop.kind !== s.pop.kind || ps.pop.x !== s.pop.x)) setTimeout(() => this.popRef.current && this.popRef.current.focus(), 0);
    },
    // ---------- planner drag ----------
    itemRange(ref) {
      const M = this.M;
      if (ref.kind === "block") {
        const b = this.blk(ref.id);
        return { date: b.date, start: b.start, end: b.end };
      }
      const s = this.app(ref.appId).steps.find((x) => x.id === ref.id);
      const st = M.toMin(s.time);
      return { date: s.date, start: st, end: st + s.dur };
    },
    setRange(ref, r) {
      const M = this.M;
      if (ref.kind === "block") {
        const b = this.blk(ref.id);
        Object.assign(b, { date: r.date, start: r.start, end: r.end, edited: true });
      } else {
        const s = this.app(ref.appId).steps.find((x) => x.id === ref.id);
        s.date = r.date;
        s.time = M.hm(r.start);
        s.dur = r.end - r.start;
      }
    },
    plDown(e, ref) {
      if (e.button !== 0) return;
      e.stopPropagation();
      const mode = e.target.closest && e.target.closest("[data-resize]") ? "resize" : "move";
      this.drag = { ref, mode, x: e.clientX, y: e.clientY, orig: this.itemRange(ref), moved: false };
    },
    plMove(e) {
      const d = this.drag;
      if (!d) return;
      const sc = this.scale();
      const dx = (e.clientX - d.x) / sc, dy = (e.clientY - d.y) / sc;
      if (!d.moved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      d.moved = true;
      const dm = Math.round(dy / HH * 4) * 15;
      const days = this._days || [];
      const g = this.gridRef.current;
      const colW = g ? g.offsetWidth / Math.max(1, days.length) : 120;
      const o = d.orig;
      let r;
      if (d.mode === "resize") r = { date: o.date, start: o.start, end: Math.min(H1 * 60, Math.max(o.start + 15, o.end + dm)) };
      else {
        const dur = o.end - o.start;
        const st = Math.min(H1 * 60 - dur, Math.max(H0 * 60, o.start + dm));
        const i0 = days.indexOf(o.date);
        const i = Math.min(days.length - 1, Math.max(0, i0 + Math.round(dx / colW)));
        r = { date: i0 < 0 ? o.date : days[i], start: st, end: st + dur };
      }
      this.setRange(d.ref, r);
      this.setState((s) => ({ tick: s.tick + 1 }));
    },
    plUp() {
      const d = this.drag;
      if (!d) return;
      this.drag = null;
      const M = this.M;
      if (!d.moved) {
        this.setState({ sel: d.ref });
        return;
      }
      const r = this.itemRange(d.ref);
      this.toast(`${d.mode === "resize" ? "Resized" : "Moved"} \xB7 ${M.fmtDW(r.date)} ${M.hm(r.start)}\u2013${M.hm(r.end)}`);
    },
    plDbl(e, date) {
      if (e.target !== e.currentTarget) return;
      const M = this.M;
      const r = e.currentTarget.getBoundingClientRect();
      const y = (e.clientY - r.top) / this.scale();
      const start = Math.min(H1 * 60 - 60, H0 * 60 + Math.round(y / HH * 2) * 30);
      const b = { id: M.uid("b"), date, start, end: start + 60, focus: "New block", target: null, notes: "", links: [], done: false };
      this.mut((db) => db.blocks.push(b));
      this.setState({ sel: { kind: "block", id: b.id } });
    },
    compContact() {
      const s = this.state;
      if (s.comp.contactId) return s.comp.contactId;
      if (s.screen === "contact") return s.recId;
      if (s.screen === "app") {
        const a = this.app(s.recId);
        if (!a) return null;
        const l = this.M.lastInter(s.db, (i) => i.appId === a.id && i.contactId);
        return l ? l.contactId : a.contacts[0] || null;
      }
      return null;
    },
    // ---------- shared bits ----------
    taskVm(t) {
      const db = this.state.db;
      const a = t.appId && this.app(t.appId);
      const b = t.blockId && this.blk(t.blockId);
      return {
        title: t.title,
        done: t.done,
        ...cb(t.done),
        sub: a ? this.appTitle(a) : b ? b.focus : "",
        recur: t.recur || "",
        toggle: ST(() => this.mut(() => t.done = !t.done, t.done ? null : "Task done")),
        onTitle: (e) => {
          const v = e.target.value;
          this.mut(() => t.title = v);
        },
        remove: ST(() => this.mut(() => db.tasks.splice(db.tasks.indexOf(t), 1)))
      };
    },
    timeline(list, showCtx) {
      const M = this.M, db = this.state.db;
      return list.slice().sort((x, y) => y.date + y.time < x.date + x.time ? -1 : 1).map((i) => {
        const c = i.contactId && this.con(i.contactId);
        const a = i.appId && this.app(i.appId);
        const them = i.who === "them";
        return {
          date: M.fmtD(i.date),
          time: i.time,
          icon: TYPE_ICON[i.type],
          ibg: them ? "var(--accent-bg)" : "var(--chip)",
          ic: them ? "var(--accent-ink)" : "var(--muted)",
          whoLabel: them ? `${c ? c.name : a ? this.appTitle(a) : "They"} \u2192 You` : `You \u2192 ${c ? c.name : a ? this.appTitle(a) : "\u2014"}`,
          typeLabel: cap(i.type),
          summary: i.summary,
          flag: i.fu ? "Follow-up" : i.sys ? "Applied" : "",
          ctx: showCtx && a ? this.appTitle(a) : showCtx === "contact" && c ? c.name : "",
          go: a && showCtx ? () => this.open("app", a.id) : c ? () => this.open("contact", c.id) : null,
          del: ST(() => this.askDelete("inter", i.id))
        };
      });
    },
    compVm(appId, contactId) {
      const s = this.state, M = this.M;
      const c = s.comp;
      const cid = contactId || this.compContact();
      const con = cid && this.con(cid);
      const nm = con ? first(con.name) : "them";
      const save = () => {
        const text = c.text.trim();
        if (!text) return;
        this.quickLog({ type: c.type, who: c.who, contactId: cid, appId: appId || null, summary: text }, `Logged \xB7 now waiting on ${c.who === "me" ? nm : "you"}`);
        this.setState((st) => ({ comp: { ...st.comp, text: "" } }));
      };
      return {
        text: c.text,
        onText: (e) => {
          const v = e.target.value;
          this.setState((st) => ({ comp: { ...st.comp, text: v } }));
        },
        onKey: (e) => {
          if (e.key === "Enter") save();
        },
        save,
        ph: c.who === "me" ? `What did you send ${nm}?` : `What did ${nm} say?`,
        types: M.TYPES.map((t) => ({ icon: TYPE_ICON[t], tip: cap(t), bg: c.type === t ? "var(--seg)" : "transparent", color: c.type === t ? "var(--seg-fg)" : "var(--muted)", pick: () => this.setState((st) => ({ comp: { ...st.comp, type: t } })) })),
        dirLabel: c.who === "me" ? `You \u2192 ${con ? con.name : "pick contact"}` : `${con ? con.name : "Contact"} \u2192 You`,
        flip: () => this.setState((st) => ({ comp: { ...st.comp, who: st.comp.who === "me" ? "them" : "me" } })),
        pickContact: (e) => this.openPop(e, { kind: "comp-contact", ids: appId ? this.app(appId).contacts : [], search: true, ph: "Search or create contact", w: 280 }),
        canPick: !contactId,
        result: c.who === "me" ? "then waiting on them" : "then waiting on you"
      };
    },
    // ---------- main ----------
    buildVals() {
      this._w = /* @__PURE__ */ new Map();
      const s = this.state, db = s.db, M = this.M, scr = s.screen, wide = s.w >= 1e3;
      const waitingN = db.apps.filter((a) => ["me", "due"].includes(this.wA(a).state)).length + db.contacts.filter((c) => {
        const w = this.wC(c);
        return w.state === "me" && w.last && !w.last.appId;
      }).length;
      const navAct = { dashboard: "dashboard", planner: "planner", pipeline: "pipeline", stats: "stats", app: "apps", contact: "contacts", org: "orgs", doc: "docs", project: "projects" };
      const cur = scr === "list" ? s.entity : navAct[scr];
      const NI = (key, label, icon, kbd, go, count) => {
        const on = cur === key;
        return { label, icon, tip: `${label}  (${kbd})`, go, count: count ? String(count) : "", countColor: "var(--accent-ink)", bg: on ? "var(--hover2)" : "transparent", color: on ? "var(--text)" : "var(--muted)", fw: on ? 700 : 500, ic: on ? "var(--accent)" : "currentColor" };
      };
      const navGroups = [
        { label: "Workspace", items: [NI("dashboard", "Dashboard", "layout-dashboard", "D", () => this.go("dashboard"), waitingN), NI("planner", "Planner", "calendar-range", "W", () => this.go("planner")), NI("pipeline", "Pipeline", "kanban", "P", () => this.go("pipeline")), NI("docs", "Docs", "file-text", "F", () => this.go("list", { entity: "docs" })), NI("stats", "Stats", "trending-up", "S", () => this.go("stats"))] },
        { label: "Entities", items: [NI("orgs", "Organizations", "building-2", "O", () => this.go("list", { entity: "orgs" })), NI("contacts", "Contacts", "users", "C", () => this.go("list", { entity: "contacts" })), NI("apps", "Applications", "briefcase", "A", () => this.go("list", { entity: "apps" })), NI("projects", "Projects", "folder-git-2", "J", () => this.go("list", { entity: "projects" }))] }
      ];
      const LBL = { orgs: "Organizations", contacts: "Contacts", apps: "Applications", projects: "Projects", docs: "Docs" };
      const crumb = (label, ent) => ({ label, go: () => this.go("list", { entity: ent }) });
      let crumbs = [], title = "";
      const r = s.recId;
      if (scr === "dashboard") title = "Dashboard";
      else if (scr === "planner") title = "Planner";
      else if (scr === "pipeline") title = "Pipeline";
      else if (scr === "stats") title = "Stats";
      else if (scr === "list") title = LBL[s.entity];
      else if (scr === "app" && this.app(r)) {
        crumbs = [crumb("Applications", "apps")];
        title = this.appTitle(this.app(r));
      } else if (scr === "contact" && this.con(r)) {
        crumbs = [crumb("Contacts", "contacts")];
        title = this.con(r).name;
      } else if (scr === "org" && this.org(r)) {
        crumbs = [crumb("Organizations", "orgs")];
        title = this.org(r).name;
      } else if (scr === "doc") {
        crumbs = [crumb("Docs", "docs")];
        title = (M.byId(db.docs, r) || {}).name || "";
      } else if (scr === "project") {
        crumbs = [crumb("Projects", "projects")];
        title = (M.byId(db.projects, r) || {}).name || "";
      }
      const layout = s.layout || this.props.dashLayout || "grid";
      const v = {
        ready: true,
        rootRef: this.rootRef,
        mainRef: this.mainRef,
        gridRef: this.gridRef,
        palRef: this.palRef,
        popRef: this.popRef,
        theme: s.theme,
        rootH: this.props.embedded ? "100%" : "100vh",
        sideW: wide ? 224 : 56,
        wide,
        navGroups,
        crumbs,
        title,
        canBack: s.hist.length > 0,
        back: () => this.back(),
        stop: (e) => e.stopPropagation(),
        openPalette: () => this.setState({ palette: true, pq: "", pi: 0 }),
        openLogBtn: () => this.openLog(),
        newThing: () => this.setState({ palette: true, pq: "", pi: 0 }),
        toggleTheme: () => this.setState((st) => ({ theme: st.theme === "dark" ? "light" : "dark" })),
        themeIcon: s.theme === "dark" ? "sun" : "moon",
        themeTip: s.theme === "dark" ? "Light mode (T)" : "Dark mode (T)",
        user: { name: db.user.name, title: db.user.title, initials: initials(db.user.name) },
        isDash: scr === "dashboard",
        isPlanner: scr === "planner",
        isColl: scr === "pipeline" || scr === "list",
        isApp: scr === "app" && !!this.app(r),
        isContact: scr === "contact" && !!this.con(r),
        isOrg: scr === "org" && !!this.org(r),
        isDoc: scr === "doc",
        isProject: scr === "project",
        isStats: scr === "stats",
        toast: s.toast,
        hasToast: !!s.toast,
        palette: s.palette,
        log: null,
        pop: null,
        popItems: [],
        closePop: () => this.closePop(),
        detailCols: s.w >= 1100 ? "minmax(0,1fr) 320px" : "minmax(0,1fr)",
        railBd: s.w >= 1100 ? "2px solid var(--rule-strong)" : "0",
        railBt: s.w >= 1100 ? "0" : "2px solid var(--rule-strong)"
      };
      v.dashCtl = { show: scr === "dashboard", date: `${M.DAYS_L[M.dow(M.TODAY)]}, ${M.fmtD(M.TODAY)}`, opts: [["grid", "layout-grid", "Grid layout"], ["queue", "list-todo", "Queue layout"]].map(([k, icon, tip]) => ({ icon, tip, bg: layout === k ? "var(--seg)" : "transparent", color: layout === k ? "var(--seg-fg)" : "var(--muted)", go: () => this.setState({ layout: k }) })) };
      if (scr === "dashboard") {
        v.D = this.dashVm();
        v.dashGrid = layout === "grid";
        v.dashQueue = layout === "queue";
      }
      if (scr === "planner") v.P = this.planVm();
      v.planCtl = scr === "planner" ? v.P.ctl : { show: false };
      if (v.isColl) v.coll = this.collection(scr === "pipeline" ? "pipeline" : s.entity);
      if (v.isApp) v.A = this.appVm(this.app(r));
      if (v.isContact) v.C = this.conVm(this.con(r));
      if (v.isOrg) v.O = this.orgVm(this.org(r));
      if (v.isDoc) {
        const d = M.byId(db.docs, r);
        v.isDoc = !!d;
        if (d) v.Dd = this.docVm(d);
      }
      if (v.isProject) {
        const p = M.byId(db.projects, r);
        v.isProject = !!p;
        if (p) v.Pj = this.projVm(p);
      }
      if (scr === "stats") v.S = this.statsVm();
      if (s.palette) v.pal = this.palVm();
      if (s.log) v.log = this.logVm();
      if (s.pop) {
        const p = s.pop;
        let idx = 0;
        v.pop = {
          top: p.y != null ? p.y + "px" : "auto",
          bot: p.bottom != null ? p.bottom + "px" : "auto",
          x: p.x,
          w: p.w,
          search: !!p.search,
          q: p.q,
          ph: p.ph || "Search\u2026",
          onQ: (e) => {
            const q = e.target.value;
            this.setState((st) => ({ pop: { ...st.pop, q } }));
          },
          onKey: (e) => {
            if (e.key === "Enter") {
              const f = this.buildPop(this.state.pop).find((x) => x.item);
              if (f) this.popRun(f);
            }
            if (e.key === "Escape") this.closePop();
          }
        };
        v.popItems = this.buildPop(p).map((it) => ({ ...it, run: ST(() => this.popRun(it)), bg: "transparent", color: it.create ? "var(--accent-ink)" : "var(--text)", hasIcon: !!it.icon, sub: it.sub || "" }));
        v.popEmpty = v.popItems.filter((x) => x.item).length === 0;
      }
      return v;
    },
    dashVm() {
      const s = this.state, db = s.db, M = this.M, T = M.TODAY, N = this.N();
      const live = db.apps.filter((a) => !["won", "lost"].includes(M.stageOf(db, a).cat));
      const W = live.map((a) => ({ a, w: this.wA(a) }));
      const who = (l) => l.who === "them" ? l.contactId ? first(this.con(l.contactId).name) : "They" : "You";
      const note = (w) => w.last ? `${who(w.last)}: ${w.last.summary}` : "";
      const meA = W.filter((x) => x.w.state === "me").map(({ a, w }) => ({
        title: this.appTitle(a),
        sub: a.role,
        note: note(w),
        age: w.days + "d",
        days: w.days,
        open: () => this.open("app", a.id),
        act1: ST(() => this.openLog({ appId: a.id })),
        act1Icon: "message-square-plus",
        act1Tip: "Log a reply",
        act2: ST(() => this.snooze(a, 2)),
        act2Icon: "alarm-clock",
        act2Tip: "Remind me in 2 days",
        reason: "Waiting on me",
        rkey: "me"
      }));
      const meC = db.contacts.map((c) => ({ c, w: this.wC(c) })).filter((x) => x.w.state === "me" && x.w.last && !x.w.last.appId).map(({ c, w }) => ({
        title: c.name,
        sub: (M.currentOrg(db, c) || {}).name || c.role,
        note: note(w),
        age: w.days + "d",
        days: w.days,
        open: () => this.open("contact", c.id),
        act1: ST(() => this.openLog({ contactId: c.id })),
        act1Icon: "message-square-plus",
        act1Tip: "Log a reply",
        act2: ST(() => this.snooze(c, 2)),
        act2Icon: "alarm-clock",
        act2Tip: "Remind me in 2 days",
        reason: "Waiting on me",
        rkey: "me"
      }));
      const waitingMe = meA.concat(meC).sort((x, y) => y.days - x.days);
      const quiet = W.filter((x) => x.w.state === "quiet").sort((x, y) => y.w.days - x.w.days).map(({ a, w }) => ({
        title: this.appTitle(a),
        sub: a.role,
        note: note(w),
        age: w.days + "d",
        days: w.days,
        open: () => this.open("app", a.id),
        act1: ST(() => this.openLog({ appId: a.id, fu: true, text: "Checking in on my application" })),
        act1Icon: "send",
        act1Tip: "Log a nudge",
        act2: ST(() => this.snooze(a, 3)),
        act2Icon: "alarm-clock",
        act2Tip: "Follow up in 3 days",
        reason: `Quiet ${w.days}d`,
        rkey: "quiet"
      }));
      const fuRecs = live.filter((a) => a.followUp).map((a) => ({ r: a, kind: "app", title: this.appTitle(a), sub: a.role, open: () => this.open("app", a.id) })).concat(db.contacts.filter((c) => c.followUp).map((c) => ({ r: c, kind: "contact", title: c.name, sub: (M.currentOrg(db, c) || {}).name || "", open: () => this.open("contact", c.id) }))).sort((x, y) => x.r.followUp < y.r.followUp ? -1 : 1);
      const follow = fuRecs.map((f) => {
        const k = M.between(T, f.r.followUp);
        const w = f.kind === "app" ? this.wA(f.r) : this.wC(f.r);
        return {
          ...f,
          note: note(w),
          age: k < 0 ? `${-k}d overdue` : k === 0 ? "Today" : M.rel(f.r.followUp),
          ageColor: k <= 0 ? "var(--accent-ink)" : "var(--muted)",
          overdue: k <= 0,
          days: -k,
          act1: ST(() => this.followDone(f.r, f.kind)),
          act1Icon: "check",
          act1Tip: "Done \u2014 logs a follow-up",
          act2: ST(() => this.snooze(f.r, 2)),
          act2Icon: "alarm-clock",
          act2Tip: "Push 2 days",
          reason: k < 0 ? `Overdue ${-k}d` : k === 0 ? "Due today" : "Follow up " + M.rel(f.r.followUp),
          rkey: "due"
        };
      });
      const steps = [];
      db.apps.forEach((a) => a.steps.forEach((st) => {
        if (st.date && st.date >= T && st.status !== "done") steps.push({ a, st });
      }));
      steps.sort((x, y) => x.st.date + (x.st.time || "99") < y.st.date + (y.st.time || "99") ? -1 : 1);
      const upcoming = steps.slice(0, 6).map(({ a, st }) => ({
        dnum: +st.date.slice(8),
        dname: M.DAYS[M.dow(st.date)],
        kind: st.kind,
        title: this.appTitle(a),
        sub: a.role,
        time: st.time ? `${st.time} \xB7 ${st.dur} min` : "Due",
        rel: M.rel(st.date),
        hot: st.date === T,
        numBg: st.date === T ? "var(--accent)" : "transparent",
        numColor: st.date === T ? "var(--on-accent)" : "var(--text)",
        numBd: st.date === T ? "var(--accent)" : "var(--rule-strong)",
        open: () => this.open("app", a.id)
      }));
      const items = [];
      db.blocks.filter((b) => b.date === T).forEach((b) => items.push({ s: b.start, e: b.end, b }));
      db.apps.forEach((a) => a.steps.forEach((st) => {
        if (st.date === T && st.time) items.push({ s: M.toMin(st.time), e: M.toMin(st.time) + st.dur, a, st });
      }));
      items.sort((x, y) => x.s - y.s);
      const agenda = [];
      let nowPlaced = false;
      items.forEach((it) => {
        if (!nowPlaced && it.s > M.NOW) {
          agenda.push({ isNow: true, isItem: false, label: M.hm(M.NOW) });
          nowPlaced = true;
        }
        const cur = it.s <= M.NOW && M.NOW < it.e, past = it.e <= M.NOW;
        if (it.b) {
          const b = it.b, tg = b.target, n = tg ? M.metricCount(db, tg.metric, T) : 0;
          const tasks = db.tasks.filter((t) => t.blockId === b.id);
          agenda.push({
            isItem: true,
            time: M.hm(b.start),
            title: b.focus,
            sub: tasks.length ? `${tasks.filter((t) => t.done).length}/${tasks.length} tasks` + (b.notes ? " \xB7 " + b.notes : "") : b.notes,
            op: past && !cur ? 0.55 : 1,
            bg: cur ? "var(--hover)" : "transparent",
            dotBg: cur ? "var(--text)" : "transparent",
            dotBd: "var(--text)",
            tgt: !!tg,
            segs: segs(n, tg ? tg.n : 0),
            tgtLabel: tg ? `${n}/${tg.n}` : "",
            hasCheck: true,
            done: b.done,
            ...cb(b.done),
            toggle: ST(() => this.mut(() => b.done = !b.done, b.done ? null : `Block \u201C${b.focus}\u201D ticked`)),
            open: () => this.go("planner", { plannerMode: "day", plannerDay: T, sel: { kind: "block", id: b.id } })
          });
        } else agenda.push({ isItem: true, time: it.st.time, title: `${it.st.kind} \xB7 ${this.appTitle(it.a)}`, sub: `${it.a.role} \xB7 ${it.st.dur} min`, op: 1, bg: "var(--accent-bg)", dotBg: "var(--accent)", dotBd: "var(--accent)", tgt: false, segs: [], tgtLabel: "", hasCheck: false, done: false, open: () => this.open("app", it.a.id) });
      });
      if (!nowPlaced) agenda.push({ isNow: true, isItem: false, label: M.hm(M.NOW) });
      const todayTasks = db.tasks.filter((t) => t.date === T).map((t) => this.taskVm(t));
      const dayFrac = Math.min(1, Math.max(0, (M.NOW - 9 * 60) / (8 * 60)));
      const elapsed = Math.min(5, M.dow(T) + dayFrac) / 5;
      const WT = this.targetsFor ? this.targetsFor(M.WEEK0) : db.weekTargets;
      const targets = Object.keys(WT).map((k) => {
        const n = M.weekCount(db, k, M.WEEK0), of = WT[k] || 1;
        const pace = Math.round(of * elapsed);
        const diff = n - pace;
        const daily = [0, 1, 2, 3, 4].map((i) => {
          const d = M.addDays(M.WEEK0, i);
          const c = M.metricCount(db, k, d);
          const fut = d > T;
          return { d: M.DAYS[M.dow(d)][0], n: fut ? "\xB7" : String(c), bg: fut ? "transparent" : c > 0 ? "var(--chip)" : "transparent", color: d === T ? "var(--accent-ink)" : "var(--muted)" };
        });
        return { label: cap(M.METRICS[k]), n, of, pct: Math.min(100, Math.round(100 * n / of)) + "%", pace: Math.round(100 * elapsed) + "%", status: diff >= 0 ? "On pace" : `${-diff} behind pace`, statusColor: diff >= 0 ? "var(--muted)" : "var(--accent-ink)", daily };
      });
      const stages = db.stages.map((st) => {
        const ap = db.apps.filter((a) => a.stageId === st.id);
        const cv = this.catv(st.cat);
        return {
          name: st.name,
          cat: st.cat,
          count: ap.length,
          dotBg: cv[0],
          dotBd: cv[1],
          op: st.cat === "lost" ? 0.6 : 1,
          go: () => this.go("pipeline"),
          squares: ap.map((a) => {
            const w = this.wA(a);
            const me = w.state === "me" || w.state === "due";
            return { bg: me ? "var(--accent)" : w.state === "closed" ? "var(--chip)" : "transparent", bd: me ? "var(--accent)" : w.state === "quiet" ? "var(--accent)" : w.state === "closed" ? "transparent" : "var(--rule-strong)", tip: this.appTitle(a) };
          })
        };
      });
      const S = M.computeStats(db);
      const wkSteps = [];
      db.apps.forEach((a) => a.steps.forEach((st) => {
        if (st.time && st.date >= M.WEEK0 && st.date < M.addDays(M.WEEK0, 7)) wkSteps.push({ a, st });
      }));
      const nextStep = upcoming.find((u) => u.time !== "Due");
      const dueN = follow.filter((f) => f.overdue).length;
      const kpis = [
        { label: "Waiting on me", value: String(waitingMe.length + dueN), sub: `${waitingMe.length} replies \xB7 ${dueN} follow-ups due`, accent: true },
        { label: "Active applications", value: String(S.active), sub: `${live.length} not yet closed` },
        { label: "Interviews this week", value: String(wkSteps.length), sub: nextStep ? `Next: ${nextStep.rel} ${nextStep.time.slice(0, 5)}` : "\u2014" },
        { label: "Response rate", value: S.responseRate + "%", sub: `${S.responded} of ${S.applied} applications` },
        { label: "Median first reply", value: S.median + "d", sub: "from applying" }
      ].map((k) => ({ ...k, color: k.accent ? "var(--accent-ink)" : "var(--text)" }));
      const qf = s.qf;
      const all = follow.filter((f) => f.overdue).concat(waitingMe, quiet);
      const queue = all.filter((x) => qf === "all" || x.rkey === qf).map((x) => ({ ...x, badgeBg: x.rkey === "quiet" ? "transparent" : "var(--accent)", badgeColor: x.rkey === "quiet" ? "var(--accent-ink)" : "var(--on-accent)", badgeBd: "var(--accent)" }));
      const qfOpts = [["all", "All", all.length], ["due", "Follow-ups", follow.filter((f) => f.overdue).length], ["me", "Waiting on me", waitingMe.length], ["quiet", "Quiet", quiet.length]].map(([k, l, n]) => ({ label: `${l} ${n}`, bg: qf === k ? "var(--seg)" : "transparent", color: qf === k ? "var(--seg-fg)" : "var(--muted)", go: () => this.setState({ qf: k }) }));
      const totalApps = db.apps.length;
      const strip = db.stages.map((st) => {
        const n = db.apps.filter((a) => a.stageId === st.id).length;
        const cv = this.catv(st.cat);
        return { name: st.name, n: String(n), flex: Math.max(n, 0.6), bg: st.cat === "active" ? "var(--accent)" : st.cat === "won" ? "var(--text)" : st.cat === "open" ? "var(--rule-strong)" : "var(--chip)", go: () => this.go("pipeline") };
      });
      return {
        kpis,
        agenda,
        todayTasks,
        hasTasks: todayTasks.length > 0,
        waitingMe,
        waitingMeN: String(waitingMe.length),
        quiet,
        quietN: String(quiet.length),
        follow,
        followN: String(follow.length),
        upcoming,
        targets,
        stages,
        queue,
        queueN: String(queue.length),
        qfOpts,
        strip,
        N: String(N),
        noMe: waitingMe.length === 0,
        noQuiet: quiet.length === 0,
        openPlanner: () => this.go("planner", { plannerMode: "day", plannerDay: T }),
        openPlannerWeek: () => this.go("planner", { plannerMode: "week" }),
        openPipeline: () => this.go("pipeline"),
        openStats: () => this.go("stats"),
        todayLabel: `${M.DAYS_L[M.dow(T)]} ${M.fmtD(T)}`,
        totalApps: String(totalApps),
        headline: `${waitingMe.length + dueN} need you \xB7 ${wkSteps.filter((x) => x.st.date >= T).length} interviews ahead this week`
      };
    },
    planVm() {
      const s = this.state, db = s.db, M = this.M, T = M.TODAY;
      const mode = s.w < 760 ? "day" : s.plannerMode;
      const days = mode === "week" ? [0, 1, 2, 3, 4, 5, 6].map((k) => M.addDays(s.weekStart, k)) : [s.plannerDay];
      this._days = days;
      const hours = [];
      for (let h = H0; h < H1; h++) hours.push({ label: M.hm(h * 60), top: (h - H0) * HH });
      const sel = s.sel;
      const dayVms = days.map((date) => {
        const items = [];
        db.blocks.filter((b) => b.date === date).forEach((b) => items.push({ ref: { kind: "block", id: b.id }, s: b.start, e: b.end, b }));
        db.apps.forEach((a) => a.steps.forEach((st) => {
          if (st.date === date && st.time) items.push({ ref: { kind: "step", id: st.id, appId: a.id }, s: M.toMin(st.time), e: M.toMin(st.time) + st.dur, a, st });
        }));
        items.sort((x, y) => x.s - y.s || y.e - x.e);
        const ends = [];
        items.forEach((it) => {
          let l = ends.findIndex((e) => e <= it.s);
          if (l < 0) {
            l = ends.length;
            ends.push(it.e);
          } else ends[l] = it.e;
          it.lane = l;
        });
        items.forEach((it) => {
          it.lanes = Math.max(...items.filter((o) => o.s < it.e && o.e > it.s).map((o) => o.lane)) + 1;
        });
        const vms = items.map((it) => {
          const on = sel && sel.id === it.ref.id;
          const top = (it.s - H0 * 60) / 60 * HH, h = Math.max(18, (it.e - it.s) / 60 * HH - 2);
          const past = date < T || date === T && it.e <= M.NOW;
          const pos = { top, h, left: `calc(${it.lane / it.lanes * 100}% + 3px)`, width: `calc(${100 / it.lanes}% - 6px)`, z: on ? 6 : 2, down: (e) => this.plDown(e, it.ref), time: `${M.hm(it.s)}\u2013${M.hm(it.e)}`, sh: on ? "var(--shadow)" : "none" };
          if (it.b) {
            const b = it.b, tg2 = b.target, n = tg2 ? M.metricCount(db, tg2.metric, date) : 0;
            const tasks = db.tasks.filter((t) => t.blockId === b.id);
            return {
              ...pos,
              title: b.focus,
              bg: "var(--surface2)",
              color: "var(--text)",
              subColor: "var(--muted)",
              bd: on ? "var(--accent)" : "var(--rule-strong)",
              op: past && !on ? 0.62 : 1,
              tgt: !!tg2 && h >= 44,
              segs: segs(n, tg2 ? tg2.n : 0),
              tgtLabel: tg2 ? `${n}/${tg2.n}` : "",
              tgtColor: tg2 && n >= tg2.n ? "var(--text)" : "var(--muted)",
              showSub: h >= 70 && tasks.length > 0,
              sub2: `${tasks.filter((t) => t.done).length}/${tasks.length} tasks`,
              done: b.done,
              showTime: h >= 30
            };
          }
          return { ...pos, title: `${it.st.kind} \xB7 ${this.appTitle(it.a)}`, bg: "var(--accent)", color: "var(--on-accent)", subColor: "var(--on-accent)", bd: on ? "var(--text)" : "var(--accent)", op: 1, tgt: false, segs: [], tgtLabel: "", showSub: h >= 56, sub2: it.a.role, done: it.st.status === "done", showTime: h >= 30 };
        });
        const tg = {};
        db.blocks.filter((b) => b.date === date && b.target).forEach((b) => {
          tg[b.target.metric] = (tg[b.target.metric] || 0) + b.target.n;
        });
        const fut = date > T;
        const tgtText = Object.entries(tg).map(([k, of]) => `${SHORT[k]} ${fut ? "\u2013" : M.metricCount(db, k, date)}/${of}`).join("  ");
        const due = [];
        db.apps.forEach((a) => a.steps.forEach((st) => {
          if (st.date === date && !st.time) due.push({ label: `${st.kind} due \xB7 ${this.appTitle(a)}`, open: () => this.open("app", a.id) });
        }));
        const isT = date === T;
        return {
          date,
          dname: M.DAYS[M.dow(date)],
          dnum: +date.slice(8),
          isToday: isT,
          numBg: isT ? "var(--accent)" : "transparent",
          numColor: isT ? "var(--on-accent)" : "var(--text)",
          bg: isT ? "var(--hover)" : "transparent",
          items: vms,
          tasks: db.tasks.filter((t) => t.date === date && !t.blockId).map((t) => this.taskVm(t)),
          due,
          tgtText,
          dbl: (e) => this.plDbl(e, date),
          addTask: ST(() => this.setState({ dayTask: date, dayTaskText: "" })),
          adding: s.dayTask === date,
          addVal: s.dayTaskText,
          onAddVal: (e) => this.setState({ dayTaskText: e.target.value }),
          onAddKey: (e) => {
            if (e.key === "Enter" && this.state.dayTaskText.trim()) {
              const t = { id: M.uid("t"), date, title: this.state.dayTaskText.trim(), done: false, blockId: null, appId: null, recur: null };
              this.mut(() => db.tasks.push(t));
              this.setState({ dayTask: null });
            }
            if (e.key === "Escape") this.setState({ dayTask: null });
          },
          goDay: () => this.setState({ plannerMode: "day", plannerDay: date }),
          showNow: isT,
          nowTop: (M.NOW - H0 * 60) / 60 * HH
        };
      });
      const ws = s.weekStart;
      const shift = (k) => {
        if (mode === "week") {
          const w = this.ensureWeek(M.addDays(ws, 7 * k));
          this.setState({ weekStart: w, sel: null });
        } else {
          const d = M.addDays(s.plannerDay, k);
          this.ensureWeek(M.weekStart(d));
          this.setState({ plannerDay: d, weekStart: M.weekStart(d), sel: null });
        }
      };
      const ctl = {
        show: true,
        opts: [["day", "Day"], ["week", "Week"]].map(([k, l]) => ({ label: l, bg: mode === k ? "var(--seg)" : "transparent", color: mode === k ? "var(--seg-fg)" : "var(--muted)", go: () => this.setState({ plannerMode: k, plannerDay: k === "day" && s.plannerMode === "week" ? s.weekStart === M.WEEK0 ? T : s.weekStart : s.plannerDay }) })),
        prev: () => shift(-1),
        next: () => shift(1),
        today: () => this.setState({ weekStart: M.WEEK0, plannerDay: T, sel: null }),
        label: mode === "week" ? `${M.fmtD(ws)} \u2013 ${M.fmtD(M.addDays(ws, 6))}` : `${M.DAYS_L[M.dow(s.plannerDay)]}, ${M.fmtD(s.plannerDay)}`
      };
      let panel = null, SB = null, SS = null, SD = null;
      if (sel && sel.kind === "block" && this.blk(sel.id)) {
        panel = "block";
        SB = this.blockPanel(this.blk(sel.id));
      } else if (sel && sel.kind === "step" && this.app(sel.appId)) {
        const a = this.app(sel.appId);
        const st = a.steps.find((x) => x.id === sel.id);
        if (st) {
          panel = "step";
          SS = {
            kind: st.kind,
            org: this.appTitle(a),
            role: a.role,
            when: `${M.fmtDW(st.date)} \xB7 ${st.time}\u2013${M.hm(M.toMin(st.time) + st.dur)}`,
            dur: `${st.dur} min`,
            status: st.status === "done" ? "Done" : "Scheduled",
            open: () => this.open("app", a.id),
            toggle: () => this.mut(() => st.status = st.status === "done" ? "scheduled" : "done"),
            toggleLabel: st.status === "done" ? "Mark not done" : "Mark done",
            close: () => this.setState({ sel: null }),
            contacts: a.contacts.map((id) => this.con(id)).filter(Boolean).map((c) => ({ name: c.name, role: c.role, go: () => this.open("contact", c.id) })),
            prep: db.blocks.filter((b) => b.links.some((l) => l.type === "app" && l.id === a.id)).map((b) => ({ label: `${b.focus} \xB7 ${M.fmtDW(b.date)} ${M.hm(b.start)}`, go: () => this.setState({ sel: { kind: "block", id: b.id } }) }))
          };
        }
      } else if (mode === "day") {
        panel = "day";
        const d = s.plannerDay;
        const bl = db.blocks.filter((b) => b.date === d && b.target);
        SD = {
          label: `${M.DAYS_L[M.dow(d)]}, ${M.fmtD(d)}`,
          targets: bl.map((b) => {
            const n = M.metricCount(db, b.target.metric, d);
            return { label: `${b.focus}`, sub: cap(M.METRICS[b.target.metric]), segs: segs(n, b.target.n), n: `${n}/${b.target.n}` };
          }),
          tasks: db.tasks.filter((t) => t.date === d).map((t) => this.taskVm(t)),
          routine: `Routine \xB7 ${M.DAYS_L[M.dow(d)]}`,
          blocksN: String(db.blocks.filter((b) => b.date === d).length)
        };
      }
      return {
        n: days.length,
        days: dayVms,
        hours,
        totalH: (H1 - H0) * HH,
        cols: `52px repeat(${days.length}, minmax(0,1fr))`,
        gridCols: `repeat(${days.length}, minmax(0,1fr))`,
        ctl,
        isBlock: panel === "block",
        isStep: panel === "step",
        isDay: panel === "day",
        hasPanel: !!panel,
        SB,
        SS,
        SD,
        isWeek: mode === "week"
      };
    },
    blockPanel(b) {
      const s = this.state, db = s.db, M = this.M;
      const tg = b.target;
      const n = tg ? M.metricCount(db, tg.metric, b.date) : 0;
      const setT = (k, val) => {
        const m = M.toMin(val);
        if (isNaN(m)) return;
        this.mut(() => {
          b.edited = true;
          if (k === "s") {
            const d = b.end - b.start;
            b.start = m;
            b.end = Math.min(H1 * 60, m + d);
          } else b.end = Math.max(b.start + 15, m);
        });
      };
      const linkVm = (l) => {
        if (l.type === "app") {
          const a = this.app(l.id);
          return a && { label: this.appTitle(a), sub: a.role, icon: "briefcase", go: () => this.open("app", a.id) };
        }
        if (l.type === "contact") {
          const c = this.con(l.id);
          return c && { label: c.name, sub: c.role, icon: "user", go: () => this.open("contact", c.id) };
        }
        const o = this.org(l.id);
        return o && { label: o.name, sub: o.kind, icon: "building-2", go: () => this.open("org", o.id) };
      };
      const routineHit = (db.routine[M.dow(b.date)] || []).some((r) => r.focus === b.focus);
      return {
        focus: b.focus,
        onFocus: (e) => {
          const v = e.target.value;
          this.mut(() => {
            b.focus = v;
            b.edited = true;
          });
        },
        day: M.fmtDW(b.date),
        start: M.hm(b.start),
        end: M.hm(b.end),
        onStart: (e) => setT("s", e.target.value),
        onEnd: (e) => setT("e", e.target.value),
        hasTarget: !!tg,
        metric: tg ? cap(M.METRICS[tg.metric]) : "No target",
        openMetric: (e) => this.openPop(e, { kind: "metric", id: b.id, w: 220 }),
        tn: tg ? String(tg.n) : "",
        inc: () => this.mut(() => {
          tg.n = Math.min(12, tg.n + 1);
          b.edited = true;
        }),
        dec: () => this.mut(() => {
          tg.n = Math.max(1, tg.n - 1);
          b.edited = true;
        }),
        count: String(n),
        segs: segs(n, tg ? tg.n : 0),
        countLine: tg ? `${n} of ${tg.n} ${M.METRICS[tg.metric]} logged ${b.date === M.TODAY ? "today" : "on " + M.fmtDW(b.date)}` : "",
        notes: b.notes,
        onNotes: (e) => {
          const v = e.target.value;
          this.mut(() => b.notes = v);
        },
        links: b.links.map(linkVm).filter(Boolean),
        hasLinks: b.links.length > 0,
        addLink: (e) => this.openPop(e, { kind: "link-add", id: b.id, search: true, ph: "Link an Application or Contact", w: 280 }),
        tasks: db.tasks.filter((t) => t.blockId === b.id).map((t) => this.taskVm(t)),
        taskText: s.taskText,
        onTaskText: (e) => this.setState({ taskText: e.target.value }),
        onTaskKey: (e) => {
          if (e.key === "Enter" && this.state.taskText.trim()) {
            const t = { id: M.uid("t"), date: b.date, title: this.state.taskText.trim(), done: false, blockId: b.id, appId: null, recur: null };
            this.mut(() => db.tasks.push(t));
            this.setState({ taskText: "" });
          }
        },
        done: b.done,
        ...cb(b.done),
        toggle: () => this.mut(() => b.done = !b.done),
        doneLabel: b.done ? "Ticked" : "Tick block",
        del: () => {
          this.askDelete("block", b.id);
        },
        close: () => this.setState({ sel: null }),
        origin: b.src === "routine" ? b.edited ? "From routine \xB7 edited this week" : `From routine \xB7 ${M.DAYS_L[M.dow(b.date)]}` : "One-off block",
        openRoutine: () => this.go("plan", { planTab: "routine" })
      };
    },
    appVm(a) {
      const s = this.state, db = s.db, M = this.M;
      const st = M.stageOf(db, a), cv = this.catv(st.cat), w = this.wA(a), wv = this.wv(w), o = this.org(a.orgId);
      const steps = a.steps.slice().sort((x, y) => (x.date || "9") < (y.date || "9") ? -1 : 1).map((x) => {
        const done = x.status === "done";
        const past = x.date && x.date < M.TODAY;
        return {
          kind: x.kind,
          dateVal: x.date || "",
          timeVal: x.time || "",
          onDate: (e) => {
            const v = e.target.value || null;
            this.mut(() => {
              x.date = v;
              if (v && x.status === "planned") x.status = "scheduled";
            });
          },
          onTime: (e) => {
            const v = e.target.value || null;
            this.mut(() => x.time = v);
          },
          status: done ? "Done" : !x.date ? "Date TBD" : past ? "Awaiting result" : x.date === M.TODAY ? "Today" : "Scheduled",
          stColor: done ? "var(--muted)" : x.date === M.TODAY ? "var(--accent-ink)" : "var(--text)",
          bd: done ? "var(--rule-strong)" : x.date ? "var(--accent)" : "var(--rule-strong)",
          bs: x.date || done ? "solid" : "dashed",
          icon: done ? "circle-check" : x.date ? "circle-dot" : "circle-dashed",
          ic: done ? "var(--muted)" : x.date ? "var(--accent)" : "var(--faint)",
          menu: (e) => this.openPop(e, { kind: "step", id: a.id, sid: x.id, w: 210 })
        };
      });
      const lastLine = w.last ? `${w.last.who === "them" ? w.last.contactId ? this.con(w.last.contactId).name : this.appTitle(a) : "You"} \xB7 ${w.last.summary} \xB7 ${M.rel(w.last.date)}` : "No Interactions yet";
      return {
        org: o.name,
        orgGo: () => this.open("org", o.id),
        orgPop: (e) => this.openPop(e, { kind: "org", id: a.id, search: true, ph: "Search or create organization", w: 280 }),
        loc: o.loc,
        role: a.role,
        onRole: (e) => {
          const v = e.target.value;
          this.mut(() => a.role = v);
        },
        stage: st.name,
        stDotBg: cv[0],
        stDotBd: cv[1],
        cat: st.cat,
        stagePop: (e) => this.openPop(e, { kind: "stage", id: a.id, w: 220 }),
        channel: a.channel,
        channelPop: (e) => this.openPop(e, { kind: "channel", id: a.id, w: 180 }),
        ref: a.refContact ? this.con(a.refContact).name : a.refOrg ? this.org(a.refOrg).name : "None",
        refColor: a.refContact || a.refOrg ? "var(--text)" : "var(--faint)",
        refPop: (e) => this.openPop(e, { kind: "ref", id: a.id, search: true, ph: "Search or create contact", w: 280 }),
        cv: a.cv ? `${M.byId(db.docs, a.cv.doc).name} \xB7 v${a.cv.v}` : "Not linked",
        cvColor: a.cv ? "var(--text)" : "var(--faint)",
        cvPop: (e) => this.openPop(e, { kind: "cv", id: a.id, w: 300 }),
        cvGo: a.cv ? () => this.open("doc", a.cv.doc) : null,
        hasCv: !!a.cv,
        applied: a.appliedOn || "",
        onApplied: (e) => {
          const v = e.target.value || null;
          this.mut(() => a.appliedOn = v);
        },
        followUp: a.followUp || "",
        onFollow: (e) => {
          const v = e.target.value || null;
          this.mut(() => a.followUp = v, v ? "Follow-up date set \u2014 overrides the waiting state" : null);
        },
        hasFollow: !!a.followUp,
        clearFollow: () => this.mut(() => a.followUp = null),
        link: a.link,
        onLink: (e) => {
          const v = e.target.value;
          this.mut(() => a.link = v);
        },
        ...wv,
        waitDays: w.days == null ? "" : `${w.days}d since last Interaction`,
        lastLine,
        steps,
        addStep: (e) => this.openPop(e, { kind: "step-add", id: a.id, w: 200 }),
        stepN: String(a.steps.length),
        timeline: this.timeline(db.inter.filter((i) => i.appId === a.id), false),
        interN: String(db.inter.filter((i) => i.appId === a.id).length),
        comp: this.compVm(a.id, null),
        notes: a.notes,
        onNotes: (e) => {
          const v = e.target.value;
          this.mut(() => a.notes = v);
        },
        contacts: a.contacts.map((id) => this.con(id)).filter(Boolean).map((c) => {
          const cw = this.wv(this.wC(c));
          return { name: c.name, role: c.role, initials: initials(c.name), go: () => this.open("contact", c.id), ...cw, remove: ST(() => this.mut(() => a.contacts.splice(a.contacts.indexOf(c.id), 1))) };
        }),
        addContact: (e) => this.openPop(e, { kind: "contact-add", id: a.id, search: true, ph: "Search or create contact", w: 280 }),
        tags: a.tags.map((t) => ({ label: t, remove: ST(() => this.mut(() => a.tags.splice(a.tags.indexOf(t), 1))) })),
        addTag: (e) => this.openPop(e, { kind: "tag", etype: "app", id: a.id, search: true, ph: "Search or create tag", w: 220 }),
        docs: a.docs.map((x) => {
          const d = M.byId(db.docs, x.doc);
          return d && { name: d.name, v: "v" + x.v, kind: d.kind, go: () => this.open("doc", d.id) };
        }).filter(Boolean),
        addDoc: (e) => this.openPop(e, { kind: "doc-add", id: a.id, search: true, ph: "Search or create document", w: 300 }),
        projects: a.projects.map((id) => M.byId(db.projects, id)).filter(Boolean).map((p) => ({ name: p.name, go: () => this.open("project", p.id) })),
        addProject: (e) => this.openPop(e, { kind: "project-add", id: a.id, search: true, ph: "Search or create project", w: 260 }),
        logFull: () => this.openLog({ appId: a.id })
      };
    },
    conVm(c) {
      const s = this.state, db = s.db, M = this.M;
      const w = this.wC(c), wv = this.wv(w), o = M.currentOrg(db, c);
      const fmtYM = (ym) => {
        if (!ym) return "now";
        const [y, m] = ym.split("-");
        return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m - 1] + " " + y;
      };
      const hist = c.hist.slice().sort((x, y) => (y.to || "9999") < (x.to || "9999") ? -1 : 1).map((h) => {
        const org = this.org(h.org);
        return {
          org: org ? org.name : "\u2014",
          kind: org ? org.kind : "",
          title: h.title || "Role not set",
          range: `${fmtYM(h.from)} \u2013 ${fmtYM(h.to)}`,
          current: !h.to,
          dotBg: !h.to ? "var(--accent)" : "transparent",
          dotBd: !h.to ? "var(--accent)" : "var(--rule-strong)",
          go: () => org && this.open("org", org.id),
          end: ST(() => this.mut(() => h.to = h.to ? null : M.TODAY.slice(0, 7))),
          endTip: h.to ? "Mark as current" : "Mark as ended"
        };
      });
      const apps = db.apps.filter((a) => a.contacts.includes(c.id) || a.refContact === c.id).sort(recent).map((a) => {
        const st = M.stageOf(db, a), cv = this.catv(st.cat);
        return { title: this.appTitle(a), sub: a.role, stage: st.name, dotBg: cv[0], dotBd: cv[1], rel: a.refContact === c.id ? "Referrer" : "Contact", go: () => this.open("app", a.id) };
      });
      const list = db.inter.filter((i) => i.contactId === c.id);
      return {
        name: c.name,
        onName: (e) => {
          const v = e.target.value;
          this.mut(() => c.name = v);
        },
        initials: initials(c.name),
        role: c.role,
        rolePop: (e) => this.openPop(e, { kind: "role", id: c.id, w: 180 }),
        org: o ? o.name : "No current organization",
        orgTitle: o && o.title ? o.title : "",
        orgGo: () => o && this.open("org", o.org),
        email: c.email || "",
        onEmail: (e) => {
          const v = e.target.value;
          this.mut(() => c.email = v);
        },
        phone: c.phone || "",
        onPhone: (e) => {
          const v = e.target.value;
          this.mut(() => c.phone = v);
        },
        ...wv,
        waitDays: w.days == null ? "" : `${w.days}d since last Interaction`,
        lastLine: w.last ? `${w.last.who === "them" ? first(c.name) : "You"} \xB7 ${w.last.summary} \xB7 ${M.rel(w.last.date)}` : "No Interactions yet",
        hist,
        addHist: (e) => this.openPop(e, { kind: "hist-add", id: c.id, search: true, ph: "Search or create organization", w: 280 }),
        apps,
        hasApps: apps.length > 0,
        timeline: this.timeline(list, true),
        interN: String(list.length),
        comp: this.compVm(null, c.id),
        followUp: c.followUp || "",
        onFollow: (e) => {
          const v = e.target.value || null;
          this.mut(() => c.followUp = v);
        },
        hasFollow: !!c.followUp,
        clearFollow: () => this.mut(() => c.followUp = null),
        tags: c.tags.map((t) => ({ label: t, remove: ST(() => this.mut(() => c.tags.splice(c.tags.indexOf(t), 1))) })),
        addTag: (e) => this.openPop(e, { kind: "tag", etype: "contact", id: c.id, search: true, ph: "Search or create tag", w: 220 }),
        logFull: () => this.openLog({ contactId: c.id }),
        quick: [["message", "mail", "Sent a message", "me"], ["reply", "reply", "They replied", "them"], ["call", "phone", "Had a call", "me"], ["meeting", "users", "Met", "me"]].map(([type, icon, label, who]) => ({ icon, label, go: () => this.quickLog({ type, who, contactId: c.id, appId: null, summary: label }, `Logged \u201C${label}\u201D \xB7 now waiting on ${who === "me" ? first(c.name) : "you"}`) }))
      };
    },
    orgVm(o) {
      const s = this.state, db = s.db, M = this.M;
      const apps = db.apps.filter((a) => a.orgId === o.id || a.refOrg === o.id).sort(recent).map((a) => {
        const st = M.stageOf(db, a), cv = this.catv(st.cat), w = this.wv(this.wA(a));
        return { title: a.orgId === o.id ? a.role : `${this.appTitle(a)} \u2014 ${a.role}`, sub: a.refOrg === o.id ? "Sourced via " + o.name : this.src(a), stage: st.name, dotBg: cv[0], dotBd: cv[1], ...w, go: () => this.open("app", a.id) };
      });
      const contacts = db.contacts.filter((c) => c.hist.some((h) => h.org === o.id)).map((c) => {
        const h = c.hist.filter((x) => x.org === o.id).slice(-1)[0];
        return { from: h.from, name: c.name, title: h.title || c.role, range: h.to ? `until ${h.to}` : "current", current: !h.to, color: h.to ? "var(--muted)" : "var(--text)", initials: initials(c.name), go: () => this.open("contact", c.id) };
      }).sort((x, y) => (y.current ? 1 : 0) - (x.current ? 1 : 0) || (y.from || "").localeCompare(x.from || ""));
      const docSet = [];
      db.apps.filter((a) => a.orgId === o.id).forEach((a) => {
        if (a.cv) docSet.push({ doc: a.cv.doc, v: a.cv.v, app: a });
        a.docs.forEach((x) => docSet.push({ ...x, app: a }));
      });
      const docs = docSet.map((x) => {
        const d = M.byId(db.docs, x.doc);
        const ver = d.versions.find((z) => z.v === x.v) || {};
        return { date: ver.date || "", name: d.name, v: "v" + x.v, kind: d.kind, sub: x.app.role, hasFile: !!ver.file, go: () => this.open("doc", d.id) };
      }).sort((x, y) => y.date.localeCompare(x.date));
      const cIds = contacts.length ? db.contacts.filter((c) => c.hist.some((h) => h.org === o.id)).map((c) => c.id) : [];
      const aIds = db.apps.filter((a) => a.orgId === o.id).map((a) => a.id);
      const tl = this.timeline(db.inter.filter((i) => aIds.includes(i.appId) || cIds.includes(i.contactId) && !i.appId), "contact").slice(0, 12);
      return {
        name: o.name,
        onName: (e) => {
          const v = e.target.value;
          this.mut(() => o.name = v);
        },
        kind: o.kind,
        kindPop: (e) => this.openPop(e, { kind: "kind", id: o.id, w: 180 }),
        site: o.site,
        loc: o.loc || "\u2014",
        note: o.note || "",
        onNote: (e) => {
          const v = e.target.value;
          this.mut(() => o.note = v);
        },
        apps,
        appsN: String(apps.length),
        contacts,
        contactsN: String(contacts.length),
        docs,
        docsN: String(docs.length),
        timeline: tl,
        hasTl: tl.length > 0,
        noApps: apps.length === 0,
        noDocs: docs.length === 0,
        noContacts: contacts.length === 0,
        tags: o.tags.map((t) => ({ label: t, remove: ST(() => this.mut(() => o.tags.splice(o.tags.indexOf(t), 1))) })),
        addTag: (e) => this.openPop(e, { kind: "tag", etype: "org", id: o.id, search: true, ph: "Search or create tag", w: 220 }),
        newApp: () => {
          const a = this.newApp(o.name);
          this.mut(() => {
          });
          this.open("app", a.id);
        }
      };
    },
    docVm(d) {
      const s = this.state, db = s.db, M = this.M;
      const versions = d.versions.slice().reverse().map((v) => {
        const pinned = db.apps.filter((a) => a.cv && a.cv.doc === d.id && a.cv.v === v.v || a.docs.some((x) => x.doc === d.id && x.v === v.v));
        const r = pinned.filter((a) => M.responded(db, a)).length;
        return {
          v: "v" + v.v,
          date: M.fmtD(v.date),
          note: v.note || "\u2014",
          n: String(pinned.length),
          rate: d.kind === "CV" && pinned.length ? `${Math.round(100 * r / pinned.length)}%` : "\u2014",
          bar: d.kind === "CV" && pinned.length ? Math.round(100 * r / pinned.length) + "%" : "0%",
          latest: v.v === d.versions.length,
          pinned: pinned.map((a) => ({ label: this.appTitle(a), go: () => this.open("app", a.id) })),
          onNote: (e) => {
            const val = e.target.value;
            this.mut(() => v.note = val);
          }
        };
      });
      return {
        name: d.name,
        onName: (e) => {
          const v = e.target.value;
          this.mut(() => d.name = v);
        },
        kind: d.kind,
        versions,
        isCv: d.kind === "CV",
        vN: String(d.versions.length),
        addVersion: () => this.mut(() => d.versions.push({ v: d.versions.length + 1, date: M.TODAY, note: "" }), `v${d.versions.length + 1} added \u2014 new links will pin it`)
      };
    },
    projVm(p) {
      const db = this.state.db, M = this.M;
      const apps = db.apps.filter((a) => a.projects.includes(p.id)).sort(recent).map((a) => {
        const st = M.stageOf(db, a), cv = this.catv(st.cat);
        return { title: this.appTitle(a), sub: a.role, stage: st.name, dotBg: cv[0], dotBd: cv[1], go: () => this.open("app", a.id) };
      });
      return { name: p.name, onName: (e) => {
        const v = e.target.value;
        this.mut(() => p.name = v);
      }, desc: p.desc, onDesc: (e) => {
        const v = e.target.value;
        this.mut(() => p.desc = v);
      }, link: p.link, onLink: (e) => {
        const v = e.target.value;
        this.mut(() => p.link = v);
      }, stack: p.stack, apps, noApps: apps.length === 0, appsN: String(apps.length) };
    },
    statsVm() {
      const M = this.M, db = this.state.db, S = M.computeStats(db);
      const rows = (list) => list.filter((x) => x.n > 0).map((x) => ({ label: x.label, pct: x.pct + "%", w: x.pct + "%", n: `${x.r}/${x.n}` })).sort((a, b) => parseInt(b.pct) - parseInt(a.pct));
      const maxW = Math.max(...S.weekly.map((w) => Math.max(w.msgs, w.apps * 2, w.interviews * 2)), 1);
      return {
        kpis: [{ label: "Applications sent", value: String(S.applied), sub: "since Sep 28" }, { label: "Response rate", value: S.responseRate + "%", sub: `${S.responded} replied` }, { label: "Interview rate", value: S.interviewRate + "%", sub: "reached an Interview step" }, { label: "Offers", value: String(S.offers), sub: "1 pending decision" }, { label: "Median first reply", value: S.median + "d", sub: "applied \u2192 first reply" }],
        bySource: rows(S.bySource),
        byCv: rows(S.byCv),
        funnel: S.funnel.map((f, i) => ({ label: f.label, n: String(f.n), of: f.of + "%", h: Math.max(4, f.of) + "%", conv: i === 0 ? "" : `${f.pct}% of previous` })),
        weekly: S.weekly.map((w) => ({ label: w.label, apps: String(w.apps), msgs: String(w.msgs), iv: String(w.interviews), hA: Math.round(140 * w.apps * 2 / maxW) + "px", hM: Math.round(140 * w.msgs / maxW) + "px", hI: Math.round(140 * w.interviews * 2 / maxW) + "px", color: w.current ? "var(--accent-ink)" : "var(--muted)", cur: w.current ? "This week" : "" })),
        bestSource: S.bySource.filter((x) => x.n >= 2).sort((a, b) => b.pct - a.pct)[0]?.label || "\u2014"
      };
    },
    palVm() {
      const s = this.state, db = s.db, M = this.M;
      const q = s.pq.trim(), ql = q.toLowerCase();
      const m = (x) => !ql || x.toLowerCase().includes(ql);
      const rank = (x) => {
        const t = x.toLowerCase();
        return t.startsWith(ql) ? 0 : t.split(/[\s,·—-]+/).some((w) => w.startsWith(ql)) ? 1 : 2;
      };
      const byRank = (key) => (x, y) => rank(key(x)) - rank(key(y));
      const groups = [];
      const G = (label, items) => {
        if (items.length) groups.push({ label, items });
      };
      const nav = [
        ["Dashboard", "layout-dashboard", "D", () => this.go("dashboard")],
        ["Planner", "list-checks", "E", () => this.go("plan")],
        ["Calendar", "calendar-range", "W", () => this.go("planner")],
        ["Fields & lists", "sliders-horizontal", "", () => this.go("schema")],
        ["Settings", "settings", ",", () => this.go("settings", { setSec: "profile" })],
        ["Pipeline", "kanban", "P", () => this.go("pipeline")],
        ["Docs", "file-text", "F", () => this.go("list", { entity: "docs" })],
        ["Stats", "trending-up", "S", () => this.go("stats")],
        ["Organizations", "building-2", "O", () => this.go("list", { entity: "orgs" })],
        ["Contacts", "users", "C", () => this.go("list", { entity: "contacts" })],
        ["Applications", "briefcase", "A", () => this.go("list", { entity: "apps" })],
        ["Projects", "folder-git-2", "J", () => this.go("list", { entity: "projects" })]
      ].filter((x) => m(x[0])).map(([label, icon, kbd, act]) => ({ label: "Go to " + label, icon, kbd, act }));
      const T = M.TODAY;
      const newTask = (title) => {
        const t = { id: M.uid("t"), date: T, title, done: false, blockId: null, appId: null, recur: null };
        this.mut(() => db.tasks.push(t), "Task added to today");
        this.go("planner", { plannerMode: "day", plannerDay: T });
      };
      const newBlock = () => {
        const st = Math.ceil((M.NOW + 1) / 30) * 30;
        const b = { id: M.uid("b"), date: T, start: st, end: st + 60, focus: q || "New block", target: null, notes: "", links: [], done: false };
        this.mut(() => db.blocks.push(b));
        this.go("planner", { plannerMode: "week", weekStart: M.WEEK0, sel: { kind: "block", id: b.id } });
      };
      const create = q ? [
        { label: `Log Interaction: \u201C${q}\u201D`, icon: "message-square-plus", kbd: "", act: () => this.openLog({ text: q }) },
        { label: `Create Application at \u201C${q}\u201D`, icon: "briefcase", act: () => {
          const a = this.newApp(q);
          this.mut(() => {
          });
          this.open("app", a.id);
        } },
        { label: `Create Contact \u201C${q}\u201D`, icon: "user-plus", act: () => {
          const c = this.newContact(q);
          this.mut(() => {
          });
          this.open("contact", c.id);
        } },
        { label: `Create Organization \u201C${q}\u201D`, icon: "building-2", act: () => {
          const o = this.newOrg(q);
          this.mut(() => {
          });
          this.open("org", o.id);
        } },
        { label: `Create Task \u201C${q}\u201D for today`, icon: "list-checks", act: () => newTask(q) },
        { label: `Create Block \u201C${q}\u201D today`, icon: "calendar-plus", act: newBlock }
      ] : [
        { label: "Log Interaction", icon: "message-square-plus", kbd: "L", act: () => this.openLog() },
        { label: "New Application", icon: "briefcase", act: () => this.createEntity("apps") },
        { label: "New Contact", icon: "user-plus", act: () => this.createEntity("contacts") },
        { label: "New Organization", icon: "building-2", act: () => this.createEntity("orgs") },
        { label: "New Task for today", icon: "list-checks", act: () => newTask("New task") },
        { label: "New Block after now", icon: "calendar-plus", act: newBlock }
      ];
      const actions = [
        { label: "Toggle dark / light mode", icon: "sun-moon", kbd: "T", act: () => this.setTheme(this.state.theme === "dark" ? "light" : "dark") },
        { label: "Customize dashboard", icon: "layout-dashboard", act: () => {
          this.go("dashboard");
          this.setState({ dashEdit: true });
        } },
        { label: "Edit weekly routine", icon: "calendar-range", act: () => this.go("plan", { planTab: "routine" }) },
        { label: "Upload a document", icon: "upload", act: () => this.go("list", { entity: "docs" }) },
        { label: "Export all data (JSON)", icon: "download", act: () => this.exportData() }
      ].filter((x) => m(x.label));
      if (q) {
        const recs = [];
        db.apps.filter((a) => m(this.appTitle(a) + " " + a.role)).sort(byRank((a) => this.appTitle(a))).sort((x, y) => rank(this.appTitle(x)) - rank(this.appTitle(y)) || recent(x, y)).slice(0, 4).forEach((a) => recs.push({ label: this.appTitle(a), sub: a.role + " \xB7 " + M.stageOf(db, a).name, icon: "briefcase", act: () => this.open("app", a.id) }));
        db.contacts.filter((c) => m(c.name + " " + c.role)).sort(byRank((c) => c.name)).slice(0, 4).forEach((c) => recs.push({ label: c.name, sub: c.role + (M.currentOrg(db, c) ? " \xB7 " + M.currentOrg(db, c).name : ""), icon: "user", act: () => this.open("contact", c.id) }));
        db.orgs.filter((o) => m(o.name)).sort(byRank((o) => o.name)).slice(0, 3).forEach((o) => recs.push({ label: o.name, sub: o.kind, icon: "building-2", act: () => this.open("org", o.id) }));
        db.docs.filter((d) => m(d.name)).slice(0, 2).forEach((d) => recs.push({ label: d.name, sub: "v" + d.versions.length, icon: "file-text", act: () => this.open("doc", d.id) }));
        db.projects.filter((p) => m(p.name)).slice(0, 2).forEach((p) => recs.push({ label: p.name, sub: "Project", icon: "folder-git-2", act: () => this.open("project", p.id) }));
        G("Records", recs.slice(0, 9));
        G("Create", create);
        G("Go to", nav);
        G("Actions", actions);
      } else {
        G("Create", create);
        G("Go to", nav);
        G("Actions", actions);
      }
      const rows = [], runs = [];
      let i = 0;
      groups.forEach((g) => {
        rows.push({ header: true, item: false, label: g.label });
        g.items.forEach((it) => {
          const idx = i++;
          const run = () => {
            this.setState({ palette: false });
            it.act();
          };
          runs.push(run);
          rows.push({ header: false, item: true, label: it.label, sub: it.sub || "", icon: it.icon, kbd: it.kbd || "", hasKbd: !!it.kbd, run, hover: () => {
            if (this.state.pi !== idx) this.setState({ pi: idx });
          }, bg: idx === s.pi ? "var(--hover2)" : "transparent", bar: idx === s.pi ? "var(--accent)" : "transparent" });
        });
      });
      const n = runs.length;
      return {
        q: s.pq,
        rows,
        empty: n === 0,
        onQ: (e) => this.setState({ pq: e.target.value, pi: 0 }),
        close: () => this.setState({ palette: false }),
        onKey: (e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            this.setState((st) => ({ pi: (st.pi + 1) % Math.max(1, n) }));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            this.setState((st) => ({ pi: (st.pi - 1 + n) % Math.max(1, n) }));
          } else if (e.key === "Enter") {
            e.preventDefault();
            runs[Math.min(s.pi, n - 1)] && runs[Math.min(s.pi, n - 1)]();
          }
        }
      };
    },
    logVm() {
      const s = this.state, L = s.log, db = s.db, M = this.M;
      const c = L.contactId && this.con(L.contactId), a = L.appId && this.app(L.appId);
      const metric = L.who !== "me" ? null : L.fu ? "followups" : L.type === "message" || L.type === "reply" ? "messages" : null;
      const blk = metric && db.blocks.find((b) => b.date === M.TODAY && b.target && b.target.metric === metric);
      const n = metric ? M.metricCount(db, metric, M.TODAY) : 0;
      const segOpt = (on, label, pick, icon) => ({ label, icon: icon || "", hasIcon: !!icon, bg: on ? "var(--seg)" : "transparent", color: on ? "var(--seg-fg)" : "var(--text)", pick });
      return {
        contact: c ? c.name : "Choose a Contact",
        contactSub: c ? (M.currentOrg(db, c) || {}).name || c.role : "search or create",
        contactColor: c ? "var(--text)" : "var(--faint)",
        contactPop: (e) => this.openPop(e, { kind: "log-contact", search: true, ph: "Search or create contact", w: 320 }),
        app: a ? this.appTitle(a) : "No Application",
        appSub: a ? a.role : "optional",
        appColor: a ? "var(--text)" : "var(--faint)",
        appPop: (e) => this.openPop(e, { kind: "log-app", search: true, ph: "Search or create application", w: 320 }),
        types: M.TYPES.map((t) => segOpt(L.type === t, cap(t), () => this.setLog({ type: t }), TYPE_ICON[t])),
        whos: [["me", "I made the move"], ["them", "They made the move"]].map(([k, l]) => segOpt(L.who === k, l, () => this.setLog({ who: k }))),
        fus: [[0, "None"], [2, "In 2 days"], [5, "In 5 days"], [7, "In a week"]].map(([k, l]) => segOpt(L.followIn === k, l, () => this.setLog({ followIn: k }))),
        text: L.text,
        onText: (e) => this.setLog({ text: e.target.value }),
        isFu: L.fu,
        ...cb(L.fu),
        toggleFu: () => this.setLog({ fu: !L.fu }),
        showFu: L.who === "me",
        result: (L.who === "me" ? `Then waiting on ${c ? first(c.name) : "them"}` : "Then waiting on you") + (L.followIn ? ` \xB7 follow-up ${M.fmtDW(M.addDays(M.TODAY, L.followIn))} overrides it` : ""),
        counts: metric ? blk ? `Counts toward \u201C${blk.focus}\u201D \xB7 ${n} \u2192 ${n + 1} of ${blk.target.n} ${M.METRICS[metric]} today` : `Counts as ${M.METRICS[metric]} for this week` : "",
        hasCounts: !!metric,
        save: () => this.saveLog(),
        close: () => this.setState({ log: null })
      };
    }
  };
  function install2(cmp2) {
    Object.keys(methods2).forEach((k) => {
      cmp2[k] = methods2[k].bind(cmp2);
    });
  }

  // ../export/source/src/jt-more.js
  var jt_more_exports = {};
  __export(jt_more_exports, {
    WIDGETS: () => WIDGETS,
    install: () => install3
  });
  var KEY = "jobtracker.db";
  var cap2 = (s) => s ? s[0].toUpperCase() + s.slice(1) : "";
  var rm = (arr, pred) => {
    if (!arr) return 0;
    let n = 0;
    for (let i = arr.length - 1; i >= 0; i--) if (pred(arr[i])) {
      arr.splice(i, 1);
      n++;
    }
    return n;
  };
  var kb = (n) => n < 1024 ? n + " B" : n < 1048576 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB";
  var recent2 = (x, y) => ((y.appliedOn || y.created || "") + "").localeCompare((x.appliedOn || x.created || "") + "");
  var ENT_TYPE = { pipeline: "app", apps: "app", contacts: "contact", orgs: "org", docs: "doc", projects: "project" };
  var TYPE_ENT = { app: "apps", contact: "contacts", org: "orgs", doc: "docs", project: "projects" };
  var TYPE_LABEL = { app: "application", contact: "contact", org: "organization", doc: "document", project: "project" };
  var SEG_ON = { bg: "var(--seg)", color: "var(--seg-fg)" };
  var SEG_OFF = { bg: "transparent", color: "var(--muted)" };
  var seg = (on) => on ? SEG_ON : SEG_OFF;
  var sw = (on) => ({ swBg: on ? "var(--accent)" : "var(--rule-strong)", swX: on ? "14px" : "2px", on });
  var cbx = (on) => ({ cbBg: on ? "var(--accent)" : "transparent", cbBd: on ? "var(--accent)" : "var(--rule-strong)", done: on, tColor: on ? "var(--faint)" : "var(--text)", deco: on ? "line-through" : "none" });
  var WIDGETS = {
    kpis: { name: "Key numbers", icon: "layout-grid", size: 3, desc: "Five headline numbers: waiting on you, active, interviews, response rate, first reply." },
    kpi: { name: "Single number", icon: "hash", size: 1, desc: "One metric, big. Pick which in its settings.", cfg: { metric: "response" } },
    today: { name: "Today", icon: "calendar", size: 1, desc: "Agenda with the now-line, block targets and today\u2019s tasks." },
    queue: { name: "Needs you", icon: "list-todo", size: 2, desc: "One ranked list: overdue follow-ups, replies owed, quiet threads." },
    waiting: { name: "Waiting on me", icon: "reply", size: 1, desc: "Threads where they replied last." },
    quiet: { name: "Quiet threads", icon: "alarm-clock", size: 1, desc: "Waiting on them longer than your quiet threshold." },
    followups: { name: "Follow-ups", icon: "bell", size: 1, desc: "Follow-up dates you set, soonest first." },
    upcoming: { name: "Interview steps", icon: "calendar-range", size: 1, desc: "Next scheduled interviews and deadlines." },
    targets: { name: "Weekly targets", icon: "trending-up", size: 1, desc: "Progress against this week\u2019s targets, with pace." },
    goals: { name: "Week goals", icon: "list-checks", size: 1, desc: "The goals you set in the Planner for this week." },
    tasks: { name: "Tasks", icon: "square-check", size: 1, desc: "Overdue, today and the next few days." },
    pipeline: { name: "Pipeline", icon: "kanban", size: 3, desc: "Count per stage, with who you owe a reply." },
    chart: { name: "Chart", icon: "chart-column", size: 2, desc: "A metric per week as bars or a line.", cfg: { metric: "apps", kind: "bar", weeks: 7 } },
    view: { name: "Saved view", icon: "filter", size: 1, desc: "Any saved list view, live.", cfg: { ent: "apps", view: "me" } },
    activity: { name: "Recent activity", icon: "message-square", size: 1, desc: "Latest interactions across everything." },
    note: { name: "Quick note", icon: "sticky-note", size: 1, desc: "A scratchpad that saves as you type.", cfg: { title: "Note", text: "" } }
  };
  var KPI = { waiting: "Waiting on me", active: "Active applications", interviews: "Interviews this week", response: "Response rate", median: "Median first reply", applied: "Applications sent", offers: "Offers", msgsWeek: "Messages this week", appsWeek: "Applications this week" };
  var CHART = { apps: "Applications sent", msgs: "Messages & follow-ups", interviews: "Interviews", replies: "Replies received" };
  var LISTS = [
    ["channels", "Sources", "Where an application came from. Used for \u201CResponse rate by source\u201D.", "apps", "channel"],
    ["roles", "Contact roles", "What a person is to you.", "contacts", "role"],
    ["orgKinds", "Organization kinds", "Employers, agencies, communities, courses.", "orgs", "kind"],
    ["docKinds", "Document kinds", "\u201CCV\u201D unlocks version response-rate tracking.", "docs", "kind"],
    ["stepKinds", "Interview step kinds", "Offered when adding a step to an application.", "steps", "kind"]
  ];
  var methods3 = {
    // ================= persistence =================
    loadDb() {
      const M = this.M;
      let db = null;
      try {
        const raw = window.localStorage.getItem(KEY);
        if (raw) {
          const d = JSON.parse(raw);
          if (d && d.v === M.DB_VERSION) db = d;
        }
      } catch (e) {
      }
      if (!db) db = M.makeData();
      let mx = 1e3;
      JSON.stringify(db, (k, v) => {
        if (k === "id" && typeof v === "string") {
          const n = +v.replace(/^\D+/, "");
          if (n > mx && n < 1e7) mx = n;
        }
        return v;
      });
      M.bumpUid(mx);
      const st = db.settings || {};
      setHours(st.dayStart || 8, st.dayEnd || 22);
      return db;
    },
    saveSoon() {
      clearTimeout(this._sv);
      this._sv = setTimeout(() => {
        try {
          const raw = JSON.stringify(this.state.db);
          window.localStorage.setItem(KEY, raw);
          this._savedAt = /* @__PURE__ */ new Date();
          this._savedSize = raw.length;
          this._saveErr = false;
        } catch (e) {
          if (!this._saveErr) {
            this._saveErr = true;
            this.toast("Couldn\u2019t save in this browser \u2014 storage is full or blocked. Export a backup from Settings \u203A Data.");
          }
        }
      }, 400);
    },
    setTheme(t) {
      const db = this.state.db;
      db.settings.theme = t;
      let eff = t;
      if (t === "system") {
        try {
          eff = window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
        } catch (e) {
          eff = "dark";
        }
      }
      this.setState({ theme: eff });
      this.saveSoon();
    },
    toast(t, undo) {
      clearTimeout(this._tt);
      this._undo = undo || null;
      this.setState({ toast: t });
      this._tt = setTimeout(() => {
        this._undo = null;
        this.setState({ toast: null });
      }, undo ? 6500 : 2800);
    },
    withUndo(label, fn) {
      const snap = structuredClone(this.state.db);
      fn(this.state.db);
      this._w = /* @__PURE__ */ new Map();
      this.setState((s) => ({ tick: s.tick + 1 }));
      this.saveSoon();
      this.toast(label, () => {
        this._w = /* @__PURE__ */ new Map();
        this._undo = null;
        this.setState((s) => ({ db: snap, tick: s.tick + 1, toast: "Restored" }));
        this.saveSoon();
        clearTimeout(this._tt);
        this._tt = setTimeout(() => this.setState({ toast: null }), 1800);
      });
    },
    ask(title, body, ok, run) {
      this.setState({ confirm: { title, body, ok, run }, pop: null });
    },
    // ================= delete =================
    impact(type, id) {
      const db = this.state.db, M = this.M;
      if (type === "app") {
        const a = this.app(id);
        const n = db.inter.filter((i) => i.appId === id).length;
        return `${this.appTitle(a)} \u2014 ${a.role}. Its ${a.steps.length} interview step${a.steps.length === 1 ? "" : "s"} go with it. ${n} interaction${n === 1 ? "" : "s"}: those with a contact stay on that contact\u2019s timeline, the rest are deleted.`;
      }
      if (type === "contact") {
        const n = db.apps.filter((a) => a.contacts.includes(id) || a.refContact === id).length;
        return `Removed from ${n} application${n === 1 ? "" : "s"}. Interactions logged on an application stay there without a name.`;
      }
      if (type === "org") {
        const n = db.apps.filter((a) => a.orgId === id).length;
        return n ? `Also deletes its ${n} application${n === 1 ? "" : "s"}. People who worked there keep the rest of their history.` : "People who worked there keep the rest of their history.";
      }
      if (type === "doc") {
        const d = M.byId(db.docs, id);
        const n = db.apps.filter((a) => a.cv && a.cv.doc === id || a.docs.some((x) => x.doc === id)).length;
        const f = d.versions.filter((v) => v.file).length;
        return `All ${d.versions.length} version${d.versions.length === 1 ? "" : "s"}${f ? ` and ${f} uploaded file${f === 1 ? "" : "s"}` : ""}. Unlinked from ${n} application${n === 1 ? "" : "s"}.`;
      }
      if (type === "project") {
        const n = db.apps.filter((a) => a.projects.includes(id)).length;
        return `Removed from ${n} application${n === 1 ? "" : "s"} it was pitched in.`;
      }
      return "";
    },
    recName(type, id) {
      const r = this.rec(type, id);
      if (!r) return "";
      return type === "app" ? `${this.appTitle(r)} \u2014 ${r.role}` : r.name;
    },
    askDelete(type, id) {
      if (["inter", "task", "block", "goal"].includes(type)) {
        this.withUndo({ inter: "Interaction deleted", task: "Task deleted", block: "Block deleted", goal: "Goal deleted" }[type], () => this.del(type, id));
        if (type === "block") this.setState({ sel: null });
        return;
      }
      this.ask(`Delete this ${TYPE_LABEL[type]}?`, this.impact(type, id), `Delete ${TYPE_LABEL[type]}`, () => this.deleteRec(type, id));
    },
    deleteRec(type, id) {
      const name = this.recName(type, id);
      this.withUndo(`Deleted \u201C${name}\u201D`, () => this.del(type, id));
      const s = this.state;
      this.setState((st) => ({ rowSel: {}, hist: st.hist.filter((h) => h.recId !== id) }));
      if (s.recId === id && s.screen === type) this.setState({ screen: "list", entity: TYPE_ENT[type], recId: null });
    },
    del(type, id) {
      const db = this.state.db;
      const unlink = (t, i) => db.blocks.forEach((b) => rm(b.links, (l) => l.type === t && l.id === i));
      switch (type) {
        case "app":
          rm(db.apps, (a) => a.id === id);
          rm(db.inter, (i) => i.appId === id && !i.contactId);
          db.inter.forEach((i) => {
            if (i.appId === id) i.appId = null;
          });
          db.tasks.forEach((t) => {
            if (t.appId === id) t.appId = null;
          });
          unlink("app", id);
          Object.values(db.weeks || {}).forEach((w) => rm(w.focus, (x) => x === id));
          break;
        case "contact":
          rm(db.contacts, (c) => c.id === id);
          db.apps.forEach((a) => {
            rm(a.contacts, (x) => x === id);
            if (a.refContact === id) a.refContact = null;
          });
          rm(db.inter, (i) => i.contactId === id && !i.appId);
          db.inter.forEach((i) => {
            if (i.contactId === id) i.contactId = null;
          });
          unlink("contact", id);
          break;
        case "org":
          db.apps.filter((a) => a.orgId === id).map((a) => a.id).forEach((x) => this.del("app", x));
          rm(db.orgs, (o) => o.id === id);
          db.apps.forEach((a) => {
            if (a.refOrg === id) a.refOrg = null;
          });
          db.contacts.forEach((c) => rm(c.hist, (h) => h.org === id));
          unlink("org", id);
          break;
        case "doc":
          rm(db.docs, (d) => d.id === id);
          db.apps.forEach((a) => {
            if (a.cv && a.cv.doc === id) a.cv = null;
            rm(a.docs, (x) => x.doc === id);
          });
          if (db.user.defaultCv === id) db.user.defaultCv = null;
          break;
        case "project":
          rm(db.projects, (p) => p.id === id);
          db.apps.forEach((a) => rm(a.projects, (x) => x === id));
          break;
        case "inter":
          rm(db.inter, (i) => i.id === id);
          break;
        case "block":
          rm(db.blocks, (b) => b.id === id);
          db.tasks.forEach((t) => {
            if (t.blockId === id) t.blockId = null;
          });
          break;
        case "task":
          rm(db.tasks, (t) => t.id === id);
          break;
        case "goal":
          Object.values(db.weeks || {}).forEach((w) => rm(w.goals, (g) => g.id === id));
          break;
      }
    },
    dupApp(a) {
      const M = this.M, db = this.state.db;
      const n = { ...structuredClone(a), id: M.uid("a"), role: a.role + " (copy)", stageId: db.stages[0].id, appliedOn: null, followUp: null, created: M.TODAY, steps: [] };
      this.mut(() => db.apps.push(n), "Duplicated \u2014 steps and dates cleared");
      this.open("app", n.id);
    },
    // ================= bulk selection =================
    toggleRow(ctx, id) {
      this.setState((s) => {
        const cur = (s.rowSel || {})[ctx] || [];
        return { rowSel: { ...s.rowSel, [ctx]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] } };
      });
    },
    setRows(ctx, ids) {
      this.setState((s) => ({ rowSel: { ...s.rowSel, [ctx]: ids } }));
    },
    bulkDelete(ctx) {
      const ids = (this.state.rowSel || {})[ctx] || [], type = ENT_TYPE[ctx];
      if (!ids.length) return;
      this.ask(
        `Delete ${ids.length} ${TYPE_LABEL[type]}${ids.length === 1 ? "" : "s"}?`,
        ids.length === 1 ? this.impact(type, ids[0]) : `Linked steps, interactions without a contact, and links from blocks go with them. You can undo right after.`,
        `Delete ${ids.length}`,
        () => {
          this.withUndo(`Deleted ${ids.length} ${TYPE_LABEL[type]}${ids.length === 1 ? "" : "s"}`, () => ids.forEach((id) => this.del(type, id)));
          this.setRows(ctx, []);
        }
      );
    },
    // ================= files =================
    readFile(e, cb2) {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f) return;
      if (f.size > 8 * 1048576) {
        this.toast(`${f.name} is ${kb(f.size)} \u2014 the limit is 8 MB`);
        return;
      }
      const r = new FileReader();
      r.onload = () => cb2({ name: f.name, size: f.size, type: f.type || "application/octet-stream", url: r.result, added: this.M.TODAY });
      r.readAsDataURL(f);
    },
    attachFile(e, d, v) {
      this.readFile(e, (file) => this.mut(() => {
        v.file = file;
      }, `Attached ${file.name} to v${v.v}`));
    },
    newVersionFromFile(e, d) {
      this.readFile(e, (file) => this.mut(() => d.versions.push({ v: d.versions.length + 1, date: this.M.TODAY, note: "Uploaded " + file.name, file }), `${file.name} saved as v${d.versions.length + 1}`));
    },
    uploadNewDoc(e) {
      this.readFile(e, (file) => {
        const M = this.M, db = this.state.db;
        const base = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
        const kind = /\b(cv|resume|lebenslauf)\b/i.test(base) ? "CV" : /cover/i.test(base) ? "Cover letter" : /\b(jd|job|posting)\b/i.test(base) ? "Job description" : db.lists.docKinds[0];
        const d = { id: M.uid("d"), name: base, kind: db.lists.docKinds.includes(kind) ? kind : db.lists.docKinds[0], tags: [], created: M.TODAY, cf: {}, versions: [{ v: 1, date: M.TODAY, note: "", file }] };
        this.mut(() => db.docs.push(d), `Uploaded ${file.name}`);
        this.open("doc", d.id);
      });
    },
    fileUrl(file) {
      try {
        const [h, b64] = file.url.split(",");
        const bin = atob(b64);
        const u = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        return URL.createObjectURL(new Blob([u], { type: file.type }));
      } catch (e) {
        return file.url;
      }
    },
    openFile(file) {
      const u = this.fileUrl(file);
      try {
        window.open(u, "_blank", "noopener");
      } catch (e) {
        this.saveFile(file);
      }
    },
    saveFile(file) {
      const a = document.createElement("a");
      a.href = this.fileUrl(file);
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    },
    fileVm(file) {
      if (!file) return { has: false };
      const t = file.type || "";
      return { has: true, name: file.name, meta: `${kb(file.size)} \xB7 added ${this.M.fmtD(file.added)}`, icon: t.startsWith("image/") ? "image" : "file-text", isImg: t.startsWith("image/"), url: file.url, open: ST(() => this.openFile(file)), dl: ST(() => this.saveFile(file)) };
    },
    // ================= data =================
    exportData() {
      const raw = JSON.stringify(this.state.db, null, 2);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
      a.download = `jobtracker-backup-${this.M.TODAY}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      this.toast("Backup downloaded");
    },
    importData(e) {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        let d;
        try {
          d = JSON.parse(r.result);
        } catch (x) {
          this.toast("That file isn\u2019t valid JSON");
          return;
        }
        if (!d || !Array.isArray(d.apps) || !Array.isArray(d.contacts)) {
          this.toast("That doesn\u2019t look like a JobTracker backup");
          return;
        }
        this.ask(
          "Replace everything with this backup?",
          `${f.name}: ${d.apps.length} applications, ${d.contacts.length} contacts, ${(d.orgs || []).length} organizations. Your current data is replaced; you can undo right after.`,
          "Replace data",
          () => this.withUndo("Backup imported", (db) => {
            Object.keys(db).forEach((k) => delete db[k]);
            Object.assign(db, this.M.makeData(), d, { v: this.M.DB_VERSION });
          })
        );
      };
      r.readAsText(f);
    },
    resetData() {
      this.ask("Reset to the sample data?", "Everything you added or changed is replaced by the demo workspace. You can undo right after.", "Reset", () => this.withUndo("Sample data restored", (db) => {
        Object.keys(db).forEach((k) => delete db[k]);
        Object.assign(db, this.M.makeData());
      }));
    },
    wipeData() {
      this.ask(
        "Delete all your data?",
        "Applications, contacts, organizations, documents, projects, interactions, calendar and plans. Settings, profile and your lists are kept. You can undo right after.",
        "Delete everything",
        () => this.withUndo("All records deleted", (db) => {
          ["apps", "contacts", "orgs", "docs", "projects", "inter", "blocks", "tasks"].forEach((k) => db[k] = []);
          db.weeks = {};
          db.history = [];
        })
      );
    },
    // ================= custom fields =================
    fmtCf(f, v) {
      if (v == null || v === "") return "";
      if (f.type === "checkbox") return v ? "Yes" : "";
      if (f.type === "date") return this.M.fmtD(v);
      return String(v);
    },
    cfVm(ent, rec) {
      const db = this.state.db;
      const fs = (db.fields || {})[ent] || [];
      rec.cf = rec.cf || {};
      const set = (f, v) => this.mut(() => {
        rec.cf[f.id] = v;
      });
      return { has: fs.length > 0, none: fs.length === 0, manage: () => this.go("schema", { schSec: "fields", fieldEnt: ent }), fields: fs.map((f) => {
        const v = rec.cf[f.id];
        return {
          label: f.label,
          val: v == null ? "" : v,
          isText: f.type === "text",
          isLong: f.type === "longtext",
          isNum: f.type === "number",
          isDate: f.type === "date",
          isSelect: f.type === "select",
          isCheck: f.type === "checkbox",
          isUrl: f.type === "url",
          onChange: (e) => {
            const x = e.target.value;
            set(f, f.type === "number" ? x === "" ? "" : +x : x);
          },
          ...sw(!!v),
          toggle: () => set(f, !v),
          selLabel: v || "Choose\u2026",
          selColor: v ? "var(--text)" : "var(--faint)",
          pick: (e) => this.openPop(e, { kind: "cf-select", ent, id: rec.id, fid: f.id, w: 200 }),
          href: v ? String(v).startsWith("http") ? v : "https://" + v : "",
          hasHref: !!v
        };
      }) };
    },
    // ================= tags =================
    tagObj(t) {
      const c = (this.state.db.tagColors || {})[t] || "gray";
      return { t, label: t, bg: `var(--tg-${c})`, fg: `var(--tg-${c}-fg)` };
    },
    tagsOf(rec) {
      return (rec.tags || []).map((t) => ({ ...this.tagObj(t), remove: ST(() => this.mut(() => rm(rec.tags, (x) => x === t))) }));
    },
    renameTag(from, to) {
      to = to.trim().toLowerCase();
      if (!to || to === from) return;
      const db = this.state.db;
      const merge = db.tags.includes(to);
      const fix = (r) => {
        if (r.tags && r.tags.includes(from)) {
          r.tags = r.tags.filter((x) => x !== from);
          if (!r.tags.includes(to)) r.tags.push(to);
        }
      };
      this.withUndo(merge ? `Merged \u201C${from}\u201D into \u201C${to}\u201D` : `Renamed \u201C${from}\u201D to \u201C${to}\u201D`, () => {
        [db.apps, db.contacts, db.orgs, db.docs, db.projects].forEach((l) => l.forEach(fix));
        db.tags = merge ? db.tags.filter((x) => x !== from) : db.tags.map((x) => x === from ? to : x);
        if (!merge) db.tagColors[to] = db.tagColors[from];
        delete db.tagColors[from];
      });
    },
    tagUse(t) {
      const db = this.state.db;
      return [db.apps, db.contacts, db.orgs, db.docs, db.projects].reduce((n, l) => n + l.filter((r) => (r.tags || []).includes(t)).length, 0);
    },
    deleteTag(t) {
      const n = this.tagUse(t);
      const go = () => this.withUndo(`Tag \u201C${t}\u201D deleted`, (db) => {
        db.tags = db.tags.filter((x) => x !== t);
        [db.apps, db.contacts, db.orgs, db.docs, db.projects].forEach((l) => l.forEach((r) => rm(r.tags, (x) => x === t)));
      });
      if (n) this.ask(`Delete the tag \u201C${t}\u201D?`, `It\u2019s on ${n} record${n === 1 ? "" : "s"}; it will be removed from them.`, "Delete tag", go);
      else go();
    },
    // ================= inline-edit helper (commit on Enter / blur) =================
    ed(key, cur, commit) {
      const e = this.state.edit;
      const on = e && e.key === key;
      const done = () => {
        const v = this.state.edit && this.state.edit.key === key ? this.state.edit.val : null;
        this.setState({ edit: null });
        if (v != null && v.trim() !== "" && v !== cur) commit(v.trim());
      };
      return { val: on ? e.val : cur, onChange: (ev) => this.setState({ edit: { key, val: ev.target.value } }), onBlur: done, onKey: (ev) => {
        if (ev.key === "Enter") ev.target.blur();
        if (ev.key === "Escape") this.setState({ edit: null });
      } };
    },
    addBox(key, ph, add) {
      const v = (this.state.adds || {})[key] || "";
      return { val: v, ph, onChange: (e) => {
        const x = e.target.value;
        this.setState((s) => ({ adds: { ...s.adds, [key]: x } }));
      }, onKey: (e) => {
        if (e.key === "Enter" && v.trim()) {
          add(v.trim());
          this.setState((s) => ({ adds: { ...s.adds, [key]: "" } }));
        }
      } };
    },
    // ================= Fields & lists =================
    listUse(key, val) {
      const db = this.state.db;
      if (key === "stepKinds") return db.apps.reduce((n, a) => n + a.steps.filter((s) => s.kind === val).length, 0);
      const L = LISTS.find((x) => x[0] === key);
      return db[L[3]].filter((r) => r[L[4]] === val).length;
    },
    listApply(key, from, to) {
      const db = this.state.db;
      if (key === "stepKinds") {
        db.apps.forEach((a) => a.steps.forEach((s) => {
          if (s.kind === from) s.kind = to;
        }));
        return;
      }
      const L = LISTS.find((x) => x[0] === key);
      db[L[3]].forEach((r) => {
        if (r[L[4]] === from) r[L[4]] = to;
      });
    },
    schemaVm() {
      const s = this.state, db = this.state.db, M = this.M;
      const sec = s.schSec || "tags";
      const secs = [["tags", "Tags", "tag"], ["stages", "Pipeline stages", "kanban"], ["lists", "Lists", "list"], ["fields", "Custom fields", "sliders-horizontal"], ["system", "Built-in", "lock"]].map(([k, l, icon]) => ({ label: l, icon, ...seg(sec === k), go: () => this.setState({ schSec: k }) }));
      const v = { secs, isTags: sec === "tags", isStages: sec === "stages", isLists: sec === "lists", isFields: sec === "fields", isSystem: sec === "system" };
      if (v.isTags) {
        v.tags = db.tags.map((t) => {
          const n = this.tagUse(t);
          const c = db.tagColors[t] || "gray";
          return { ...this.tagObj(t), n: String(n), e: this.ed("tag:" + t, t, (x) => this.renameTag(t, x)), colorPop: (e) => this.openPop(e, { kind: "tag-color", tag: t, w: 200 }), del: () => this.deleteTag(t), color: cap2(c) };
        });
        v.tagAdd = this.addBox("tag", "New tag, Enter", (x) => {
          x = x.toLowerCase();
          if (db.tags.includes(x)) {
            this.toast(`\u201C${x}\u201D already exists`);
            return;
          }
          this.mut(() => {
            db.tags.push(x);
            db.tagColors[x] = M.TAG_COLORS[db.tags.length % M.TAG_COLORS.length];
          }, `Tag \u201C${x}\u201D added`);
        });
      }
      if (v.isStages) {
        v.stages = db.stages.map((st, i) => {
          const n = db.apps.filter((a) => a.stageId === st.id).length;
          const cv = this.catv(st.cat);
          return {
            n: String(n),
            dotBg: cv[0],
            dotBd: cv[1],
            cat: cap2(st.cat),
            e: this.ed("st:" + st.id, st.name, (x) => this.mut(() => st.name = x, "Stage renamed")),
            catPop: (e) => this.openPop(e, { kind: "stage-cat", id: st.id, w: 220 }),
            up: () => this.moveStage(st, -1),
            down: () => this.moveStage(st, 1),
            canUp: i > 0,
            canDown: i < db.stages.length - 1,
            del: () => {
              if (db.stages.length <= 1) return;
              const to = db.stages[i === 0 ? 1 : i - 1];
              const go = () => this.withUndo(`Stage \u201C${st.name}\u201D deleted`, () => {
                db.apps.forEach((a) => {
                  if (a.stageId === st.id) a.stageId = to.id;
                });
                rm(db.stages, (x) => x.id === st.id);
              });
              if (n) this.ask(`Delete the stage \u201C${st.name}\u201D?`, `Its ${n} application${n === 1 ? "" : "s"} move to \u201C${to.name}\u201D.`, "Delete stage", go);
              else go();
            }
          };
        });
        v.stageAdd = this.addBox("stage", "New stage, Enter", (x) => this.mut(() => {
          const li = db.stages.map((z) => z.cat).lastIndexOf("active");
          db.stages.splice(li + 1, 0, { id: M.uid("s"), name: x, cat: "active" });
        }, `Stage \u201C${x}\u201D added as Active`));
      }
      if (v.isLists) v.lists = LISTS.map(([key, label, desc]) => {
        const L = db.lists[key];
        return {
          label,
          desc,
          items: L.map((val, i) => {
            const n = this.listUse(key, val);
            return {
              n: String(n),
              e: this.ed(`l:${key}:${i}`, val, (x) => {
                if (L.includes(x)) {
                  this.toast(`\u201C${x}\u201D is already in ${label}`);
                  return;
                }
                this.mut(() => {
                  L[i] = x;
                  this.listApply(key, val, x);
                }, `Renamed to \u201C${x}\u201D on ${n} record${n === 1 ? "" : "s"}`);
              }),
              up: () => this.mut(() => {
                if (i > 0) [L[i - 1], L[i]] = [L[i], L[i - 1]];
              }),
              down: () => this.mut(() => {
                if (i < L.length - 1) [L[i + 1], L[i]] = [L[i], L[i + 1]];
              }),
              canUp: i > 0,
              canDown: i < L.length - 1,
              del: () => {
                if (L.length <= 1) {
                  this.toast("A list needs at least one value");
                  return;
                }
                const to = L[i === 0 ? 1 : 0];
                const go = () => this.withUndo(`Removed \u201C${val}\u201D`, () => {
                  this.listApply(key, val, to);
                  L.splice(i, 1);
                });
                if (n) this.ask(`Remove \u201C${val}\u201D from ${label}?`, `${n} record${n === 1 ? "" : "s"} use it; they\u2019ll switch to \u201C${to}\u201D.`, "Remove", go);
                else go();
              }
            };
          }),
          add: this.addBox("list:" + key, "Add value, Enter", (x) => {
            if (L.includes(x)) return;
            this.mut(() => L.push(x), `Added \u201C${x}\u201D to ${label}`);
          })
        };
      });
      if (v.isFields) {
        const ent = s.fieldEnt || "apps";
        const FS = db.fields[ent] = db.fields[ent] || [];
        v.ents = [["apps", "Applications"], ["contacts", "Contacts"], ["orgs", "Organizations"], ["docs", "Docs"], ["projects", "Projects"]].map(([k, l]) => ({ label: `${l} ${(db.fields[k] || []).length}`, ...seg(ent === k), go: () => this.setState({ fieldEnt: k }) }));
        const recs = { apps: db.apps, contacts: db.contacts, orgs: db.orgs, docs: db.docs, projects: db.projects }[ent];
        v.fields = FS.map((f, i) => {
          const n = recs.filter((r) => r.cf && r.cf[f.id] != null && r.cf[f.id] !== "" && r.cf[f.id] !== false).length;
          return {
            n: `${n} filled`,
            typeLabel: (M.FIELD_TYPES.find((t) => t[0] === f.type) || [0, "Text"])[1],
            e: this.ed("f:" + f.id, f.label, (x) => this.mut(() => f.label = x)),
            typePop: (e) => this.openPop(e, { kind: "cf-type", ent, fid: f.id, w: 200 }),
            ...sw(!!f.table),
            toggleTable: () => this.mut(() => f.table = !f.table),
            isSelect: f.type === "select",
            opts: (f.options || []).map((o) => ({ label: o, remove: ST(() => this.mut(() => rm(f.options, (x) => x === o))) })),
            optAdd: this.addBox("opt:" + f.id, "Add option", (x) => this.mut(() => {
              f.options = f.options || [];
              if (!f.options.includes(x)) f.options.push(x);
            })),
            up: () => this.mut(() => {
              if (i > 0) [FS[i - 1], FS[i]] = [FS[i], FS[i - 1]];
            }),
            down: () => this.mut(() => {
              if (i < FS.length - 1) [FS[i + 1], FS[i]] = [FS[i], FS[i + 1]];
            }),
            canUp: i > 0,
            canDown: i < FS.length - 1,
            del: () => {
              const go = () => this.withUndo(`Field \u201C${f.label}\u201D deleted`, () => {
                rm(FS, (x) => x.id === f.id);
                recs.forEach((r) => {
                  if (r.cf) delete r.cf[f.id];
                });
              });
              if (n) this.ask(`Delete the field \u201C${f.label}\u201D?`, `${n} record${n === 1 ? " has a value" : "s have values"} in it; those values are deleted too.`, "Delete field", go);
              else go();
            }
          };
        });
        v.fieldAdd = this.addBox("field:" + ent, "New field name, Enter", (x) => this.mut(() => FS.push({ id: M.uid("f"), label: x, type: "text", table: false }), `Field \u201C${x}\u201D added \u2014 set its type`));
        v.noFields = FS.length === 0;
      }
      if (v.isSystem) v.sys = [
        { label: "Interaction types", items: ["Message", "Reply", "Call", "Meeting"], why: "Messages and replies count toward the \u201Cmessages\u201D target; who moved last drives the waiting state." },
        { label: "Waiting states", items: ["Waiting on me", "Follow-up due", "Waiting on them", "Quiet", "Follow-up set", "Not started", "Closed"], why: "Computed from the last interaction, follow-up dates and your quiet threshold (Settings \u203A Preferences)." },
        { label: "Stage categories", items: ["Open", "Active", "Won", "Lost"], why: "Each stage belongs to one. Won and Lost close an application; Active counts toward \u201CActive applications\u201D." },
        { label: "Target metrics", items: ["Messages", "Applications", "Follow-ups"], why: "Counted automatically from interactions you log, so targets can\u2019t drift from reality." }
      ];
      return v;
    },
    // ================= Settings =================
    settingsVm() {
      const s = this.state, db = this.state.db, M = this.M, u = db.user, st = db.settings;
      const sec = s.setSec || "profile";
      const secs = [["profile", "Profile", "user"], ["prefs", "Preferences", "sliders-horizontal"], ["calendar", "Calendar & targets", "calendar-range"], ["remind", "Reminders", "bell"], ["keys", "Keyboard shortcuts", "keyboard"], ["data", "Data & backup", "database"]].map(([k, l, icon]) => ({ label: l, icon, ...seg(sec === k), go: () => this.setState({ setSec: k }) }));
      const bind = (obj, key, label, ph, type) => ({ label, ph: ph || "", type: type || "text", val: obj[key] == null ? "" : obj[key], onChange: (e) => {
        const x = e.target.value;
        this.mut(() => obj[key] = type === "number" ? x === "" ? null : +x : x);
      } });
      const v = { secs, isProfile: sec === "profile", isPrefs: sec === "prefs", isCal: sec === "calendar", isRemind: sec === "remind", isKeys: sec === "keys", isData: sec === "data" };
      if (v.isProfile) {
        v.initials = initials(u.name);
        v.hasAvatar = !!u.avatar;
        v.noAvatar = !u.avatar;
        v.avatar = u.avatar || "";
        v.onAvatar = (e) => this.readFile(e, (f) => {
          if (!f.type.startsWith("image/")) {
            this.toast("Pick an image file");
            return;
          }
          this.mut(() => u.avatar = f.url, "Photo updated");
        });
        v.removeAvatar = () => this.mut(() => u.avatar = null);
        v.basic = [bind(u, "name", "Full name"), bind(u, "title", "Headline", "e.g. Senior Backend Engineer"), bind(u, "location", "Location"), bind(u, "email", "Email", "you@example.com", "email"), bind(u, "phone", "Phone", "+49 \u2026", "tel")];
        v.links = [bind(u, "linkedin", "LinkedIn", "linkedin.com/in/\u2026"), bind(u, "github", "GitHub", "github.com/\u2026"), bind(u, "website", "Website", "you.dev")];
        v.summary = bind(u, "summary", "Elevator pitch");
        const chips = (key, ph) => ({ items: (u[key] || []).map((x) => ({ label: x, remove: ST(() => this.mut(() => rm(u[key], (y) => y === x))) })), add: this.addBox("u:" + key, ph, (x) => this.mut(() => {
          u[key] = u[key] || [];
          if (!u[key].includes(x)) u[key].push(x);
        })) });
        v.roles = chips("targetRoles", "Add a role, Enter");
        v.locs = chips("targetLocations", "Add a place, Enter");
        v.salMin = bind(u, "salaryMin", "Minimum", "80000", "number");
        v.salMax = bind(u, "salaryMax", "Target", "100000", "number");
        v.currency = u.currency || "EUR";
        v.curPop = (e) => this.openPop(e, { kind: "currency", w: 160 });
        v.job = [bind(u, "notice", "Notice period", "e.g. 1 month"), bind(u, "availableFrom", "Available from", "", "date"), bind(u, "workAuth", "Work authorization", "e.g. EU citizen")];
        const cvd = u.defaultCv && M.byId(db.docs, u.defaultCv);
        v.defaultCv = cvd ? `${cvd.name} \xB7 v${cvd.versions.length}` : "None";
        v.cvColor = cvd ? "var(--text)" : "var(--faint)";
        v.cvPop = (e) => this.openPop(e, { kind: "default-cv", w: 280 });
      }
      if (v.isPrefs) {
        v.themes = [["dark", "Dark", "moon"], ["light", "Light", "sun"], ["system", "System", "sun-moon"]].map(([k, l, icon]) => ({ label: l, icon, ...seg((st.theme || "dark") === k), go: () => this.setTheme(k) }));
        const LAND = { dashboard: "Dashboard", plan: "Planner", planner: "Calendar", pipeline: "Pipeline" };
        v.landing = LAND[st.landing] || "Dashboard";
        v.landPop = (e) => this.openPop(e, { kind: "landing", w: 200 });
        v.quiet = String(st.quietDays);
        v.qDec = () => this.mut(() => st.quietDays = Math.max(2, st.quietDays - 1));
        v.qInc = () => this.mut(() => st.quietDays = Math.min(30, st.quietDays + 1));
        v.resetDash = () => this.ask("Reset the dashboard layout?", "Your widgets go back to the default set. Notes you wrote in Quick note widgets are lost.", "Reset layout", () => this.withUndo("Dashboard reset", (d) => {
          d.dash = this.M.makeData().dash;
        }));
      }
      if (v.isCal) {
        v.dayStart = M.hm(st.dayStart * 60);
        v.dayEnd = M.hm(st.dayEnd * 60);
        const hrs = (k, d) => () => this.mut(() => {
          st[k] = Math.max(k === "dayStart" ? 0 : st.dayStart + 4, Math.min(k === "dayStart" ? st.dayEnd - 4 : 24, st[k] + d));
          setHours(st.dayStart, st.dayEnd);
        });
        v.dsDec = hrs("dayStart", -1);
        v.dsInc = hrs("dayStart", 1);
        v.deDec = hrs("dayEnd", -1);
        v.deInc = hrs("dayEnd", 1);
        v.calViews = [["day", "Day"], ["week", "Week"]].map(([k, l]) => ({ label: l, ...seg((st.calView || "week") === k), go: () => this.mut(() => st.calView = k) }));
        v.targets = Object.keys(M.METRICS).map((k) => ({ label: cap2(M.METRICS[k]), n: String(db.weekTargets[k]), dec: () => this.mut(() => db.weekTargets[k] = Math.max(0, db.weekTargets[k] - 1)), inc: () => this.mut(() => db.weekTargets[k] = db.weekTargets[k] + 1) }));
        v.openRoutine = () => this.go("plan", { planTab: "routine" });
      }
      if (v.isRemind) {
        const R = st.remind;
        const tg = (k, label, desc) => ({ label, desc, ...sw(!!R[k]), toggle: () => this.mut(() => R[k] = !R[k]) });
        v.toggles = [tg("digest", "Morning digest", "What needs you today, sent at the time below."), tg("followups", "Follow-up reminders", "When a follow-up date arrives or a thread goes quiet."), tg("interviews", "Interview reminders", "Before each scheduled interview step."), tg("weekly", "Weekly planning nudge", "Monday morning: review last week and set this week\u2019s goals.")];
        v.digestTime = R.digestTime;
        v.onDigest = (e) => {
          const x = e.target.value;
          this.mut(() => R.digestTime = x);
        };
        v.leads = [[15, "15 min"], [30, "30 min"], [60, "1 hour"], [1440, "1 day"]].map(([k, l]) => ({ label: l, ...seg(R.lead === k), go: () => this.mut(() => R.lead = k) }));
      }
      if (v.isKeys) v.keys = [
        ["Navigation", [["D", "Dashboard"], ["E", "Planner"], ["W", "Calendar"], ["P", "Pipeline"], ["F", "Docs"], ["S", "Stats"], ["O", "Organizations"], ["C", "Contacts"], ["A", "Applications"], ["J", "Projects"], [",", "Settings"], ["?", "This list"], ["Backspace", "Back"]]],
        ["Actions", [["Ctrl K", "Search or create anything"], ["L", "Log an interaction"], ["T", "Toggle dark / light"], ["/", "Search the current list"], ["Ctrl Enter", "Save the log dialog"], ["Esc", "Close menu, dialog or panel"]]],
        ["Calendar", [["Double-click", "Add a block"], ["Drag", "Move a block"], ["Drag bottom edge", "Resize a block"]]]
      ].map(([g, ks]) => ({ label: g, keys: ks.map(([k, d]) => ({ k, d })) }));
      if (v.isData) {
        v.counts = [["Applications", db.apps.length], ["Contacts", db.contacts.length], ["Organizations", db.orgs.length], ["Documents", db.docs.length], ["Uploaded files", db.docs.reduce((n, d) => n + d.versions.filter((x) => x.file).length, 0)], ["Interactions", db.inter.length]].map(([l, n]) => ({ label: l, n: String(n) }));
        v.size = this._savedSize ? kb(this._savedSize) : "\u2014";
        v.saved = this._saveErr ? "Not saving \u2014 storage blocked or full" : this._savedAt ? "Saved in this browser \xB7 " + this._savedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Saved in this browser";
        v.saveColor = this._saveErr ? "var(--danger)" : "var(--muted)";
        v.exportData = () => this.exportData();
        v.importData = (e) => this.importData(e);
        v.reset = () => this.resetData();
        v.wipe = () => this.wipeData();
      }
      return v;
    },
    // ================= Planner =================
    targetsFor(ws) {
      const db = this.state.db;
      const w = (db.weeks || {})[ws];
      return w && w.targets || db.weekTargets;
    },
    weekRec(ws) {
      const db = this.state.db;
      db.weeks = db.weeks || {};
      return db.weeks[ws] || (db.weeks[ws] = { goals: [], focus: [], review: "", targets: null });
    },
    nextAction(a) {
      const M = this.M;
      const st = a.steps.filter((x) => x.status !== "done" && x.date && x.date >= M.TODAY).sort((x, y) => (x.date + (x.time || "")).localeCompare(y.date + (y.time || "")))[0];
      if (st) return `${st.kind} ${M.rel(st.date)}${st.time ? " " + st.time : ""}`;
      if (a.followUp) return "Follow up " + M.rel(a.followUp);
      return this.wA(a).label;
    },
    planVm2() {
      const s = this.state, db = this.state.db, M = this.M;
      const tab = s.planTab || "week";
      const ws = s.planWeek || M.WEEK0;
      const v = { tabs: [["week", "Week plan", "list-checks"], ["routine", "Routine template", "calendar-range"]].map(([k, l, icon]) => ({ label: l, icon, ...seg(tab === k), go: () => this.setState({ planTab: k }) })), isWeek: tab === "week", isRoutine: tab === "routine" };
      if (v.isWeek) {
        const W = (db.weeks || {})[ws] || { goals: [], focus: [], review: "", targets: null };
        const isCur = ws === M.WEEK0, past = ws < M.WEEK0;
        const shift = (k) => {
          const n = M.addDays(ws, 7 * k);
          this.mut(() => this.ensureWeek(n));
          this.setState({ planWeek: n });
        };
        v.wk = {
          label: `${M.fmtD(ws)} \u2013 ${M.fmtD(M.addDays(ws, 6))}`,
          badge: isCur ? "This week" : past ? "Past week" : "Upcoming",
          badgeBg: isCur ? "var(--accent-bg)" : "var(--chip)",
          badgeFg: isCur ? "var(--accent-ink)" : "var(--muted)",
          prev: () => shift(-1),
          next: () => shift(1),
          today: () => this.setState({ planWeek: M.WEEK0 }),
          openCal: () => this.go("planner", { plannerMode: "week", weekStart: ws })
        };
        v.goals = W.goals.map((g) => ({ ...cbx(g.done), text: g.text, toggle: () => this.mut(() => g.done = !g.done), onText: (e) => {
          const x = e.target.value;
          this.mut(() => g.text = x);
        }, del: ST(() => this.askDelete("goal", g.id)) }));
        v.goalsDone = `${W.goals.filter((g) => g.done).length}/${W.goals.length}`;
        v.goalAdd = this.addBox("goal:" + ws, "Add a goal for this week, Enter", (x) => this.mut(() => this.weekRec(ws).goals.push({ id: M.uid("g"), text: x, done: false })));
        v.focus = W.focus.map((id) => this.app(id)).filter(Boolean).map((a) => {
          const st = M.stageOf(db, a), cv = this.catv(st.cat), w = this.wv(this.wA(a));
          return { title: this.appTitle(a), sub: a.role, stage: st.name, dotBg: cv[0], dotBd: cv[1], wLabel: w.wLabel, wColor: w.wColor, next: this.nextAction(a), open: () => this.open("app", a.id), remove: ST(() => this.mut(() => rm(this.weekRec(ws).focus, (x) => x === a.id))) };
        });
        v.noFocus = v.focus.length === 0;
        v.addFocus = (e) => this.openPop(e, { kind: "focus-app", ws, search: true, ph: "Search applications", w: 300 });
        const T = this.targetsFor(ws);
        const elapsed = isCur ? Math.min(5, M.dow(M.TODAY) + Math.min(1, Math.max(0, (M.NOW - 540) / 480))) / 5 : past ? 1 : 0;
        v.targets = Object.keys(M.METRICS).map((k) => {
          const n = M.weekCount(db, k, ws), of = T[k];
          return {
            label: cap2(M.METRICS[k]),
            n: ws > M.WEEK0 ? "\u2013" : String(n),
            of: String(of),
            pct: of ? Math.min(100, Math.round(100 * n / of)) + "%" : "0%",
            pace: Math.round(100 * elapsed) + "%",
            showPace: isCur,
            dec: () => this.mut(() => {
              const r = this.weekRec(ws);
              r.targets = { ...r.targets || db.weekTargets };
              r.targets[k] = Math.max(0, r.targets[k] - 1);
            }),
            inc: () => this.mut(() => {
              const r = this.weekRec(ws);
              r.targets = { ...r.targets || db.weekTargets };
              r.targets[k] += 1;
            })
          };
        });
        v.customTargets = !!W.targets;
        v.resetTargets = () => this.mut(() => this.weekRec(ws).targets = null, "Back to your default targets");
        v.targetsNote = W.targets ? "Custom for this week" : "Your defaults \xB7 change in Settings";
        const wb = db.blocks.filter((b) => b.date >= ws && b.date < M.addDays(ws, 7));
        v.days = [0, 1, 2, 3, 4, 5, 6].map((i) => {
          const d = M.addDays(ws, i);
          const bl = wb.filter((b) => b.date === d);
          const mins = bl.reduce((n, b) => n + b.end - b.start, 0);
          const iv = [];
          db.apps.forEach((a) => a.steps.forEach((x) => {
            if (x.date === d) iv.push(`${x.time ? x.time + " " : ""}${x.kind} \xB7 ${this.appTitle(a)}`);
          }));
          const tg = {};
          bl.forEach((b) => {
            if (b.target) tg[b.target.metric] = (tg[b.target.metric] || 0) + b.target.n;
          });
          return {
            dname: M.DAYS[M.dow(d)],
            dnum: String(+d.slice(8)),
            isToday: d === M.TODAY,
            numBg: d === M.TODAY ? "var(--accent)" : "transparent",
            numFg: d === M.TODAY ? "var(--on-accent)" : "var(--text)",
            op: d < M.TODAY ? 0.6 : 1,
            hours: mins ? `${Math.round(mins / 6) / 10}h \xB7 ${bl.length} block${bl.length === 1 ? "" : "s"}` : "Free",
            tg: Object.entries(tg).map(([k, n]) => `${n} ${k === "followups" ? "f-ups" : k === "applications" ? "apps" : "msgs"}`).join(" \xB7 "),
            iv,
            hasIv: iv.length > 0,
            tasks: String(db.tasks.filter((t) => t.date === d).length),
            go: () => this.go("planner", { plannerMode: "day", plannerDay: d, weekStart: ws })
          };
        });
        const gen = wb.filter((b) => b.src === "routine"), ed = gen.filter((b) => b.edited).length, extra = wb.length - gen.length;
        v.tmpl = {
          line: `${gen.length} blocks from your routine template${ed ? ` \xB7 ${ed} edited this week` : ""}${extra ? ` \xB7 ${extra} one-off` : ""}`,
          canReset: !past && (ed > 0 || extra > 0 || gen.length === 0),
          reset: () => {
            const from = ws < M.TODAY ? M.TODAY : ws;
            this.ask(
              `Reset ${M.fmtD(from)} \u2013 ${M.fmtD(M.addDays(ws, 6))} to the template?`,
              `Edited and one-off blocks from ${M.fmtDW(from)} on are replaced by your routine template. Past days are kept.`,
              "Reset week",
              () => this.withUndo("Week reset to template", () => {
                rm(db.blocks, (b) => b.date >= from && b.date < M.addDays(ws, 7));
                M.blocksFromRoutine(db.routine, ws).filter((b) => b.date >= from).forEach((b) => db.blocks.push(b));
              })
            );
          }
        };
        const rws = isCur || ws > M.WEEK0 ? M.addDays(ws, -7) : ws;
        const RW = (db.weeks || {})[rws] || {};
        const RT = this.targetsFor(rws);
        const ivDone = db.apps.reduce((n, a) => n + a.steps.filter((x) => x.date >= rws && x.date < M.addDays(rws, 7) && x.status === "done").length, 0);
        const replies = db.inter.filter((i) => i.who === "them" && i.date >= rws && i.date < M.addDays(rws, 7)).length;
        v.review = {
          title: rws === ws ? "Review" : `Last week \xB7 ${M.fmtD(rws)} \u2013 ${M.fmtD(M.addDays(rws, 6))}`,
          rows: Object.keys(M.METRICS).map((k) => {
            const n = M.weekCount(db, k, rws), of = RT[k];
            return { label: cap2(M.METRICS[k]), val: `${n} / ${of}`, ok: n >= of, status: n >= of ? "Hit" : `${of - n} short`, color: n >= of ? "var(--good)" : "var(--accent-ink)" };
          }).concat([{ label: "Interview steps done", val: String(ivDone), status: "", color: "var(--muted)" }, { label: "Replies received", val: String(replies), status: "", color: "var(--muted)" }, { label: "Goals done", val: `${(RW.goals || []).filter((g) => g.done).length} / ${(RW.goals || []).length}`, status: "", color: "var(--muted)" }]),
          text: RW.review || "",
          onText: (e) => {
            const x = e.target.value;
            this.mut(() => this.weekRec(rws).review = x);
          }
        };
      }
      if (v.isRoutine) {
        const R = db.routineDraft || db.routine;
        const sel = s.tSel;
        const span = (H1 - H0) * HH;
        v.isDraft = !!db.routineDraft;
        v.hours = [];
        for (let h = H0; h < H1; h++) v.hours.push({ label: M.hm(h * 60), top: (h - H0) * HH });
        v.totalH = span;
        const draft = () => {
          if (!db.routineDraft) db.routineDraft = structuredClone(db.routine);
          return db.routineDraft;
        };
        v.days = this.dayOrder().map((d) => ({
          dname: M.DAYS_L[d],
          short: M.DAYS[d],
          n: String((R[d] || []).length),
          add: () => this.mut(() => {
            const D = draft();
            D[d] = D[d] || [];
            const last = D[d].reduce((m, b2) => Math.max(m, M.toMin(b2.e)), H0 * 60 + 60);
            const st = Math.min(H1 * 60 - 60, last);
            D[d].push({ s: M.hm(st), e: M.hm(st + 60), focus: "New block" });
            this.setState({ tSel: { d, i: D[d].length - 1 } });
          }),
          items: (R[d] || []).map((b2, i) => {
            const on = sel && sel.d === d && sel.i === i;
            const s0 = M.toMin(b2.s), e0 = M.toMin(b2.e);
            return {
              title: b2.focus,
              time: `${b2.s}\u2013${b2.e}`,
              top: Math.max(0, (s0 - H0 * 60) / 60 * HH),
              h: Math.max(18, (e0 - s0) / 60 * HH - 2),
              tgt: b2.target ? `${b2.target.n} ${b2.target.metric === "followups" ? "follow-ups" : b2.target.metric}` : "",
              hasTgt: !!b2.target,
              compact: e0 - s0 < 45,
              full: e0 - s0 >= 45,
              showTgt: !!b2.target && e0 - s0 >= 75,
              bd: on ? "var(--accent)" : "var(--rule-strong)",
              sh: on ? "0 0 0 3px var(--accent-bg)" : "none",
              pick: ST(() => this.setState({ tSel: { d, i } }))
            };
          })
        }));
        const b = sel && (R[sel.d] || [])[sel.i];
        if (b) {
          const upd = (fn) => this.mut(() => {
            const D = draft();
            fn(D[sel.d][sel.i], D);
          });
          v.sb = {
            focus: b.focus,
            onFocus: (e) => {
              const x = e.target.value;
              upd((z) => z.focus = x);
            },
            start: b.s,
            end: b.e,
            onStart: (e) => {
              const x = e.target.value;
              if (x) upd((z) => {
                const d0 = M.toMin(z.e) - M.toMin(z.s);
                z.s = x;
                z.e = M.hm(Math.min(H1 * 60, M.toMin(x) + d0));
              });
            },
            onEnd: (e) => {
              const x = e.target.value;
              if (x && M.toMin(x) > M.toMin(b.s)) upd((z) => z.e = x);
            },
            metric: b.target ? cap2(M.METRICS[b.target.metric]) : "No target",
            metricPop: (e) => this.openPop(e, { kind: "tmpl-metric", w: 220 }),
            hasTarget: !!b.target,
            tn: b.target ? String(b.target.n) : "",
            dec: () => upd((z) => z.target.n = Math.max(1, z.target.n - 1)),
            inc: () => upd((z) => z.target.n += 1),
            days: this.dayOrder().map((d) => {
              const has = (R[d] || []).some((z) => z.focus === b.focus && z.s === b.s);
              const self = d === sel.d;
              return {
                label: M.DAYS[d],
                bg: self ? "var(--accent)" : has ? "var(--accent-bg)" : "transparent",
                fg: self ? "var(--on-accent)" : has ? "var(--accent-ink)" : "var(--muted)",
                bd: self || has ? "transparent" : "var(--rule)",
                tip: self ? "This block" : has ? `Remove from ${M.DAYS_L[d]}` : `Copy to ${M.DAYS_L[d]}`,
                go: () => {
                  if (self) return;
                  this.mut(() => {
                    const D = draft();
                    D[d] = D[d] || [];
                    const j = D[d].findIndex((z) => z.focus === b.focus && z.s === b.s);
                    if (j >= 0) D[d].splice(j, 1);
                    else D[d].push(structuredClone(b));
                  });
                }
              };
            }),
            del: () => {
              this.mut(() => {
                const D = draft();
                D[sel.d].splice(sel.i, 1);
              });
              this.setState({ tSel: null });
            },
            close: () => this.setState({ tSel: null }),
            day: M.DAYS_L[sel.d]
          };
        }
        v.hasSel = !!b;
        const tot = {};
        let mins = 0;
        Object.values(R).forEach((L) => (L || []).forEach((z) => {
          mins += M.toMin(z.e) - M.toMin(z.s);
          if (z.target) tot[z.target.metric] = (tot[z.target.metric] || 0) + z.target.n;
        }));
        v.totals = `${Math.round(mins / 6) / 10}h planned a week` + (Object.keys(tot).length ? " \xB7 " + Object.entries(tot).map(([k, n]) => `${n} ${M.METRICS[k]}`).join(" \xB7 ") : "");
        v.useTotals = () => this.mut(() => Object.keys(tot).forEach((k) => db.weekTargets[k] = tot[k]), "Weekly targets set from the template");
        const fromOpts = [["today", "Today", M.TODAY], ["tomorrow", "Tomorrow", M.addDays(M.TODAY, 1)], ["next", "Next week", M.addDays(M.WEEK0, 7)]];
        const af = s.applyFrom || "tomorrow";
        v.fromOpts = fromOpts.map(([k, l, d]) => ({ label: `${l} \xB7 ${M.fmtD(d)}`, ...seg(af === k), go: () => this.setState({ applyFrom: k }) }));
        const fromDate = fromOpts.find((x) => x[0] === af)[2];
        v.apply = () => this.applyRoutine(fromDate);
        v.discard = () => {
          this.mut(() => db.routineDraft = null, "Changes discarded");
          this.setState({ tSel: null });
        };
        v.log = (db.routineLog || []).slice().reverse().slice(0, 4).map((l) => ({ label: `From ${M.fmtDW(l.from)}`, note: l.note }));
      }
      return v;
    },
    applyRoutine(from) {
      const db = this.state.db, M = this.M;
      if (!db.routineDraft) return;
      this.withUndo(`Routine applied from ${M.fmtDW(from)} \u2014 past days unchanged`, () => {
        db.routine = db.routineDraft;
        db.routineDraft = null;
        const weeks = new Set(db.blocks.filter((b) => b.date >= from).map((b) => M.weekStart(b.date)));
        weeks.add(M.weekStart(from));
        rm(db.blocks, (b) => b.date >= from && b.src === "routine" && !b.edited);
        weeks.forEach((ws) => M.blocksFromRoutine(db.routine, ws).filter((b) => b.date >= from && !db.blocks.some((x) => x.date === b.date && x.focus === b.focus)).forEach((b) => db.blocks.push(b)));
        db.routineLog = db.routineLog || [];
        db.routineLog.push({ from, note: "Template updated" });
      });
      this.setState({ tSel: null });
    },
    // ================= Dashboard widgets =================
    addWidget(type) {
      const M = this.M, W = WIDGETS[type];
      this.mut(() => this.state.db.dash.push({ id: M.uid("w"), type, size: W.size, cfg: structuredClone(W.cfg || {}) }), `${W.name} added`);
      this.setState({ gallery: false });
    },
    moveWidget(id, to) {
      const L = this.state.db.dash;
      const i = L.findIndex((w2) => w2.id === id);
      if (i < 0) return;
      const [w] = L.splice(i, 1);
      L.splice(Math.max(0, Math.min(L.length, to)), 0, w);
      this.mut(() => {
      });
    },
    chartData(metric, weeks) {
      const db = this.state.db, M = this.M;
      const out = [];
      for (let k = weeks - 1; k >= 0; k--) {
        const ws = M.addDays(M.WEEK0, -7 * k), we = M.addDays(ws, 7);
        let n = 0;
        if (metric === "apps") n = db.apps.filter((a) => a.appliedOn && a.appliedOn >= ws && a.appliedOn < we).length;
        else if (metric === "interviews") n = db.apps.reduce((t, a) => t + a.steps.filter((x) => x.time && x.date >= ws && x.date < we).length, 0);
        else if (metric === "replies") n = db.inter.filter((i) => i.who === "them" && i.date >= ws && i.date < we).length;
        else {
          const h = (db.history || []).find((x) => Math.abs(M.between(x.wk, ws)) <= 1);
          n = ws === M.WEEK0 || !h ? M.weekCount(db, "messages", ws) + M.weekCount(db, "followups", ws) : h.msgs;
        }
        out.push({ label: M.fmtD(ws), n, cur: ws === M.WEEK0 });
      }
      return out;
    },
    viewRows(ent, viewId, limit) {
      const E = this.ent(ent);
      const V = this.views(ent).find((x) => x.id === viewId) || { id: "all", label: "All" };
      let rs = E.items.filter((r) => (!(V.tags || []).length || V.tags.some((t) => (r.tags || []).includes(t))) && Object.entries(V.f || {}).every(([k, vs]) => !vs.length || vs.includes(E.fields[k].get(r))));
      const S = E.sorts[V.sort || E.defSort] || Object.values(E.sorts)[0];
      rs = rs.slice().sort((a, b) => (S.v(a) < S.v(b) ? -1 : S.v(a) > S.v(b) ? 1 : 0) * (E.defDir || 1));
      return {
        label: V.label,
        entLabel: E.label,
        n: rs.length,
        rows: rs.slice(0, limit).map((r) => {
          const c = E.cells(r);
          return { title: c[0].t, sub: c[1].t, right: (c[2] || {}).t || "", open: () => this.open(E.type, r.id) };
        }),
        openAll: () => {
          this.go("list", { entity: ent });
          this.applyView(ent, V);
        }
      };
    },
    dashVm2() {
      const s = this.state, db = this.state.db, M = this.M;
      const D = this.dashVm();
      const edit = !!s.dashEdit;
      const mainW = s.w - (s.w >= 1e3 ? 224 : 56) - 56;
      const cols = mainW >= 1080 ? 3 : mainW >= 700 ? 2 : 1;
      const S = M.computeStats(db);
      const wk = (k) => M.weekCount(db, k, M.WEEK0);
      const kpiVal = {
        waiting: [D.kpis[0].value, D.kpis[0].sub],
        active: [D.kpis[1].value, D.kpis[1].sub],
        interviews: [D.kpis[2].value, D.kpis[2].sub],
        response: [S.responseRate + "%", `${S.responded} of ${S.applied} applications`],
        median: [S.median + "d", "applied \u2192 first reply"],
        applied: [String(S.applied), "all time"],
        offers: [String(S.offers), "reached Offer or better"],
        msgsWeek: [String(wk("messages") + wk("followups")), "messages + follow-ups"],
        appsWeek: [String(wk("applications")), `of ${this.targetsFor(M.WEEK0).applications} targeted`]
      };
      const tasks = db.tasks.filter((t) => !t.done && t.date <= M.addDays(M.TODAY, 3)).sort((x, y) => x.date.localeCompare(y.date)).slice(0, 8).map((t) => ({ ...this.taskVm(t), when: t.date < M.TODAY ? "Overdue" : M.rel(t.date), whenColor: t.date < M.TODAY ? "var(--accent-ink)" : "var(--faint)" }));
      const goals = ((db.weeks || {})[M.WEEK0] || { goals: [] }).goals.map((g) => ({ ...cbx(g.done), text: g.text, toggle: () => this.mut(() => g.done = !g.done) }));
      const activity = this.timeline(db.inter.slice().sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time)).slice(0, 8), true);
      const L = db.dash;
      const widgets = L.map((w, i) => {
        const T = WIDGETS[w.type] || WIDGETS.note;
        const span = Math.min(w.size, cols);
        const over = s.overW === w.id && s.dragW && s.dragW !== w.id;
        const o = {
          hasHead: edit || !["kpis", "kpi"].includes(w.type),
          id: w.id,
          type: w.type,
          title: w.type === "note" ? w.cfg.title || "Note" : w.type === "view" ? "" : w.type === "kpi" ? KPI[w.cfg.metric] : w.type === "chart" ? CHART[w.cfg.metric] : T.name,
          icon: T.icon,
          span: String(span),
          edit,
          outline: edit ? over ? "2px solid var(--accent)" : "1px dashed var(--rule-strong)" : "1px solid var(--rule)",
          op: s.dragW === w.id ? 0.4 : 1,
          draggable: edit ? "true" : "false",
          sizes: [1, 2, 3].filter((n) => n <= cols || n === 1).map((n) => ({ label: ["S", "M", "L"][n - 1], tip: ["One column", "Two columns", "Full width"][n - 1], ...seg(w.size === n), go: () => this.mut(() => w.size = n) })),
          canCfg: ["kpi", "chart", "view"].includes(w.type),
          cfg: (e) => this.openPop(e, { kind: "widget-cfg", id: w.id, w: 260 }),
          left: () => this.moveWidget(w.id, i - 1),
          right: () => this.moveWidget(w.id, i + 1),
          canLeft: i > 0,
          canRight: i < L.length - 1,
          remove: () => this.withUndo(`${T.name} removed`, () => rm(db.dash, (x) => x.id === w.id)),
          ds: (e) => {
            e.dataTransfer.setData("text/plain", w.id);
            e.dataTransfer.effectAllowed = "move";
            this.setState({ dragW: w.id });
          },
          dov: (e) => {
            if (!this.state.dragW) return;
            e.preventDefault();
            if (this.state.overW !== w.id) this.setState({ overW: w.id });
          },
          drop: (e) => {
            e.preventDefault();
            const from = this.state.dragW;
            this.setState({ dragW: null, overW: null });
            if (from && from !== w.id) this.moveWidget(from, L.findIndex((x) => x.id === w.id));
          }
        };
        ["kpis", "kpi", "today", "queue", "waiting", "quiet", "followups", "upcoming", "targets", "goals", "tasks", "pipeline", "chart", "view", "activity", "note"].forEach((k) => o["is" + cap2(k)] = w.type === k);
        if (w.type === "kpi") {
          const [val, sub] = kpiVal[w.cfg.metric] || ["\u2013", ""];
          o.value = val;
          o.sub = sub;
          o.color = w.cfg.metric === "waiting" ? "var(--accent-ink)" : "var(--text)";
        }
        if (w.type === "note") {
          o.text = w.cfg.text || "";
          o.onText = (e) => {
            const x = e.target.value;
            w.cfg.text = x;
            this.setState((st) => ({ tick: st.tick + 1 }));
            this.saveSoon();
          };
          o.noteTitle = w.cfg.title || "";
          o.onTitle = (e) => {
            const x = e.target.value;
            w.cfg.title = x;
            this.setState((st) => ({ tick: st.tick + 1 }));
            this.saveSoon();
          };
        }
        if (w.type === "chart") {
          const data = this.chartData(w.cfg.metric, w.cfg.weeks || 7);
          const mx = Math.max(1, ...data.map((d) => d.n));
          const H = 120, W2 = 100;
          o.isBar = w.cfg.kind !== "line";
          o.isLine = w.cfg.kind === "line";
          o.total = String(data.reduce((n, d) => n + d.n, 0));
          o.avg = (data.reduce((n, d) => n + d.n, 0) / data.length).toFixed(1);
          o.bars = data.map((d) => ({ label: d.label, n: String(d.n), h: Math.max(3, Math.round(H * d.n / mx)) + "px", bg: d.cur ? "var(--accent)" : "var(--accent-bg)", fg: d.cur ? "var(--accent-ink)" : "var(--faint)" }));
          const pts = data.map((d, k) => [data.length === 1 ? 50 : k / (data.length - 1) * W2, H - (H - 8) * d.n / mx - 4]);
          o.points = pts.map((p) => p.map((x) => x.toFixed(1)).join(",")).join(" ");
          o.area = `0,${H} ${o.points} ${W2},${H}`;
          const ac = s.theme === "light" ? "#5e6ad2" : "#7170ff";
          const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${W2} ${H}' preserveAspectRatio='none'><polygon points='${o.area}' fill='${ac}' fill-opacity='0.16'/><polyline points='${o.points}' fill='none' stroke='${ac}' stroke-width='2' vector-effect='non-scaling-stroke' stroke-linejoin='round'/></svg>`;
          o.lineUrl = "data:image/svg+xml," + encodeURIComponent(svg);
          o.dots = pts.map((p, k) => ({ cx: p[0].toFixed(1) + "%", cy: p[1].toFixed(1), n: String(data[k].n), label: data[k].label }));
        }
        if (w.type === "view") {
          const VR = this.viewRows(w.cfg.ent || "apps", w.cfg.view || "all", 7);
          o.title = VR.label;
          o.vSub = `${VR.entLabel} \xB7 ${VR.n}`;
          o.rows = VR.rows;
          o.openAll = VR.openAll;
          o.noRows = VR.rows.length === 0;
        }
        return o;
      });
      return {
        D,
        widgets,
        cols: `repeat(${cols}, minmax(0, 1fr))`,
        edit,
        tasks,
        goals,
        activity,
        noTasks: tasks.length === 0,
        noGoals: goals.length === 0,
        toggleEdit: () => this.setState((st) => ({ dashEdit: !st.dashEdit, dragW: null, overW: null })),
        openGallery: () => this.setState({ gallery: true }),
        dragEnd: () => this.setState({ dragW: null, overW: null }),
        reset: () => this.ask("Reset the dashboard layout?", "Widgets go back to the default set. Text in Quick note widgets is lost.", "Reset layout", () => this.withUndo("Dashboard reset", (d) => {
          d.dash = this.M.makeData().dash;
        })),
        openPlanner: () => this.go("plan")
      };
    },
    galleryVm() {
      const db = this.state.db;
      return Object.entries(WIDGETS).map(([k, W]) => ({ type: k, name: W.name, icon: W.icon, desc: W.desc, size: ["", "Small", "Medium", "Wide"][W.size], on: db.dash.some((x) => x.type === k) && !["kpi", "chart", "view", "note"].includes(k), add: () => this.addWidget(k) }));
    },
    // ================= popovers =================
    buildPop2(p) {
      const db = this.state.db, M = this.M, q = (p.q || "").trim().toLowerCase(), raw = (p.q || "").trim(), it = [];
      const H = (label) => it.push({ header: true, label });
      const I = (label, act, o = {}) => it.push({ item: true, label, act, ...o });
      const match = (x) => !q || x.toLowerCase().includes(q);
      switch (p.kind) {
        case "rec-menu": {
          const t = p.type, id = p.id;
          if (t === "app" || t === "contact") I("Log interaction", () => this.openLog(t === "app" ? { appId: id } : { contactId: id }), { icon: "message-square-plus" });
          if (t === "app") I("Duplicate application", () => this.dupApp(this.app(id)), { icon: "copy" });
          if (t === "org") I("New application here", () => {
            const a = this.newApp(this.org(id).name);
            this.mut(() => {
            });
            this.open("app", a.id);
          }, { icon: "plus" });
          if (t === "doc") I("Add a version", () => {
            const d = M.byId(db.docs, id);
            this.mut(() => d.versions.push({ v: d.versions.length + 1, date: M.TODAY, note: "", file: null }));
          }, { icon: "plus" });
          I(`Delete ${TYPE_LABEL[t]}\u2026`, () => this.askDelete(t, id), { icon: "trash-2", danger: true });
          return it;
        }
        case "view-menu": {
          const V = (db.views[p.ctx] || []).find((x) => x.id === p.vid);
          if (!V) return it;
          if (raw && raw !== V.label) I(`Rename to \u201C${raw}\u201D`, () => this.mut(() => V.label = raw, "View renamed"), { icon: "pencil" });
          I("Save current filters to this view", () => {
            const t = this.tk(p.ctx);
            this.mut(() => Object.assign(V, { f: t.f, tags: t.tags, sort: t.sort, group: t.group, view: t.view }), `\u201C${V.label}\u201D updated`);
            this.setTk(p.ctx, {}, true);
          }, { icon: "refresh-cw" });
          I("Delete view", () => {
            this.withUndo(`View \u201C${V.label}\u201D deleted`, () => rm(db.views[p.ctx], (x) => x.id === V.id));
            this.applyView(p.ctx, { id: "all" });
          }, { icon: "trash-2", danger: true });
          return it;
        }
        case "tag-color":
          M.TAG_COLORS.forEach((c) => I(cap2(c), () => this.mut(() => db.tagColors[p.tag] = c), { on: (db.tagColors[p.tag] || "gray") === c, swatch: `var(--tg-${c}-fg)` }));
          return it;
        case "stage-cat": {
          const st = M.byId(db.stages, p.id);
          M.STAGE_CATS.forEach((c) => I(cap2(c), () => this.mut(() => st.cat = c), { on: st.cat === c, sub: { open: "Not yet in process", active: "In process", won: "Closed \u2014 success", lost: "Closed \u2014 no" }[c] }));
          return it;
        }
        case "cf-type": {
          const f = db.fields[p.ent].find((x) => x.id === p.fid);
          M.FIELD_TYPES.forEach(([k, l]) => I(l, () => this.mut(() => {
            f.type = k;
            if (k === "select" && !f.options) f.options = [];
          }), { on: f.type === k }));
          return it;
        }
        case "cf-select": {
          const r = this.rec({ apps: "app", contacts: "contact", orgs: "org", docs: "doc", projects: "project" }[p.ent], p.id);
          const f = db.fields[p.ent].find((x) => x.id === p.fid);
          I("Clear", () => this.mut(() => {
            r.cf[f.id] = "";
          }), { sub: "" });
          (f.options || []).forEach((o) => I(o, () => this.mut(() => {
            r.cf[f.id] = o;
          }), { on: r.cf[f.id] === o }));
          I("Edit options\u2026", () => this.go("schema", { schSec: "fields", fieldEnt: p.ent }), { icon: "sliders-horizontal" });
          return it;
        }
        case "currency":
          ["EUR", "USD", "GBP", "ILS", "CHF", "PLN"].forEach((c) => I(c, () => this.mut(() => db.user.currency = c), { on: db.user.currency === c }));
          return it;
        case "landing":
          [["dashboard", "Dashboard"], ["plan", "Planner"], ["planner", "Calendar"], ["pipeline", "Pipeline"]].forEach(([k, l]) => I(l, () => this.mut(() => db.settings.landing = k), { on: db.settings.landing === k }));
          return it;
        case "default-cv":
          I("None", () => this.mut(() => db.user.defaultCv = null), { on: !db.user.defaultCv });
          db.docs.filter((d) => d.kind === "CV").forEach((d) => I(d.name, () => this.mut(() => db.user.defaultCv = d.id), { on: db.user.defaultCv === d.id, sub: "v" + d.versions.length, icon: "file-text" }));
          return it;
        case "doc-kind": {
          const d = M.byId(db.docs, p.id);
          db.lists.docKinds.forEach((k) => I(k, () => this.mut(() => d.kind = k), { on: d.kind === k }));
          return it;
        }
        case "focus-app": {
          const r = this.weekRec(p.ws);
          db.apps.filter((a) => M.stageOf(db, a).cat !== "lost" && M.stageOf(db, a).cat !== "won" && match(this.appTitle(a) + " " + a.role)).sort(recent2).slice(0, 10).forEach((a) => I(this.appTitle(a), () => this.mut(() => {
            const i = r.focus.indexOf(a.id);
            i < 0 ? r.focus.push(a.id) : r.focus.splice(i, 1);
          }), { on: r.focus.includes(a.id), sub: a.role, icon: "briefcase", keep: true }));
          return it;
        }
        case "tmpl-metric": {
          const sel = this.state.tSel;
          const R = db.routineDraft || db.routine;
          const b = sel && R[sel.d][sel.i];
          if (!b) return it;
          const upd = (fn) => this.mut(() => {
            if (!db.routineDraft) db.routineDraft = structuredClone(db.routine);
            fn(db.routineDraft[sel.d][sel.i]);
          });
          I("No target", () => upd((z) => z.target = null), { on: !b.target });
          Object.entries(M.METRICS).forEach(([k, l]) => I(cap2(l), () => upd((z) => z.target = { metric: k, n: z.target && z.target.n || 3 }), { on: !!(b.target && b.target.metric === k), sub: "auto-counted" }));
          return it;
        }
        case "bulk-stage": {
          const ids = (this.state.rowSel || {})[p.ctx] || [];
          db.stages.forEach((st) => I(st.name, () => {
            this.withUndo(`Moved ${ids.length} to ${st.name}`, () => ids.forEach((id) => {
              const a = this.app(id);
              if (a) a.stageId = st.id;
            }));
          }, {}));
          return it;
        }
        case "bulk-tag": {
          const ids = (this.state.rowSel || {})[p.ctx] || [];
          const type = ENT_TYPE[p.ctx];
          db.tags.filter(match).forEach((t) => I(t, () => this.withUndo(`Tagged ${ids.length} \u201C${t}\u201D`, () => ids.forEach((id) => {
            const r = this.rec(type, id);
            if (r) {
              r.tags = r.tags || [];
              if (!r.tags.includes(t)) r.tags.push(t);
            }
          })), { icon: "tag" }));
          return it;
        }
        case "widget-cfg": {
          const w = db.dash.find((x) => x.id === p.id);
          if (!w) return it;
          const set = (k, v) => this.mut(() => w.cfg[k] = v);
          if (w.type === "kpi") {
            H("Metric");
            Object.entries(KPI).forEach(([k, l]) => I(l, () => set("metric", k), { on: w.cfg.metric === k, keep: true }));
          }
          if (w.type === "chart") {
            H("Metric");
            Object.entries(CHART).forEach(([k, l]) => I(l, () => set("metric", k), { on: w.cfg.metric === k, keep: true }));
            H("Style");
            [["bar", "Bars"], ["line", "Line"]].forEach(([k, l]) => I(l, () => set("kind", k), { on: (w.cfg.kind || "bar") === k, keep: true }));
            H("Range");
            [[4, "4 weeks"], [7, "7 weeks"], [12, "12 weeks"]].forEach(([k, l]) => I(l, () => set("weeks", k), { on: (w.cfg.weeks || 7) === k, keep: true }));
          }
          if (w.type === "view") [["apps", "Applications"], ["contacts", "Contacts"], ["orgs", "Organizations"], ["docs", "Docs"]].forEach(([e, l]) => {
            H(l);
            this.views(e).forEach((V) => I(V.label, () => this.mut(() => {
              w.cfg.ent = e;
              w.cfg.view = V.id;
            }), { on: w.cfg.ent === e && w.cfg.view === V.id, keep: true }));
          });
          return it;
        }
      }
      return null;
    }
  };
  function install3(cmp2) {
    Object.keys(methods3).forEach((k) => {
      cmp2[k] = methods3[k].bind(cmp2);
    });
    const origMut = cmp2.mut;
    cmp2.mut = (fn, t) => {
      origMut(fn, t);
      cmp2.saveSoon();
    };
    const origPop = cmp2.buildPop;
    cmp2.buildPop = (p) => cmp2.buildPop2(p) || origPop(p);
    const origAfter = cmp2.afterLoad;
    cmp2.afterLoad = () => {
      origAfter();
      const st = cmp2.state.db.settings || {};
      cmp2.setTheme(st.theme || cmp2.state.theme);
      if (st.landing && st.landing !== "dashboard" && cmp2.props.screen === "dashboard" && cmp2.state.screen === "dashboard") cmp2.setState({ screen: st.landing });
      if (st.calView) cmp2.setState({ plannerMode: st.calView });
    };
    const RANK = { due: 0, me: 1, quiet: 2, scheduled: 3, them: 4, none: 5, closed: 6 };
    const origEnt = cmp2.ent;
    cmp2.ent = (name) => {
      const E = origEnt(name);
      if (name === "apps") {
        E.sorts = { relevance: { label: "Relevance", v: (a) => {
          const w = cmp2.wA(a);
          return RANK[w.state] * 1e5 + (w.days == null ? 9e4 : w.days);
        } }, ...E.sorts, created: { label: "Date added", v: (a) => -+(a.appliedOn || a.created || "0").replace(/-/g, "") } };
        E.defSort = "relevance";
      }
      if (name === "contacts") {
        E.sorts = { relevance: { label: "Relevance", v: (c) => {
          const w = cmp2.wC(c);
          return RANK[w.state] * 1e5 + (w.days == null ? 9e4 : w.days);
        } }, ...E.sorts };
        E.defSort = "relevance";
      }
      if (name === "orgs") {
        E.sorts = { ...E.sorts, recent: { label: "Most recent application", v: (o) => -Math.max(0, ...cmp2.state.db.apps.filter((a) => a.orgId === o.id).map((a) => +(a.appliedOn || a.created || "0").replace(/-/g, ""))) } };
      }
      const fs = ((cmp2.state.db.fields || {})[name] || []).filter((f) => f.table);
      if (fs.length && E.cols) {
        E.cols = E.cols.concat(fs.map((f) => [f.label, "minmax(110px,1fr)", null]));
        const oc = E.cells;
        E.cells = (r) => oc(r).concat(fs.map((f) => ({ t: cmp2.fmtCf(f, (r.cf || {})[f.id]), fw: 400, color: "var(--muted)", dot: false, dotBg: "", dotBd: "", tags: [] })));
        E.minExtra = fs.length * 120;
      }
      return E;
    };
    const origColl = cmp2.collection;
    cmp2.collection = (ctx) => {
      const vm = origColl(ctx);
      const ent = ctx === "pipeline" ? "apps" : ctx, type = ENT_TYPE[ctx];
      const views = cmp2.views(ctx);
      vm.views = vm.views.map((v, i) => ({ ...v, hasMenu: !!(views[i] && views[i].custom), menu: ST((e) => {
        cmp2.openPop(e, { kind: "view-menu", ctx, vid: views[i].id, search: true, ph: "Rename view", w: 260 });
        cmp2.setState((st) => ({ pop: { ...st.pop, q: views[i].label } }));
      }) }));
      const ids = [];
      const sel = (cmp2.state.rowSel || {})[ctx] || [];
      if (vm.groups) {
        vm.groups.forEach((g) => g.rows.forEach((r) => {
          ids.push(r.id);
          const on = sel.includes(r.id);
          Object.assign(r, cbx(on), { rowBg: on ? "var(--accent-bg)" : "transparent", toggleSel: ST(() => cmp2.toggleRow(ctx, r.id)), del: ST(() => cmp2.askDelete(type, r.id)) });
          r.cells.forEach((c) => {
            c.tags = (c.tags || []).map((t) => typeof t === "string" ? ent === "projects" ? { t, bg: "var(--chip)", fg: "var(--muted)" } : cmp2.tagObj(t) : t);
          });
        }));
        vm.gridCols = "28px " + vm.gridCols + " 32px";
        vm.minW = (vm.minW || 1e3) + 60 + (cmp2.ent(ent).minExtra || 0);
      }
      const live = sel.filter((x) => ids.includes(x));
      const all = ids.length > 0 && live.length === ids.length;
      Object.assign(vm, { allCbBg: all ? "var(--accent)" : "transparent", allCbBd: all || live.length ? "var(--accent)" : "var(--rule-strong)", allOn: all, someOn: live.length > 0 && !all, toggleAll: () => cmp2.setRows(ctx, all ? [] : ids) });
      vm.bulk = { show: live.length > 0, n: `${live.length} selected`, del: () => cmp2.bulkDelete(ctx), canStage: ent === "apps", stagePop: (e) => cmp2.openPop(e, { kind: "bulk-stage", ctx, w: 200 }), tagPop: (e) => cmp2.openPop(e, { kind: "bulk-tag", ctx, search: true, ph: "Add tag", w: 220 }), clear: () => cmp2.setRows(ctx, []) };
      vm.isDocs = ent === "docs";
      vm.upload = (e) => cmp2.uploadNewDoc(e);
      return vm;
    };
    const origBuild = cmp2.buildVals;
    cmp2.buildVals = () => {
      const v = origBuild();
      const s = cmp2.state, db = s.db, M = cmp2.M, scr = s.screen, wide = s.w >= 1e3;
      const navAct = { dashboard: "dashboard", plan: "plan", planner: "calendar", pipeline: "pipeline", stats: "stats", app: "apps", contact: "contacts", org: "orgs", doc: "docs", project: "projects", settings: "settings", schema: "schema" };
      const cur = scr === "list" ? s.entity : navAct[scr];
      const NI = (key, label, icon, kbd, go, count) => {
        const on = cur === key;
        return { label, icon, tip: kbd ? `${label}  (${kbd})` : label, go, count: count ? String(count) : "", bg: on ? "var(--hover2)" : "transparent", color: on ? "var(--text)" : "var(--muted)", fw: on ? 600 : 500, ic: on ? "var(--accent)" : "currentColor" };
      };
      const waitN = v.navGroups[0].items[0].count;
      const goals = ((db.weeks || {})[M.WEEK0] || { goals: [] }).goals;
      const openGoals = goals.filter((g) => !g.done).length;
      v.navGroups = [
        { label: "Workspace", items: [
          NI("dashboard", "Dashboard", "layout-dashboard", "D", () => cmp2.go("dashboard"), waitN),
          NI("plan", "Planner", "list-checks", "E", () => cmp2.go("plan"), openGoals),
          NI("calendar", "Calendar", "calendar-range", "W", () => cmp2.go("planner")),
          NI("pipeline", "Pipeline", "kanban", "P", () => cmp2.go("pipeline")),
          NI("docs", "Docs", "file-text", "F", () => cmp2.go("list", { entity: "docs" })),
          NI("stats", "Stats", "trending-up", "S", () => cmp2.go("stats"))
        ] },
        v.navGroups[1]
      ];
      v.navGroups[1].items.forEach((it) => {
        const k = { Organizations: "orgs", Contacts: "contacts", Applications: "apps", Projects: "projects" }[it.label];
        const on = cur === k;
        Object.assign(it, { bg: on ? "var(--hover2)" : "transparent", color: on ? "var(--text)" : "var(--muted)", fw: on ? 600 : 500, ic: on ? "var(--accent)" : "currentColor" });
      });
      v.navBottom = [NI("schema", "Fields & lists", "sliders-horizontal", "", () => cmp2.go("schema")), NI("settings", "Settings", "settings", ",", () => cmp2.go("settings", { setSec: s.setSec || "profile" }))];
      const u = db.user;
      v.user = { name: u.name, title: u.title, initials: initials(u.name), hasAvatar: !!u.avatar, avatar: u.avatar || "", noAvatar: !u.avatar, open: () => cmp2.go("settings", { setSec: "profile" }) };
      v.toggleTheme = ST(() => cmp2.setTheme(s.theme === "dark" ? "light" : "dark"));
      v.hasUndo = !!(s.toast && cmp2._undo);
      v.undo = () => cmp2._undo && cmp2._undo();
      v.isPlan = scr === "plan";
      v.isSettings = scr === "settings";
      v.isSchema = scr === "schema";
      if (scr === "planner") v.title = "Calendar";
      if (v.isPlan) v.title = "Planner";
      if (v.isSettings) v.title = "Settings";
      if (v.isSchema) v.title = "Fields & lists";
      v.dashCtl = { show: false };
      v.calRoutine = scr === "planner" ? () => cmp2.go("plan", { planTab: "routine" }) : null;
      v.isCalendar = scr === "planner";
      if (v.isDash) {
        v.DW = cmp2.dashVm2();
        const e = v.DW.edit;
        Object.assign(v.DW, { show: true, editLabel: e ? "Done" : "Customize", editIcon: e ? "check" : "pencil", editBg: e ? "var(--accent)" : "var(--surface)", editFg: e ? "var(--on-accent)" : "var(--text)", editBd: e ? "transparent" : "var(--rule)" });
        v.DW.widgets.forEach((w) => {
          w.notNote = !w.isNote;
          w.notEdit = !w.edit;
        });
      }
      if (v.isPlan) {
        v.PL = cmp2.planVm2();
        v.PL.goRoutine = () => cmp2.setState({ planTab: "routine" });
        v.PL.noSel = !v.PL.hasSel;
      }
      if (v.isSettings) v.ST = cmp2.settingsVm();
      if (v.isSchema) v.SC = cmp2.schemaVm();
      const detail = { app: v.isApp, contact: v.isContact, org: v.isOrg, doc: v.isDoc, project: v.isProject }[scr];
      v.recMenu = detail ? (e) => cmp2.openPop(e, { kind: "rec-menu", type: scr, id: s.recId, w: 230 }) : null;
      v.hasRecMenu = !!detail;
      if (v.isApp) {
        const a = cmp2.app(s.recId);
        v.A.cf = cmp2.cfVm("apps", a);
        v.A.tags = cmp2.tagsOf(a);
        v.A.del = () => cmp2.askDelete("app", a.id);
        v.A.docs = a.docs.map((x) => {
          const d = M.byId(db.docs, x.doc);
          if (!d) return null;
          const ver = d.versions.find((z) => z.v === x.v) || {};
          return { name: d.name, v: "v" + x.v, kind: d.kind, hasFile: !!ver.file, go: () => cmp2.open("doc", d.id) };
        }).filter(Boolean);
      }
      if (v.isContact) {
        const c = cmp2.con(s.recId);
        v.C.cf = cmp2.cfVm("contacts", c);
        v.C.tags = cmp2.tagsOf(c);
      }
      if (v.isOrg) {
        const o = cmp2.org(s.recId);
        v.O.cf = cmp2.cfVm("orgs", o);
        v.O.tags = cmp2.tagsOf(o);
      }
      if (v.isProject) {
        const p = M.byId(db.projects, s.recId);
        v.Pj.cf = cmp2.cfVm("projects", p);
      }
      if (v.isDoc) {
        const d = M.byId(db.docs, s.recId);
        const pinnedOf = (ver) => db.apps.filter((a) => a.cv && a.cv.doc === d.id && a.cv.v === ver.v || a.docs.some((x) => x.doc === d.id && x.v === ver.v));
        v.Dd.versions = d.versions.slice().reverse().map((ver) => {
          const pinned = pinnedOf(ver);
          const r = pinned.filter((a) => M.responded(db, a)).length;
          return {
            v: "v" + ver.v,
            date: M.fmtD(ver.date),
            note: ver.note || "",
            onNote: (e) => {
              const x = e.target.value;
              cmp2.mut(() => ver.note = x);
            },
            n: String(pinned.length),
            latest: ver.v === d.versions.length,
            rate: d.kind === "CV" && pinned.length ? `${Math.round(100 * r / pinned.length)}%` : "\u2014",
            bar: d.kind === "CV" && pinned.length ? Math.round(100 * r / pinned.length) + "%" : "0%",
            pinned: pinned.map((a) => ({ label: cmp2.appTitle(a), go: () => cmp2.open("app", a.id) })),
            file: cmp2.fileVm(ver.file),
            upload: (e) => cmp2.attachFile(e, d, ver),
            removeFile: () => cmp2.withUndo(`Removed ${ver.file ? ver.file.name : "file"}`, () => {
              ver.file = null;
            }),
            canDel: d.versions.length > 1,
            del: () => cmp2.withUndo(`v${ver.v} deleted`, () => {
              rm(d.versions, (x) => x === ver);
              db.apps.forEach((a) => {
                if (a.cv && a.cv.doc === d.id && a.cv.v === ver.v) a.cv = null;
                rm(a.docs, (x) => x.doc === d.id && x.v === ver.v);
              });
            })
          };
        });
        const L = d.versions[d.versions.length - 1];
        v.Dd.latestFile = cmp2.fileVm(L.file);
        v.Dd.latestV = "v" + L.v;
        v.Dd.kindPop = (e) => cmp2.openPop(e, { kind: "doc-kind", id: d.id, w: 200 });
        v.Dd.newFromFile = (e) => cmp2.newVersionFromFile(e, d);
        v.Dd.noLatestFile = !L.file;
        v.Dd.attachLatest = (e) => cmp2.attachFile(e, d, L);
        v.Dd.versions.forEach((x) => {
          x.noFile = !x.file.has;
        });
        v.Dd.cf = cmp2.cfVm("docs", d);
        v.Dd.isDefault = db.user.defaultCv === d.id;
        v.Dd.canDefault = d.kind === "CV" && db.user.defaultCv !== d.id;
        v.Dd.makeDefault = () => cmp2.mut(() => db.user.defaultCv = d.id, "Set as your default CV");
      }
      if (s.confirm) v.confirm = { ...s.confirm, yes: () => {
        const r = s.confirm.run;
        cmp2.setState({ confirm: null });
        r();
      }, no: () => cmp2.setState({ confirm: null }) };
      v.hasConfirm = !!s.confirm;
      if (s.gallery) v.gallery = { items: cmp2.galleryVm(), close: () => cmp2.setState({ gallery: false }) };
      v.hasGallery = !!s.gallery;
      v.popItems = (v.popItems || []).map((x) => ({ ...x, color: x.danger ? "var(--danger)" : x.color, hasSwatch: !!x.swatch, swatch: x.swatch || "" }));
      return v;
    };
  }

  // ../export/source/src/jt-m3.js
  var jt_m3_exports = {};
  __export(jt_m3_exports, {
    install: () => install4
  });
  var SEG_ON2 = { bg: "var(--seg)", color: "var(--seg-fg)" };
  var SEG_OFF2 = { bg: "transparent", color: "var(--muted)" };
  var seg2 = (on) => on ? SEG_ON2 : SEG_OFF2;
  var sw2 = (on) => ({ swBg: on ? "var(--accent)" : "var(--rule-strong)", swX: on ? "14px" : "2px", on });
  var ENT_TYPE2 = { pipeline: "app", apps: "app", contacts: "contact", orgs: "org", docs: "doc", projects: "project" };
  var PROV = [["google", "Google Calendar", "OAuth \xB7 two-way"], ["outlook", "Outlook / Microsoft 365", "OAuth \xB7 two-way"], ["apple", "Apple iCloud", "CalDAV \xB7 app-specific password"]];
  var methods4 = {
    dayOrder() {
      return (this.state.db.settings || {}).weekStart === "sun" ? [6, 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6];
    },
    setWeekStartPref(sun) {
      const db = this.state.db, M = this.M;
      const cur = db.settings.weekStart === "sun";
      if (cur === sun) return;
      const shift = sun ? -1 : 1;
      const W = {};
      Object.entries(db.weeks || {}).forEach(([k, w]) => {
        W[M.addDays(k, shift)] = w;
      });
      db.weeks = W;
      db.settings.weekStart = sun ? "sun" : "mon";
      M.setWeekStart(sun);
      this.mut(() => this.ensureWeek(M.WEEK0), `Weeks now start on ${sun ? "Sunday" : "Monday"}`);
      this.setState({ weekStart: M.WEEK0, planWeek: M.WEEK0 });
    },
    initV3() {
      const db = this.state.db, M = this.M;
      if (!this._wsInit) {
        this._wsInit = true;
        const sun = (db.settings || {}).weekStart === "sun";
        M.setWeekStart(sun);
        if (this.state.weekStart !== M.WEEK0) setTimeout(() => this.setState({ weekStart: M.WEEK0 }), 0);
      }
      db.sync = db.sync || { google: { connected: true, email: db.user.email || "you@example.com", cal: "Job search", push: { interviews: true, blocks: false }, pull: true, last: "11:32" }, outlook: { connected: false }, apple: { connected: false } };
      db.extEvents = db.extEvents || [{ date: "2026-11-10", s: "19:00", e: "21:00", title: "Dinner" }, { date: "2026-11-11", s: "17:30", e: "18:30", title: "Dentist" }, { date: "2026-11-12", s: "08:00", e: "08:45", title: "Gym" }, { date: "2026-11-13", s: "12:00", e: "13:00", title: "Lunch with Ravi" }, { date: "2026-11-14", s: "11:00", e: "14:00", title: "Busy" }];
      db.notif = db.notif || { read: {}, dismissed: {} };
    },
    // ================= archive =================
    setArchived(type, ids, on) {
      const n = ids.length;
      const one = n === 1 ? `\u201C${this.recName(type, ids[0])}\u201D` : `${n} records`;
      this.withUndo(on ? `Archived ${one}` : `Restored ${one}`, () => ids.forEach((id) => {
        const r = this.rec(type, id);
        if (r) r.archived = on ? this.M.TODAY : null;
      }));
    },
    closedOn(a) {
      const M = this.M, db = this.state.db;
      const l = M.lastInter(db, (i) => i.appId === a.id);
      const st = a.steps.map((s) => s.date).filter(Boolean).sort().pop();
      return [l && l.date, st].filter(Boolean).sort().pop() || a.appliedOn || a.created;
    },
    archiveVm() {
      const s = this.state, db = this.state.db, M = this.M;
      const tab = s.arcTab || "apps", f = s.arcF || "finished";
      const finished = (a) => ["won", "lost"].includes(M.stageOf(db, a).cat) || !!a.archived;
      const counts = { apps: db.apps.filter(finished).length, contacts: db.contacts.filter((r) => r.archived).length, orgs: db.orgs.filter((r) => r.archived).length, docs: db.docs.filter((r) => r.archived).length, projects: db.projects.filter((r) => r.archived).length };
      const v = { tabs: [["apps", "Finished applications"], ["contacts", "Contacts"], ["orgs", "Organizations"], ["docs", "Docs"], ["projects", "Projects"]].map(([k, l]) => ({ label: `${l} ${counts[k]}`, ...seg2(tab === k), go: () => this.setState({ arcTab: k }) })), isApps: tab === "apps", isOther: tab !== "apps" };
      if (v.isApps) {
        const all = db.apps.filter(finished);
        const pred = { finished: () => true, won: (a) => M.stageOf(db, a).cat === "won", lost: (a) => M.stageOf(db, a).cat === "lost", archived: (a) => !!a.archived, open: (a) => !["won", "lost"].includes(M.stageOf(db, a).cat) }[f];
        v.filters = [["finished", "All", all.length], ["won", "Accepted", all.filter((a) => M.stageOf(db, a).cat === "won").length], ["lost", "Rejected & closed", all.filter((a) => M.stageOf(db, a).cat === "lost").length], ["archived", "Archived", all.filter((a) => a.archived).length], ["open", "Archived while open", all.filter((a) => !["won", "lost"].includes(M.stageOf(db, a).cat)).length]].map(([k, l, n]) => ({ label: `${l} ${n}`, ...seg2(f === k), go: () => this.setState({ arcF: k }) }));
        const days = all.map((a) => a.appliedOn ? M.between(a.appliedOn, this.closedOn(a)) : null).filter((x) => x != null && x >= 0).sort((x, y) => x - y);
        const iv = all.filter((a) => a.steps.some((x) => x.status === "done")).length;
        v.kpis = [
          { label: "Finished", value: String(all.length), sub: "closed, rejected, accepted or archived" },
          { label: "Reached an interview", value: all.length ? Math.round(100 * iv / all.length) + "%" : "\u2013", sub: `${iv} of ${all.length}` },
          { label: "Median time to outcome", value: days.length ? days[Math.floor(days.length / 2)] + "d" : "\u2013", sub: "applied \u2192 last activity" },
          { label: "Archived", value: String(all.filter((a) => a.archived).length), sub: "hidden from lists and dashboards" }
        ];
        const rows = all.filter(pred).sort((x, y) => this.closedOn(y).localeCompare(this.closedOn(x)));
        v.rows = rows.map((a) => {
          const st = M.stageOf(db, a), cv = this.catv(st.cat);
          const done = a.steps.filter((x) => x.status === "done");
          const last = M.lastInter(db, (i) => i.appId === a.id);
          const c = this.closedOn(a);
          return {
            title: this.appTitle(a),
            sub: a.role,
            stage: st.name,
            dotBg: cv[0],
            dotBd: cv[1],
            badgeBg: st.cat === "won" ? "var(--accent-bg)" : "var(--chip)",
            badgeFg: st.cat === "won" ? "var(--accent-ink)" : "var(--muted)",
            dates: a.appliedOn ? `${M.fmtD(a.appliedOn)} \u2192 ${M.fmtD(c)}` : `Ended ${M.fmtD(c)}`,
            dur: a.appliedOn ? `${M.between(a.appliedOn, c)}d` : "",
            steps: done.length ? `${done.length} step${done.length === 1 ? "" : "s"} \xB7 furthest: ${done[done.length - 1].kind}` : "No interviews",
            last: last ? last.summary : "",
            isArch: !!a.archived,
            archLabel: a.archived ? "Restore" : "Archive",
            archIcon: a.archived ? "archive-restore" : "archive",
            toggle: ST(() => this.setArchived("app", [a.id], !a.archived)),
            open: () => this.open("app", a.id)
          };
        });
        v.none = v.rows.length === 0;
        const unarch = all.filter((a) => !a.archived && ["won", "lost"].includes(M.stageOf(db, a).cat));
        v.canArchAll = unarch.length > 0;
        v.archAllLabel = `Archive ${unarch.length} finished`;
        v.archAll = () => this.setArchived("app", unarch.map((a) => a.id), true);
      } else {
        const type = ENT_TYPE2[tab];
        const L = { contacts: db.contacts, orgs: db.orgs, docs: db.docs, projects: db.projects }[tab].filter((r) => r.archived);
        v.rows = L.map((r) => ({
          title: r.name,
          sub: type === "contact" ? r.role : type === "org" ? r.kind : type === "doc" ? r.kind : r.desc || "",
          when: `Archived ${M.fmtD(r.archived)}`,
          restore: ST(() => this.setArchived(type, [r.id], false)),
          del: ST(() => this.askDelete(type, r.id)),
          open: () => this.open(type, r.id)
        }));
        v.none = v.rows.length === 0;
      }
      return v;
    },
    // ================= notifications =================
    notifs() {
      const db = this.state.db, M = this.M, T = M.TODAY;
      const R = (db.settings || {}).remind || {};
      const out = [];
      const add = (id, o) => {
        if (!db.notif.dismissed[id]) out.push({ id, ...o });
      };
      const D = this.dashVm();
      if (R.digest) add("digest:" + T, { icon: "sun", kind: "Digest", title: "Your morning digest", sub: `${D.waitingMe.length} replies owed \xB7 ${D.follow.filter((f) => f.overdue).length} follow-ups due \xB7 ${D.upcoming.filter((u) => u.rel === "Today").length} interview today`, when: `Today ${R.digestTime}`, key: `${T} ${R.digestTime}`, go: () => this.go("dashboard") });
      if (R.interviews) db.apps.forEach((a) => a.steps.forEach((st) => {
        if (st.date && st.status !== "done" && st.date >= T && st.date <= M.addDays(T, 1))
          add("iv:" + st.id, { icon: "calendar-check", kind: "Interview", title: `${st.kind} \xB7 ${this.appTitle(a)}`, sub: st.time ? `${M.rel(st.date)} at ${st.time} \xB7 ${st.dur} min` : `Due ${M.rel(st.date).toLowerCase()}`, when: M.rel(st.date), key: `${T} 07:00`, go: () => this.open("app", a.id) });
      }));
      if (R.followups) {
        D.follow.filter((f) => f.overdue).forEach((f) => add(`fu:${f.r.id}:${f.r.followUp}`, { icon: "bell", kind: "Follow-up", title: `Follow up with ${f.title}`, sub: f.age === "Today" ? "Due today" : f.age, when: "Today", key: `${T} 08:00`, go: f.open }));
        D.quiet.forEach((q) => add(`q:${q.title}:${q.days}`, { icon: "alarm-clock", kind: "Quiet", title: `${q.title} has gone quiet`, sub: `No reply in ${q.days} days \u2014 nudge or let it go`, when: "Today", key: `${T} 08:00`, go: q.open }));
      }
      D.waitingMe.forEach((r) => add(`me:${r.title}:${r.days}`, { icon: "reply", kind: "Reply", title: `${r.title} \u2014 your move`, sub: r.note, when: r.days === 0 ? "Today" : `${r.days}d ago`, key: `${M.addDays(T, -r.days)} 12:00`, go: r.open }));
      if (R.weekly) add("wk:" + M.WEEK0, { icon: "list-checks", kind: "Planning", title: "Plan your week", sub: "Review last week and set this week\u2019s goals", when: "Mon 08:30", key: `${M.WEEK0} 08:30`, go: () => this.go("plan") });
      return out.sort((x, y) => y.key.localeCompare(x.key));
    },
    inboxVm() {
      const db = this.state.db;
      const all = this.notifs();
      const unread = all.filter((n) => !db.notif.read[n.id]);
      const tab = this.state.inboxTab || "all";
      const mark = (ids, on) => {
        ids.forEach((id) => {
          if (on) db.notif.read[id] = 1;
          else delete db.notif.read[id];
        });
        this.mut(() => {
        });
      };
      const list = tab === "unread" ? unread : all;
      return {
        unreadN: unread.length ? String(unread.length) : "",
        hasUnread: unread.length > 0,
        tabs: [["all", `All ${all.length}`], ["unread", `Unread ${unread.length}`]].map(([k, l]) => ({ label: l, ...seg2(tab === k), go: () => this.setState({ inboxTab: k }) })),
        items: list.map((n) => {
          const r = !!db.notif.read[n.id];
          return {
            ...n,
            unread: !r,
            fw: r ? 400 : 600,
            bg: r ? "transparent" : "var(--accent-bg)",
            open: () => {
              db.notif.read[n.id] = 1;
              this.mut(() => {
              });
              this.setState({ inbox: false });
              n.go();
            },
            toggleRead: ST(() => mark([n.id], r ? false : true)),
            readTip: r ? "Mark as unread" : "Mark as read",
            dismiss: ST(() => this.mut(() => {
              db.notif.dismissed[n.id] = 1;
            }))
          };
        }),
        none: list.length === 0,
        markAll: () => mark(all.map((n) => n.id), true),
        settings: () => {
          this.setState({ inbox: false });
          this.go("settings", { setSec: "remind" });
        },
        close: () => this.setState({ inbox: false })
      };
    },
    // ================= calendar sync =================
    syncVm() {
      const db = this.state.db;
      const S = db.sync;
      return {
        providers: PROV.map(([k, name, how]) => {
          const p = S[k];
          const on = !!p.connected;
          const tg = (path, label) => {
            const [a, b] = path.split(".");
            const val = b ? p[a] && p[a][b] : p[a];
            return { label, ...sw2(!!val), toggle: () => this.mut(() => {
              if (b) {
                p[a] = p[a] || {};
                p[a][b] = !val;
              } else p[a] = !val;
            }) };
          };
          return {
            key: k,
            name,
            how,
            connected: on,
            notConnected: !on,
            email: p.email || "",
            cal: p.cal || "Job search",
            last: p.last ? `Last synced today ${p.last}` : "",
            connect: () => this.mut(() => {
              Object.assign(p, { connected: true, email: db.user.email || "you@example.com", cal: "Job search", push: { interviews: true, blocks: false }, pull: true, last: (/* @__PURE__ */ new Date()).toTimeString().slice(0, 5) });
            }, `${name} connected`),
            disconnect: () => this.ask(`Disconnect ${name}?`, "Events JobTracker added to that calendar stay there; busy times from it stop showing in your Calendar.", "Disconnect", () => this.withUndo(`${name} disconnected`, () => {
              S[k] = { connected: false };
            })),
            syncNow: () => this.mut(() => {
              p.last = (/* @__PURE__ */ new Date()).toTimeString().slice(0, 5);
            }, `${name} synced`),
            toggles: [tg("push.interviews", "Add interview steps to this calendar"), tg("push.blocks", "Add Calendar blocks (outreach, prep\u2026)"), tg("pull", "Show busy times from this calendar")]
          };
        }),
        ics: () => this.exportIcs(),
        copyLink: () => {
          try {
            navigator.clipboard.writeText("webcal://jobtracker.app/feed/sam-okafor-7f3k2.ics");
            this.toast("Subscribe link copied");
          } catch (e) {
            this.toast("Couldn\u2019t copy \u2014 select the link instead");
          }
        },
        feed: "webcal://jobtracker.app/feed/sam-okafor-7f3k2.ics"
      };
    },
    exportIcs() {
      const db = this.state.db, M = this.M;
      const end = M.addDays(M.TODAY, 28);
      const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//JobTracker//EN", "CALSCALE:GREGORIAN"];
      const dt = (d, m) => d.replace(/-/g, "") + "T" + String(Math.floor(m / 60)).padStart(2, "0") + String(m % 60).padStart(2, "0") + "00";
      const esc = (t) => String(t).replace(/[\\,;]/g, (x) => "\\" + x).replace(/\n/g, "\\n");
      let n = 0;
      db.apps.forEach((a2) => a2.steps.forEach((st) => {
        if (st.date && st.date >= M.TODAY && st.date <= end) {
          n++;
          const s0 = st.time ? M.toMin(st.time) : null;
          L.push("BEGIN:VEVENT", `UID:${st.id}@jobtracker`, s0 != null ? `DTSTART:${dt(st.date, s0)}` : `DTSTART;VALUE=DATE:${st.date.replace(/-/g, "")}`, s0 != null ? `DTEND:${dt(st.date, s0 + (st.dur || 60))}` : "", `SUMMARY:${esc(st.kind + " \xB7 " + this.appTitle(a2))}`, `DESCRIPTION:${esc(a2.role)}`, "END:VEVENT");
        }
      }));
      db.blocks.forEach((b) => {
        if (b.date >= M.TODAY && b.date <= end) {
          n++;
          L.push("BEGIN:VEVENT", `UID:${b.id}@jobtracker`, `DTSTART:${dt(b.date, b.start)}`, `DTEND:${dt(b.date, b.end)}`, `SUMMARY:${esc(b.focus)}`, "END:VEVENT");
        }
      });
      L.push("END:VCALENDAR");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([L.filter(Boolean).join("\r\n")], { type: "text/calendar" }));
      a.download = "jobtracker.ics";
      document.body.appendChild(a);
      a.click();
      a.remove();
      this.toast(`Exported ${n} events for the next 4 weeks`);
    }
  };
  function install4(cmp2) {
    Object.keys(methods4).forEach((k) => {
      cmp2[k] = methods4[k].bind(cmp2);
    });
    const origGo = cmp2.go;
    cmp2.go = (sc, ex) => {
      cmp2.setState({ inbox: false, more: false });
      origGo(sc, ex);
    };
    const origKey = cmp2.onKey;
    cmp2.onKey = (e) => {
      if (e.key === "Escape" && (cmp2.state.inbox || cmp2.state.more) && !cmp2.state.pop) {
        cmp2.setState({ inbox: false, more: false });
        return;
      }
      origKey(e);
    };
    const origAfter = cmp2.afterLoad;
    cmp2.afterLoad = () => {
      cmp2.initV3();
      origAfter();
    };
    const origEnt = cmp2.ent;
    cmp2.ent = (name) => {
      const E = origEnt(name);
      const show = !!(cmp2.state.showArch || {})[name];
      E.items = E.items.filter((r) => show ? !!r.archived : !r.archived);
      return E;
    };
    const origDash = cmp2.dashVm;
    cmp2.dashVm = () => {
      const db = cmp2.state.db;
      const keep = { apps: db.apps, contacts: db.contacts };
      db.apps = db.apps.filter((a) => !a.archived);
      db.contacts = db.contacts.filter((c) => !c.archived);
      try {
        return origDash();
      } finally {
        db.apps = keep.apps;
        db.contacts = keep.contacts;
      }
    };
    const origColl = cmp2.collection;
    cmp2.collection = (ctx) => {
      const vm = origColl(ctx);
      const ent = ctx === "pipeline" ? "apps" : ctx, type = ENT_TYPE2[ctx];
      const db = cmp2.state.db;
      const list = { apps: db.apps, contacts: db.contacts, orgs: db.orgs, docs: db.docs, projects: db.projects }[ent];
      const n = list.filter((r) => r.archived).length;
      const on = !!(cmp2.state.showArch || {})[ent];
      vm.arch = { label: on ? `Showing archived \xB7 ${n}` : `Archived ${n}`, has: n > 0 || on, bg: on ? "var(--accent-bg)" : "transparent", fg: on ? "var(--accent-ink)" : "var(--muted)", toggle: () => cmp2.setState((s) => ({ showArch: { ...s.showArch, [ent]: !on }, rowSel: {} })) };
      vm.bulk.archive = () => {
        const ids = (cmp2.state.rowSel || {})[ctx] || [];
        cmp2.setArchived(type, ids, !on);
        cmp2.setRows(ctx, []);
      };
      vm.bulk.archLabel = on ? "Restore" : "Archive";
      if (vm.groups) vm.groups.forEach((g) => g.rows.forEach((r) => {
        r.c0 = (r.cells[0] || {}).t || "";
        r.c1 = (r.cells[1] || {}).t || "";
        r.c2 = (r.cells[2] || {}).t || "";
        r.c3 = (r.cells[3] || {}).t || "";
      }));
      return vm;
    };
    const origPop = cmp2.buildPop;
    cmp2.buildPop = (p) => {
      const it = origPop(p);
      if (p.kind === "rec-menu") {
        const r = cmp2.rec(p.type, p.id);
        if (r) {
          const i = it.findIndex((x) => x.danger);
          it.splice(i < 0 ? it.length : i, 0, { item: true, label: r.archived ? "Restore from archive" : "Archive", icon: r.archived ? "archive-restore" : "archive", act: () => cmp2.setArchived(p.type, [p.id], !r.archived) });
        }
      }
      return it;
    };
    const origSet = cmp2.settingsVm;
    cmp2.settingsVm = () => {
      const v = origSet();
      const sec = cmp2.state.setSec || "profile";
      if (v.isCal) {
        const sun = cmp2.state.db.settings.weekStart === "sun";
        v.weekStarts = [["Sunday", true], ["Monday", false]].map(([l, x]) => ({ label: l, ...seg2(sun === x), go: () => cmp2.setWeekStartPref(x) }));
      }
      v.secs.splice(3, 0, { label: "Calendar sync", icon: "refresh-cw", ...seg2(sec === "sync"), go: () => cmp2.setState({ setSec: "sync" }) });
      v.isSync = sec === "sync";
      if (v.isSync) v.SY = cmp2.syncVm();
      return v;
    };
    const origBuild = cmp2.buildVals;
    cmp2.buildVals = () => {
      cmp2.initV3();
      const v = origBuild();
      const s = cmp2.state, db = s.db, M = cmp2.M, scr = s.screen;
      v.isMobile = s.w < 720;
      if (v.isMobile && v.P && v.P.isDay) v.P.hasPanel = false;
      const on = scr === "archive";
      v.navGroups[1].items.push({ label: "Archive", icon: "archive", tip: "Archive", go: () => cmp2.go("archive"), count: "", bg: on ? "var(--hover2)" : "transparent", color: on ? "var(--text)" : "var(--muted)", fw: on ? 600 : 500, ic: on ? "var(--accent)" : "currentColor" });
      v.isArchive = on;
      if (on) {
        v.title = "Archive";
        v.AR = cmp2.archiveVm();
      }
      const typ = { app: "app", contact: "contact", org: "org", doc: "doc", project: "project" }[scr];
      const rec = typ && cmp2.rec(typ, s.recId);
      v.archBanner = { show: !!(rec && rec.archived), text: rec && rec.archived ? `Archived on ${M.fmtD(rec.archived)} \u2014 hidden from lists and the dashboard.` : "", restore: () => cmp2.setArchived(typ, [s.recId], false) };
      v.IN = cmp2.inboxVm();
      v.inboxOpen = !!s.inbox;
      v.toggleInbox = ST(() => cmp2.setState((st) => ({ inbox: !st.inbox, pop: null })));
      if (v.P && v.P.days) {
        const S = db.sync;
        const pulling = ["google", "outlook", "apple"].some((k) => S[k].connected && S[k].pull);
        v.P.days.forEach((d) => {
          d.ext = !pulling ? [] : db.extEvents.filter((e) => e.date === d.date).map((e) => {
            const s0 = M.toMin(e.s), e0 = M.toMin(e.e);
            return { title: e.title, time: `${e.s}\u2013${e.e}`, top: (s0 - H0 * 60) / 60 * HH, h: Math.max(16, (e0 - s0) / 60 * HH - 2) };
          });
        });
        const g = ["google", "outlook", "apple"].find((k) => S[k].connected);
        v.calSync = g ? { label: `${{ google: "Google", outlook: "Outlook", apple: "iCloud" }[g]} \xB7 synced ${S[g].last || ""}`, go: () => cmp2.go("settings", { setSec: "sync" }) } : { label: "Connect calendar", go: () => cmp2.go("settings", { setSec: "sync" }) };
      }
      const T = (key, label, icon, go) => {
        const a = key === scr || key === "list" && scr === "list";
        return { label, icon, go, color: a ? "var(--accent-ink)" : "var(--muted)" };
      };
      v.tabs = [
        T("dashboard", "Home", "layout-dashboard", () => cmp2.go("dashboard")),
        T("plan", "Planner", "list-checks", () => cmp2.go("plan")),
        T("planner", "Calendar", "calendar-range", () => cmp2.go("planner")),
        T("pipeline", "Pipeline", "kanban", () => cmp2.go("pipeline")),
        { label: "More", icon: "ellipsis", go: () => cmp2.setState({ more: true }), color: ["list", "stats", "settings", "schema", "archive", "app", "contact", "org", "doc", "project"].includes(scr) ? "var(--accent-ink)" : "var(--muted)" }
      ];
      v.moreOpen = !!s.more;
      v.closeMore = () => cmp2.setState({ more: false });
      v.moreItems = [...v.navGroups[0].items.filter((x) => ["Docs", "Stats"].includes(x.label)), ...v.navGroups[1].items, ...v.navBottom].map((x) => ({ ...x, go: () => {
        cmp2.setState({ more: false });
        x.go();
      } }));
      return v;
    };
  }

  // entry.js
  window.JT = { M: jt_data_exports, A: jt_app_exports, V: jt_views_exports, X: jt_more_exports, Y: jt_m3_exports };
})();
