import { randomUUID } from "node:crypto";

const env = process.env;
const num = (key, fallback) => (env[key] === undefined ? fallback : Number(env[key]));
const base = env.API_URL ?? "http://127.0.0.1:3000";
const want = { organizations: num("N_ORGS", 1000), contacts: num("N_CONTACTS", 1000), applications: num("N_APPS", 1000), interactions: num("N_INTERACTIONS", 2000) };
const concurrency = num("CONC", 4);
const dry = env.DRY === "1";
const verbose = env.VERBOSE === "1" || dry;
const seed = num("SEED", Date.now() % 2147483647);

let state = seed | 0;
const random = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const chance = (p) => random() < p;
const int = (min, max) => min + Math.floor(random() * (max - min + 1));
const one = (list) => list[Math.floor(random() * list.length)];
const some = (list, min, max) => {
  const n = Math.min(int(min, max), list.length);
  const picked = new Set();
  while (picked.size < n) picked.add(one(list));
  return [...picked];
};
const weighted = (pairs) => {
  let r = random() * pairs.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of pairs) {
    r -= weight;
    if (r < 0) return value;
  }
  return pairs.at(-1)[0];
};
const d = (n) => Array.from({ length: n }, () => int(0, 9)).join("");
const hex = (n) => Array.from({ length: n }, () => "0123456789abcdef"[int(0, 15)]).join("");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const s = (words) => words.split(" ");
const p = (words) => words.split("|");

const specials = { ø: "o", Ø: "O", ł: "l", Ł: "L", đ: "d", Đ: "D", ß: "ss", æ: "ae", Æ: "AE", þ: "th", Þ: "Th", ð: "d", ı: "i", œ: "oe" };
const ascii = (value) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[øØłŁđĐßæÆþÞðıœ]/g, (c) => specials[c]);
const slug = (value) =>
  ascii(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
const handlePart = (value) =>
  ascii(value)
    .toLowerCase()
    .replace(/[^a-z]/g, "");

const stats = { calls: 0, dropped: 0, busy: 0, createsSentAgain: 0 };

async function healthy() {
  for (let i = 0; i < 1200; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) return;
    } catch {}
    await sleep(500);
  }
  throw new Error("api did not come back within 10 minutes");
}

async function call(method, path, body) {
  if (dry && method !== "GET") return { data: { id: randomUUID() } };
  if (dry && path.includes("/stage-history")) return [{ id: randomUUID() }];
  for (let attempt = 0; ; attempt++) {
    stats.calls++;
    let response;
    let text;
    try {
      response = await fetch(`${base}${path}`, {
        method,
        headers: body === undefined ? {} : { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      text = await response.text();
    } catch (error) {
      if (attempt >= 20) throw error;
      stats.dropped++;
      if (method === "POST") stats.createsSentAgain++;
      await healthy();
      continue;
    }
    if ([502, 503, 504].includes(response.status)) {
      if (attempt >= 20) throw new Error(`${method} ${path} -> ${response.status} ${text}`);
      stats.busy++;
      await sleep(150 + int(0, 400));
      continue;
    }
    if (response.status === 409 && attempt > 0 && path.startsWith("/api/links/")) return { data: null };
    if (!response.ok) throw new Error(`${method} ${path} -> ${response.status} ${text}\nbody: ${JSON.stringify(body)?.slice(0, 3000)}`);
    return JSON.parse(text);
  }
}
const written = async (method, path, body) => (await call(method, path, body)).data;

const types = ["organizations", "contacts", "applications"];
const defs = {};
for (const type of [...types, "interactions"]) defs[type] = await call("GET", `/api/custom-fields?entityType=${type}`);
const lists = new Map();
async function loadList(id) {
  if (!lists.has(id)) lists.set(id, await call("GET", `/api/option-lists/${id}`));
}
for (const id of ["organization-kinds", "contact-kinds", "locations", "roles", "stages", "hiring-roles", "mediums"]) await loadList(id);
for (const type of Object.keys(defs)) for (const def of defs[type]) if (def.kind === "list") await loadList(def.list);
const options = (id) => lists.get(id) ?? [];

const existing = {};
for (const type of types) existing[type] = await call("GET", `/api/entities/${type}`);
const websiteDef = defs.organizations.find((def) => def.kind === "url" && /website|site|home/i.test(def.label));
const pools = {
  organizations: existing.organizations.map((record) => {
    const name = String(record.values.name);
    const short = slug(name) || `org-${d(5)}`;
    const site = websiteDef && record.values[websiteDef.id];
    const domain = typeof site === "string" && URL.canParse(site) ? new URL(site).hostname.replace(/^www\./, "") : `${short}.example`;
    return { id: record.id, name, slug: short, domain };
  }),
  contacts: existing.contacts.map((record) => ({ id: record.id, name: String(record.values.name) })),
  applications: existing.applications.map((record) => ({ id: record.id, name: record.related?.[record.values.organization]?.title ?? "Application" })),
};
const usedNames = {
  organizations: new Set(pools.organizations.map((record) => record.name.toLowerCase())),
  contacts: new Set(pools.contacts.map((record) => record.name.toLowerCase())),
};
const counted = [...types, "interactions"];
const before = Object.fromEntries(types.map((type) => [type, existing[type].length]));
before.interactions = (await call("GET", "/api/entities/interactions")).length;

const cultures = [
  [
    {
      first: s(
        "James Olivia Liam Emma Noah Ava Ethan Sophia Mason Isabella Lucas Mia Henry Charlotte Jack Amelia Owen Harper Caleb Zoe Declan Siobhan Callum Niamh Rhys Bronwen Graham Fiona Tyrone Jasmine DeShawn Aaliyah Kai Leilani Aroha Tane Moana Nikau",
      ),
      last: p(
        "Smith|Johnson|Williams|Brown|Jones|Miller|Davis|Wilson|Anderson|Taylor|Thomas|Moore|Clark|Lewis|Walker|Hall|Young|King|Wright|Scott|O'Brien|O'Connor|Fitzgerald|MacDonald|McAllister|Campbell|Stewart|Hughes|Evans|Bennett|St. James|Kealoha|Ngata|Washington|Jefferson|Parata",
      ),
      double: 0.06,
      joiner: "-",
    },
    13,
  ],
  [
    {
      first: p(
        "Santiago|Valentina|Mateo|Camila|Sebastián|Lucía|Diego|Sofía|Alejandro|Mariana|José Luis|María José|Andrés|Ximena|Joaquín|Paula|Iñaki|Begoña|Guadalupe|Rodrigo|Itziar|Jordi|Montserrat|Xavier",
      ),
      last: p(
        "García|Rodríguez|Martínez|López|Hernández|González|Pérez|Sánchez|Ramírez|Torres|Flores|Rivera|Gómez|Díaz|Muñoz|Castillo|Ibáñez|de la Cruz|Núñez|Peña|Echeverría|Zubizarreta|Puig|Villanueva",
      ),
      double: 0.35,
      joiner: " ",
    },
    9,
  ],
  [
    {
      first: p("João|Ana Clara|Pedro|Beatriz|Thiago|Larissa|Rafael|Fernanda|Gonçalo|Inês|Caetano|Luíza|Vinícius|Mariane|Tiago|Jéssica"),
      last: p("Silva|Santos|Oliveira|Souza|Pereira|Costa|Ferreira|Almeida|Carvalho|Araújo|Gonçalves|Conceição|dos Santos|Nascimento|Magalhães|Guimarães"),
      double: 0.3,
      joiner: " ",
    },
    5,
  ],
  [
    {
      first: p("Camille|Théo|Léa|Hugo|Chloé|Jules|Manon|Étienne|Océane|Benoît|Aurélie|François|Noémie|Rémi|Anaïs|Jean-Baptiste|Marie-Claire|Gaëlle|Cédric|Maëlys"),
      last: p("Martin|Bernard|Dubois|Moreau|Laurent|Lefèvre|Roux|Fournier|Girard|Lambert|Rousseau|Faure|Mercier|de Villiers|Le Gall|Beaumont|Tremblay|Gagnon|Côté|N'Diaye"),
      double: 0.06,
      joiner: "-",
    },
    6,
  ],
  [
    {
      first: p("Lukas|Hannah|Maximilian|Lena|Jonas|Anneliese|Jürgen|Björn|Sven|Greta|Matthias|Katharina|Wolfgang|Daan|Sanne|Bram|Femke|Joost|Maartje|Günther|Heike|Urs|Regula"),
      last: p(
        "Müller|Schmidt|Schneider|Fischer|Weber|Wagner|Becker|Hoffmann|Schäfer|Köhler|Krüger|Großmann|von Hohenberg|de Vries|van den Berg|van der Meer|Janssen|Bakker|Visser|Zimmermann|Bühler|Zürcher|Österreicher",
      ),
    },
    8,
  ],
  [
    {
      first: p("Erik|Astrid|Lars|Ingrid|Mikkel|Freja|Søren|Åsa|Björk|Øyvind|Aino|Eero|Sigrid|Magnus|Linnea|Þórunn|Guðrún|Jón|Tuuli|Väinö"),
      last: p("Johansson|Andersson|Nielsen|Hansen|Lindqvist|Bergström|Sjöberg|Ødegård|Halvorsen|Virtanen|Korhonen|Mäkinen|Guðmundsdóttir|Østergaard|Nyström|Sørensen|Åkesson|Jónsson"),
    },
    6,
  ],
  [
    {
      first: p(
        "Katarzyna|Wojciech|Agnieszka|Paweł|Zofia|Łukasz|Jiří|Tereza|Ondřej|Oleksandr|Yulia|Dmytro|Natalia|Ivan|Milica|Nikola|Jelena|Bogdan|Svetlana|Andrei|Zsófia|Bence|Ioana|Răzvan|Živilė|Kęstutis",
      ),
      last: p(
        "Kowalski|Nowak|Wiśniewska|Wójcik|Zieliński|Novák|Dvořák|Svoboda|Shevchenko|Kovalenko|Bondarenko|Petrović|Jovanović|Ivanov|Popescu|Ionescu|Horvat|Kovačević|Nagy|Szabó|Kazlauskas|Țurcanu|Đorđević",
      ),
    },
    8,
  ],
  [
    {
      first: p("Giulia|Lorenzo|Francesca|Matteo|Chiara|Alessandro|Giovanni|Elena|Niccolò|Dimitris|Eleni|Yannis|Katerina|Stavros|Ginevra|Salvatore"),
      last: p("Rossi|Russo|Ferrari|Esposito|Bianchi|Romano|Colombo|Ricci|De Luca|D'Angelo|Papadopoulos|Georgiou|Nikolaidis|Konstantinou|Lo Presti|Della Rovere"),
    },
    5,
  ],
  [
    {
      first: p("Ahmed|Fatima|Omar|Layla|Youssef|Mariam|Khalid|Noor|Hassan|Zainab|Tariq|Amira|Reza|Shirin|Darius|Emre|Elif|Mehmet|Zeynep|Burak|Gülşen|Çağla|Oğuz"),
      last: p("Al-Sayed|Haddad|Khoury|Mansour|El-Amin|Nasser|Aziz|Rahman|Hosseini|Karimi|Tehrani|Yılmaz|Kaya|Demir|Şahin|Çelik|Öztürk|Ben Ali|Abdullah|Al-Farouqi|Bin Rashid"),
    },
    8,
  ],
  [
    {
      first: s("Noa Yonatan Tamar Itai Shira Eitan Maya Omer Yael Amit Lior Gal Roni Avi Michal Uri Avigail Nadav Hadas Ziv"),
      last: p("Cohen|Levi|Mizrahi|Peretz|Biton|Friedman|Katz|Shapiro|Ben-David|Bar-Lev|Azoulay|Golan|Dahan|Avraham|Rosenberg|Ben-Haim"),
    },
    4,
  ],
  [
    {
      first: s("Aarav Priya Rohan Ananya Vikram Deepika Arjun Kavya Siddharth Meera Rahul Sneha Imran Ayesha Tanvir Nusrat Harpreet Gurpreet Lakshmi Venkatesh Thilini Nuwan Bikram Sunita"),
      last: p(
        "Sharma|Patel|Iyer|Nair|Reddy|Gupta|Singh|Kaur|Chatterjee|Banerjee|Mukherjee|Desai|Mehta|Joshi|Khan|Chowdhury|Hussain|Pillai|Krishnamurthy|Venkataraman|Subramanian|Perera|Wickramasinghe|Thapa",
      ),
    },
    10,
  ],
  [
    {
      first: s("Wei Jing Hao Mei Xin Yan Jun Lei Fang Qiang Xiaoming Yuting Zihan Haoran"),
      last: s("Wang Li Zhang Liu Chen Yang Huang Zhao Wu Zhou Xu Sun Ma Zhu Hu Lin Ouyang Situ"),
      familyFirst: 0.3,
    },
    5,
  ],
  [
    {
      first: s("Haruto Yui Sota Sakura Ren Hina Kenji Aiko Takumi Emi Naoki Misaki Daisuke Yuka"),
      last: s("Sato Suzuki Takahashi Tanaka Watanabe Ito Yamamoto Nakamura Kobayashi Kato Yoshida Yamada Hasegawa Kinoshita"),
    },
    3,
  ],
  [{ first: s("Min-jun Seo-yeon Ji-ho Ha-eun Do-yun Soo-ah Hyun-woo Ji-woo Seo-jun Ji-min Ye-eun Jun-seo"), last: s("Kim Lee Park Choi Jung Kang Cho Yoon Jang Lim Han Shin"), familyFirst: 0.3 }, 3],
  [{ first: p("Anh|Minh|Linh|Huy|Trang|Khoa|Thảo|Phương|Đức|Ngọc Ánh|Quỳnh|Tuấn"), last: p("Nguyễn|Trần|Lê|Phạm|Hoàng|Vũ|Đặng|Bùi|Đỗ|Hồ"), familyFirst: 0.6 }, 2],
  [
    {
      first: p("Somchai|Siriporn|Putri|Budi|Dewi|Agus|Maria Clara|Jose Miguel|Rizal|Nurul|Aiman|Siti Aisyah|Kanokwan|Thanawat"),
      last: p("Wongsakul|Suwannarat|Santoso|Wijaya|Hidayat|Reyes|Dela Cruz|Bautista|Macaraeg|bin Abdullah|binti Ismail|Tan|Lim|Pangilinan"),
    },
    3,
  ],
  [
    {
      first: s("Chinedu Ngozi Oluwaseun Adaeze Kwame Ama Kofi Abena Thabo Naledi Sipho Zanele Wanjiru Kamau Amani Tendai Chiamaka Babajide Fatou Mamadou Aminata Selam Dawit Nomvula"),
      last: p("Okafor|Adeyemi|Okonkwo|Eze|Mensah|Boateng|Owusu|Dlamini|Nkosi|Mokoena|Mwangi|Otieno|Moyo|Diallo|Traoré|Ndiaye|Abebe|Tesfaye|Bekele|van der Merwe|Ogunlesi|Nwachukwu"),
    },
    9,
  ],
];

const pair = (words) => words.split(" ").map((entry) => entry.split(":"));
const zhLast = pair("王:wang 李:li 张:zhang 刘:liu 陈:chen 杨:yang 黄:huang 赵:zhao 吴:wu 周:zhou 徐:xu 孙:sun 马:ma 朱:zhu 胡:hu 林:lin");
const zhGiven = pair(
  "伟:wei 芳:fang 娜:na 敏:min 静:jing 磊:lei 洋:yang 艳:yan 勇:yong 杰:jie 娟:juan 涛:tao 明:ming 超:chao 秀英:xiuying 丽:li 强:qiang 军:jun 欣怡:xinyi 子轩:zixuan 梓涵:zihan 浩然:haoran 雨桐:yutong",
);
const jaLast = pair("佐藤:sato 鈴木:suzuki 高橋:takahashi 田中:tanaka 渡辺:watanabe 伊藤:ito 山本:yamamoto 中村:nakamura 小林:kobayashi 加藤:kato 吉田:yoshida 山田:yamada");
const jaGiven = pair("健:ken 美咲:misaki 大輔:daisuke さくら:sakura 翔太:shota 陽菜:hina 蓮:ren 結衣:yui 拓海:takumi 愛子:aiko 直樹:naoki 恵美:emi");
const koLast = pair("김:kim 이:lee 박:park 최:choi 정:jung 강:kang 조:cho 윤:yoon 장:jang 임:lim");
const koGiven = pair("민준:minjun 서연:seoyeon 지호:jiho 하은:haeun 도윤:doyun 수아:sooah 현우:hyunwoo 지우:jiwoo 서준:seojun 지민:jimin 예은:yeeun 준서:junseo");
const ruMaleFirst = pair("Алексей:alexey Дмитрий:dmitry Иван:ivan Сергей:sergey Михаил:mikhail Андрей:andrey Николай:nikolay Павел:pavel");
const ruFemaleFirst = pair("Екатерина:ekaterina Мария:maria Анна:anna Ольга:olga Наталья:natalia Елена:elena Татьяна:tatiana Светлана:svetlana");
const ruLast = pair("Смирнов:smirnov Иванов:ivanov Кузнецов:kuznetsov Попов:popov Соколов:sokolov Лебедев:lebedev Козлов:kozlov Новиков:novikov Морозов:morozov Волков:volkov");
const heFirst = pair("נועה:noa יונתן:yonatan תמר:tamar איתי:itai שירה:shira איתן:eitan מאיה:maya עומר:omer יעל:yael עמית:amit ליאור:lior דניאל:daniel מיכל:michal אורי:uri רוני:roni אביגיל:avigail");
const heLast = pair("כהן:cohen לוי:levi מזרחי:mizrahi פרץ:peretz ביטון:biton פרידמן:friedman כץ:katz שפירא:shapira אזולאי:azoulay גולן:golan דהן:dahan אברהם:avraham רוזנברג:rosenberg");
const arFirst = pair(
  "محمد:mohammed أحمد:ahmed عمر:omar يوسف:youssef خالد:khalid حسن:hassan طارق:tariq علي:ali فاطمة:fatima ليلى:layla مريم:mariam نور:noor زينب:zainab أميرة:amira سارة:sara هدى:huda",
);
const arLast = pair("العلي:alali منصور:mansour حداد:haddad خليل:khalil الخوري:alkhoury ناصر:nasser عزيز:aziz سليمان:suleiman الحسن:alhassan يعقوب:yacoub صالح:saleh النجار:alnajjar قاسم:qasim");
const otherScripts = [
  ["Γιώργος Παπαδόπουλος", "giorgos", "papadopoulos"],
  ["Ελένη Γεωργίου", "eleni", "georgiou"],
  ["Νίκος Κωνσταντίνου", "nikos", "konstantinou"],
  ["प्रिया शर्मा", "priya", "sharma"],
  ["राहुल वर्मा", "rahul", "verma"],
  ["अनन्या गुप्ता", "ananya", "gupta"],
  ["তানভীর আহমেদ", "tanvir", "ahmed"],
  ["নুসরাত চৌধুরী", "nusrat", "chowdhury"],
  ["கார்த்திக் ராஜன்", "karthik", "rajan"],
  ["లక్ష్మి రెడ్డి", "lakshmi", "reddy"],
  ["สมชาย วงศ์สกุล", "somchai", "wongsakul"],
  ["ศิริพร สุวรรณรัตน์", "siriporn", "suwannarat"],
  ["رضا حسینی", "reza", "hosseini"],
  ["شیرین کریمی", "shirin", "karimi"],
  ["ნინო ბერიძე", "nino", "beridze"],
  ["გიორგი კაპანაძე", "giorgi", "kapanadze"],
  ["Արամ Հակոբյան", "aram", "hakobyan"],
  ["Անի Սարգսյան", "ani", "sargsyan"],
  ["አበበ በቀለ", "abebe", "bekele"],
  ["Олена Шевченко", "olena", "shevchenko"],
  ["Дмитро Коваленко", "dmytro", "kovalenko"],
  ["Nguyễn Thị Ngọc Ánh", "ngocanh", "nguyen"],
  ["Trần Văn Đức", "duc", "tran"],
];
const nativePeople = [
  [
    () => {
      const [l, lp] = one(zhLast);
      const [g, gp] = one(zhGiven);
      return { name: `${l}${g}`, f: gp, l: lp };
    },
    5,
  ],
  [
    () => {
      const [l, lp] = one(jaLast);
      const [g, gp] = one(jaGiven);
      return { name: `${l} ${g}`, f: gp, l: lp };
    },
    3,
  ],
  [
    () => {
      const [l, lp] = one(koLast);
      const [g, gp] = one(koGiven);
      return { name: `${l}${g}`, f: gp, l: lp };
    },
    3,
  ],
  [
    () => {
      const female = chance(0.5);
      const [f, fp] = one(female ? ruFemaleFirst : ruMaleFirst);
      const [l, lp] = one(ruLast);
      return { name: `${f} ${l}${female ? "а" : ""}`, f: fp, l: `${lp}${female ? "a" : ""}` };
    },
    4,
  ],
  [
    () => {
      const [f, fp] = one(heFirst);
      const [l, lp] = one(heLast);
      return { name: `${f} ${l}`, f: fp, l: lp };
    },
    5,
  ],
  [
    () => {
      const [f, fp] = one(arFirst);
      const [l, lp] = one(arLast);
      return { name: `${f} ${l}`, f: fp, l: lp };
    },
    4,
  ],
  [
    () => {
      const [name, f, l] = one(otherScripts);
      return { name, f, l };
    },
    3,
  ],
];
const longPeople = [
  ["María de los Ángeles Fernández-Villaverde y Ortiz de Zárate", "maria", "fernandez"],
  ["Maximilian Alexander Freiherr von Altenberg-Rothenfels zu Lichtenau", "max", "altenberg"],
  ["Oluwaseun Oluwadamilare Adebayo-Ogunlesi", "seun", "adebayo"],
  ["Venkata Naga Satya Subrahmanya Sai Krishnamurthy", "sai", "krishnamurthy"],
  ["Abdul Rahman bin Mohammed bin Khalifa Al-Mansouri", "abdulrahman", "almansouri"],
  ["Nontakorn Kittisak Suwannaphoom-Rattanakosin", "nontakorn", "suwannaphoom"],
  ["Anne-Sophie Marguerite Élisabeth de la Rochefoucauld-Montbazon", "annesophie", "delarochefoucauld"],
  ["Jan Willem Hendrik van Oldenbarnevelt tot den Bosch", "janwillem", "vanoldenbarnevelt"],
  ["Persephone Calliope Wetherington-Featherstonehaugh", "persephone", "wetherington"],
  ["Sir Bartholomew Montgomery-Ashdown III, OBE", "bartholomew", "montgomery"],
];
const singlePeople = [
  ["Suharti", "suharti", ""],
  ["Widodo", "widodo", ""],
  ["Teuku", "teuku", ""],
  ["Björk", "bjork", ""],
  ["Zé", "ze", ""],
  ["Ng", "ng", ""],
  ["Li", "li", ""],
  ["Bo Ek", "bo", "ek"],
  ["Ed O", "ed", "o"],
  ["J. R.", "jr", ""],
  ["Xi An", "xi", "an"],
  ["Io Wu", "io", "wu"],
];

function latinPerson() {
  const culture = weighted(cultures);
  const first = one(culture.first);
  let last = one(culture.last);
  if (culture.double && chance(culture.double)) {
    const second = one(culture.last);
    if (second !== last) last = `${last}${culture.joiner}${second}`;
  }
  let name = culture.familyFirst && chance(culture.familyFirst) ? `${last} ${first}` : `${first} ${last}`;
  const r = random();
  if (r < 0.07) name = `${first} ${String.fromCharCode(65 + int(0, 25))}. ${last}`;
  else if (r < 0.1) name = `${one(["Dr.", "Prof.", "Dr.", "Ir.", "Mx."])} ${name}`;
  else if (r < 0.13) name = `${name}${one([", PhD", " Jr.", " III", ", MBA", " Sr.", ", CPA"])}`;
  else if (r < 0.15) name = `${first} "${first.slice(0, int(2, 4))}${one(["", "y", "i", "o"])}" ${last}`;
  else if (r < 0.16) name = name.toLowerCase();
  else if (r < 0.17) name = name.toUpperCase();
  return { name, f: handlePart(first) || "me", l: handlePart(last) };
}

function makePerson() {
  for (let attempt = 0; attempt < 300; attempt++) {
    const person = weighted([
      [latinPerson, 85],
      [() => weighted(nativePeople)(), 12],
      [
        () => {
          const [name, f, l] = one(longPeople);
          return { name, f, l };
        },
        1.2,
      ],
      [
        () => {
          const [name, f, l] = one(singlePeople);
          return { name, f, l };
        },
        1.3,
      ],
    ])();
    const key = person.name.toLowerCase();
    if (usedNames.contacts.has(key)) continue;
    usedNames.contacts.add(key);
    return person;
  }
  throw new Error("could not make a unique contact name");
}

function handleOf({ f, l }) {
  if (!l) return `${f}${chance(0.5) ? int(1, 99) : ""}`;
  return weighted([
    [`${f}.${l}`, 40],
    [`${f}${l}`, 10],
    [`${f[0]}${l}`, 14],
    [`${f}.${l[0]}`, 5],
    [`${f}_${l}`, 5],
    [`${l}.${f}`, 5],
    [f, 6],
    [`${f}.${l}${int(1, 99)}`, 8],
    [`${f[0]}.${l}`, 7],
  ]);
}

const personalDomains = ["mail.example", "inbox.example", "example.com", "post.example.org", "fastmail.example", "proton.example", "hey.example", "posteo.example", "example.net", "pm.example"];

const phoneFormats = [
  () => `+1 ${one(["212", "415", "646", "312", "617", "206", "512", "303", "416", "604", "514"])} 555 01${d(2)}`,
  () => `(${one(["212", "415", "310", "718"])}) 555-01${d(2)}`,
  () => `+1-${one(["646", "628", "737"])}-555-01${d(2)}`,
  () => `${one(["212", "503", "919"])}.555.01${d(2)}`,
  () => `+44 20 7946 0${d(3)}`,
  () => `020 7946 0${d(3)}`,
  () => `+44 7700 900${d(3)}`,
  () => `+49 30 5550 ${d(4)}`,
  () => `+49 (0)89 5550 ${d(3)}`,
  () => `+49 151 5550${d(4)}`,
  () => `+31 20 555 ${d(4)}`,
  () => `+31 6 5550 ${d(4)}`,
  () => `+33 1 55 50 ${d(2)} ${d(2)}`,
  () => `+34 91 555 ${d(2)} ${d(2)}`,
  () => `+39 02 5550 ${d(4)}`,
  () => `+46 8 555 ${d(3)} ${d(2)}`,
  () => `+47 555 ${d(2)} ${d(3)}`,
  () => `+358 9 5550 ${d(3)}`,
  () => `+48 22 555 ${d(2)} ${d(2)}`,
  () => `+972 3-555-${d(4)}`,
  () => `+972 54-555-${d(4)}`,
  () => `054-555-${d(4)}`,
  () => `+90 212 555 ${d(2)} ${d(2)}`,
  () => `+971 4 555 ${d(4)}`,
  () => `+91 98555 ${d(5)}`,
  () => `+81 3-5550-${d(4)}`,
  () => `+81 90-5550-${d(4)}`,
  () => `+86 10 5550 ${d(4)}`,
  () => `+86 138 5550 ${d(4)}`,
  () => `+82 2-555-${d(4)}`,
  () => `+82 10-5550-${d(4)}`,
  () => `+65 6555 ${d(4)}`,
  () => `+61 2 5550 ${d(4)}`,
  () => `+61 491 570 ${d(3)}`,
  () => `+64 9 555 ${d(4)}`,
  () => `+55 11 95550-${d(4)}`,
  () => `+52 55 5550 ${d(4)}`,
  () => `+54 11 5550-${d(4)}`,
  () => `+27 21 555 ${d(4)}`,
  () => `+234 803 555 ${d(4)}`,
  () => `+254 712 555${d(3)}`,
  () => `+20 2 5550 ${d(4)}`,
  () => `+7 495 555-${d(2)}-${d(2)}`,
  () => `+380 44 555 ${d(2)} ${d(2)}`,
];
const phone = () => one(phoneFormats)();

const brands = s(
  "Halcyon Kestrel Nordwind Aurora Meridian Solstice Ironbark Cinder Lattice Quill Tundra Marlin Obsidian Saffron Verdant Zephyr Bramble Cobalt Drift Ember Fathom Gossamer Harrow Indigo Juniper Kindle Lumen Mosaic Nimbus Onyx Pylon Quartz Riven Sable Tessel Umbra Vellum Wren Xylem Yarrow Zenith Basalt Corvid Dovetail Estuary Fjord Garnet Heron Islet Jetty Keystone Larch Mantle Nettle Osprey Petrel Quarry Rook Spindle Thistle Upland Vesper Wicket Alder Birch Cairn Dune Elm Flint Gale Heath Anvil Beacon Cedar Delta Evergreen Falcon Granite Harbor Ivory Jade Kite Linden Maple North Orchard Pine Quay Ridge Summit Tide",
);
const sectors = p(
  "Systems|Software|Labs|Technologies|Analytics|Robotics|Biosciences|Therapeutics|Pharma|Health|Medical|Financial|Capital|Bank|Insurance|Mutual|Energy|Power & Light|Renewables|Logistics|Freight|Shipping|Airlines|Aerospace|Motors|Automotive|Foods|Brewing Co.|Retail Group|Outfitters|Media|Publishing|Games|Interactive|Studios|Telecom|Networks|Semiconductors|Devices|Materials|Mining|Construction|Engineering|Architects|Consulting|Advisory|Legal|Education|Learning|Hospitality|Hotels & Resorts|Security|Defense|Agritech|Water Utilities|Payments|Mobility|Climate|Data|Cloud",
);
const legal = p(
  "Inc.|LLC|Ltd|Ltd.|PLC|GmbH|AG|SE|S.A.|S.L.|S.p.A.|S.r.l.|B.V.|N.V.|AB|ASA|A/S|Oy|Oyj|SAS|SARL|Pty Ltd|Pte. Ltd.|K.K.|Co., Ltd.|Corp.|Group|Holdings|& Co.|& Sons|sp. z o.o.|a.s.|d.o.o.|Kft.|Ltda.|S.A. de C.V.|JSC|LLP",
);
const places = p(
  "Westmarch|North Harbour|Eastvale|Lakemont|Riverton|Ashbourne|Kingsport|Granite Falls|Port Meridian|Santa Lucía|Neustadt|Villeneuve|Altamira|Nova Lisboa|Oakhaven|Stonebridge|Highmoor|Silverlake|Marrow Bay|Sankt Veit|Puerto Alegre|New Carthage|Kita-Minato|Al Waha|Tel Nof|Mount Pleasant|Hollow Creek|Ravenna Heights",
);
const cities = p(
  "Lisbon|Kraków|Nairobi|São Paulo|Tel Aviv|Osaka|Tallinn|Montréal|Bengaluru|Cape Town|Reykjavík|Ho Chi Minh City|Guadalajara|Zürich|Auckland|Seoul|Lagos|Dubai|Buenos Aires|Singapore|Helsinki|Austin|Edinburgh|Lyon|Munich|Toronto|Berlin|Amsterdam|London|New York|Haifa|Warsaw|Accra|Medellín",
);
const topics = p(
  "distributed systems|accessibility|machine learning|payments|developer tooling|observability|data pipelines|mobile performance|security reviews|incident response|API design|design systems|compilers|search relevance|pricing|onboarding|embedded firmware|computer vision|privacy engineering|platform migrations|open source|technical writing|hiring|remote work|career growth",
);
const techs = p("TypeScript|Python|Go|Rust|Kotlin|Swift|Elixir|Java|C++|React|Postgres|Kubernetes|Terraform|GraphQL|Kafka|Django|Rails|Flutter|PyTorch|dbt|Spark|Svelte|Zig|Scala");
const professions = p(
  "Software Engineers|Data Scientists|Product Designers|Technical Writers|Site Reliability Engineers|Engineering Managers|Game Developers|Security Researchers|Embedded Engineers|Translators|Civil Engineers|Accountants",
);
const regions = p("Nordic|European|Pan-African|Latin American|Canadian|Israeli|Australasian|South Asian|Iberian|Baltic|Mediterranean|Pacific Northwest|Benelux|East African");
const syllableA = s("zen lu vi no ka ro mi ta so ne ju pa ko fi ve da bo ri xa qu ar el om yu");
const syllableB = s("tro mi ra vo lix ndo ki ta zu la ri mo nce pto sca lyn dra bit loop grid va nix ra fy");
const coined = () => {
  const word = `${one(syllableA)}${one(syllableB)}${chance(0.3) ? one(syllableB) : ""}`;
  return word.charAt(0).toUpperCase() + word.slice(1);
};
const acronym = () => Array.from({ length: int(2, 4) }, () => String.fromCharCode(65 + int(0, 25))).join("");
const surnames = cultures.flatMap(([culture]) => culture.last).filter((name) => !/\s/.test(name));
const institutions = [
  () => `University of ${one(places)}`,
  () => `${one(places)} General Hospital`,
  () => `${one(places)} City Council`,
  () => `Ministry of ${one(["Digital Affairs", "Transport", "Finance", "Education and Science", "Health", "Energy and Climate"])}`,
  () => `${one(places)} Transit Authority`,
  () => `National ${one(["Statistics", "Weather", "Cybersecurity", "Space", "Revenue", "Library"])} ${one(["Agency", "Service", "Office", "Institute"])}`,
  () => `${one(places)} Institute of Technology`,
  () => `St. ${one(["Brendan", "Agnes", "Columba", "Hilda", "Odile"])}'s ${one(["Hospital", "College", "Hospice"])}`,
  () => `${one(places)} Public Library`,
  () => `Bank of ${one(places)}`,
  () => `${one(places)} ${one(["Port Authority", "Water Board", "Opera House", "Museum of Science", "Airport"])}`,
  () => `${one(regions)} ${one(["Broadcasting Corporation", "Space Agency", "Railways", "Development Bank", "Red Crescent"])}`,
];
const foreignOrgs = [
  ["Müller & Söhne Maschinenbau GmbH", "mueller-soehne"],
  ["Atelier Lumière Numérique SAS", "atelier-lumiere"],
  ["Banco Aurora del Pacífico S.A.", "banco-aurora"],
  ["Ferrovie Alta Riviera S.p.A.", "ferrovie-alta-riviera"],
  ["Van der Linden Scheepsbouw B.V.", "vanderlinden"],
  ["Østfjord Havteknologi AS", "ostfjord"],
  ["Björkskog Skogsbruk AB", "bjorkskog"],
  ["Żuraw Oprogramowanie sp. z o.o.", "zuraw"],
  ["Čistá Energie a.s.", "cista-energie"],
  ["Kárpát Informatika Kft.", "karpat-informatika"],
  ["Grupo Açaí Tecnologia Ltda.", "grupo-acai"],
  ["Türkuaz Yazılım A.Ş.", "turkuaz"],
  ["株式会社あおば電機", "aoba-denki"],
  ["合同会社ミナト・ソフトウェア", "minato-software"],
  ["深圳星河智能科技有限公司", "xinghe-ai"],
  ["北京云帆数据技术有限公司", "yunfan-data"],
  ["새벽바람 테크 주식회사", "saebyeok-tech"],
  ["ООО «Северный Ветер»", "severny-veter"],
  ["ТОВ «Дніпро Діджитал»", "dnipro-digital"],
  ["גלי צפון טכנולוגיות בע״מ", "galei-tzafon"],
  ["אור-טק מערכות בע״מ", "or-tech"],
  ["شركة النخيل للتقنية", "alnakheel-tech"],
  ["مجموعة الواحة الرقمية", "alwaha-digital"],
  ["Ελληνική Ναυτιλιακή Τεχνολογία Α.Ε.", "ent-maritime"],
  ["प्रगति सॉफ्टवेयर प्राइवेट लिमिटेड", "pragati-software"],
  ["บริษัท สยามดิจิทัล จำกัด", "siam-digital"],
  ["Công ty TNHH Phần mềm Sông Hồng", "song-hong"],
  ["PT Nusantara Teknologi Digital", "nusantara-digital"],
  ["Oy Revontuli Ab", "revontuli"],
  ["Þingvellir Hugbúnaður ehf.", "thingvellir"],
  ["Compañía Minera Cerro Azul S.A. de C.V.", "cerro-azul"],
  ["Coopérative Laitière des Hautes-Alpes", "coop-hautes-alpes"],
  ["Stadtwerke Neustadt an der Aue", "stadtwerke-neustadt"],
  ["Università degli Studi di Montefalco", "unimontefalco"],
  ["Universidade Federal do Vale Verde", "ufvv"],
  ["École Polytechnique de Villeneuve", "epv"],
  ["Technische Hochschule Altenberg", "th-altenberg"],
  ["Société des Transports de la Côte d'Émeraude", "stce"],
  ["Българска Софтуерна Компания АД", "bsk"],
  ["Қазақ Цифрлық Шешімдер ЖШС", "kazdigital"],
  ["საქართველოს ღრუბლოვანი სერვისები", "geo-cloud"],
  ["Հայկական Տեխնոլոգիական Կենտրոն", "armtech"],
  ["Ethio Zemen Software PLC (ዘመን ሶፍትዌር)", "zemen-software"],
  ["Kampuni ya Teknolojia ya Kilimanjaro", "kilimanjaro-tech"],
];
const longOrgs = [
  ["The Royal Northern Institute for Advanced Computational Linguistics and Applied Language Technology", "rniacl"],
  ["International Consortium for Open Standards in Maritime Logistics and Port Automation", "icosmlpa"],
  ["Department of Digital Transformation, Innovation and Public Service Modernisation", "ddtipsm"],
  ["Anderson, Whitfield, Okonkwo, Ramachandran & Partners LLP", "awor"],
  ["Mitsuhara-Lindqvist Joint Venture for Sustainable Offshore Wind Infrastructure Holdings Ltd.", "mlwind"],
  ["Federal Office for the Coordination of Cross-Border Railway Signalling Interoperability", "focbrsi"],
  ["Supercalifragilistic Hyperconverged Infrastructure-as-a-Service Platform Engineering Collective", "shipec"],
  ["Zentralverband der Softwareentwicklungsdienstleistungsunternehmen e.V.", "zvsdu"],
];
const shortOrgs = [
  ["X2", "x2"],
  ["Io", "io-hq"],
  ["Ø", "oe"],
  ["42", "fortytwo"],
  ["N+1", "nplus1"],
  ["Q", "q-co"],
  ["ab", "ab-co"],
  ["7G", "seveng"],
  ["&yet", "andyet-co"],
  ["__init__", "dunder-init"],
];

const orgNames = {
  employer: () =>
    weighted([
      [() => `${one(brands)} ${one(sectors)}`, 30],
      [() => `${one(brands)} ${one(sectors)} ${one(legal)}`, 12],
      [() => `${one(surnames)} ${one(sectors)}`, 8],
      [() => `${one(surnames)} & ${one(surnames)}`, 4],
      [() => `${one(surnames)} ${one(legal)}`, 5],
      [() => one(institutions)(), 14],
      [() => `${acronym()} ${one(["Group", "Holdings", "Industries", "International", "Partners", "Global", "Corp.", "Systems"])}`, 6],
      [() => one(foreignOrgs), 11],
      [() => one(longOrgs), 2],
      [() => one(shortOrgs), 2],
      [() => `${one(brands)}${one(brands).toLowerCase()}`, 6],
    ])(),
  startup: () =>
    weighted([
      [() => coined(), 18],
      [() => `${coined()}.ai`, 9],
      [() => `${coined()}.io`, 6],
      [() => `${coined()}ly`, 6],
      [() => `${coined()} Labs`, 9],
      [() => `${coined()} HQ`, 4],
      [() => `get${coined()}`, 4],
      [() => `${coined()} (YC ${one(["W", "S"])}${int(19, 26)})`, 5],
      [() => coined().toLowerCase(), 6],
      [() => `${one(brands)}${one(brands).toLowerCase()}`, 8],
      [() => `${coined()} ${one(["AI", "Health", "Pay", "Bio", "Robotics", "Climate", "Cloud", "Security"])}`, 14],
      [() => `Stealth ${one(["fintech", "AI", "biotech", "climate", "devtools", "healthtech"])} startup (${one(cities)})`, 4],
      [() => `${one(surnames)}${one(["ware", "ify", "base", "stack", "works"])}`, 7],
    ])(),
  recruiting: () =>
    one([
      () => `${one(surnames)} & ${one(surnames)} Talent`,
      () => `${one(brands)} Search Partners`,
      () => `${one(surnames)} Executive Search`,
      () => `TalentBridge ${one(places)}`,
      () => `${one(brands)} Staffing`,
      () => `${one(surnames)} Associates`,
      () => `${one(brands)} Recruitment ${one(legal)}`,
      () => `${one(cities)} Tech Recruiters`,
      () => `Hire${coined()}`,
      () => `${one(brands)} People`,
      () => `${one(regions)} Talent Collective`,
    ])(),
  agency: () =>
    one([
      () => `${one(brands)} Digital`,
      () => `${one(brands)} Creative`,
      () => `Studio ${one(brands)}`,
      () => `${one(surnames)} + ${one(surnames)}`,
      () => `${one(brands)} Consulting`,
      () => `${one(brands)} Dev Shop`,
      () => `${coined()} Agency`,
      () => `${one(brands)} & ${one(brands)}`,
      () => `Bureau ${one(surnames)}`,
    ])(),
  academy: () =>
    one([
      () => `${one(brands)} Coding Bootcamp`,
      () => `${one(cities)} School of Data`,
      () => `${coined()} Academy`,
      () => `Code${one(brands)}`,
      () => `${one(places)} Tech Academy`,
      () => `${one(brands)} Institute`,
      () => `Bootcamp ${coined()}`,
      () => `${one(techs)} Career Accelerator`,
      () => `Escuela de Programación ${one(brands)}`,
      () => `École ${coined()}`,
    ])(),
  course: () =>
    one([
      () => `${one(techs)} Specialization`,
      () => `Intro to ${one(techs)}`,
      () => `${one(techs)} Nanodegree`,
      () => `CS${int(100, 699)}: ${one(topics)}`,
      () => `${one(techs)} in ${int(4, 16)} Weeks`,
      () => `Advanced ${one(techs)}`,
      () => `${one(techs)} Masterclass (${coined()})`,
      () => `${one(techs)} Professional Certificate`,
      () => `The Complete ${one(techs)} Course ${int(2024, 2027)}`,
      () => `Workshop: ${one(topics)}`,
    ])(),
  association: () =>
    one([
      () => `${one(regions)} Association of ${one(professions)}`,
      () => `${one(professions)} Guild of ${one(places)}`,
      () => `Society for ${one(topics)}`,
      () => `Women in ${one(techs)} ${one(cities)}`,
      () => `${one(places)} Chamber of Commerce`,
      () => `International ${one(techs)} Federation`,
      () => `${one(regions)} ${one(techs)} Alliance`,
      () => `Union of ${one(professions)}`,
      () => `${one(regions)} Open Source Foundation`,
    ])(),
  community: () =>
    one([
      () => `${one(cities)} ${one(techs)} Meetup`,
      () => `${one(techs)} Users Group ${one(cities)}`,
      () => `${one(cities).replace(/\s/g, "")}.js`,
      () => `Py${one(cities).replace(/\s/g, "")}`,
      () => `DevOps Days ${one(cities)}`,
      () => `${one(techs)} Discord`,
      () => `r/${slug(one(topics)).replace(/-/g, "")}`,
      () => `${one(cities)} Hack Night`,
      () => `Tech Founders ${one(cities)}`,
      () => `${one(techs)} Slack Community`,
      () => `${one(cities)} Data Science Club`,
      () => `#${slug(one(topics))} (IRC)`,
    ])(),
};
const kindPattern = (name) =>
  /startup|scale-?up/i.test(name)
    ? "startup"
    : /recruit|staffing|headhunt/i.test(name)
      ? "recruiting"
      : /agency|consultanc|studio/i.test(name)
        ? "agency"
        : /academy|bootcamp|school|universit/i.test(name)
          ? "academy"
          : /course|class|program/i.test(name)
            ? "course"
            : /associat|society|union|guild/i.test(name)
              ? "association"
              : /communit|meetup|club|group/i.test(name)
                ? "community"
                : "employer";
const kindWeights = { employer: 42, startup: 20, recruiting: 8, agency: 6, academy: 6, course: 5, association: 5, community: 8 };
const orgKinds = options("organization-kinds").map((option) => [option, kindWeights[kindPattern(option.name)]]);
const domainEnds = {
  employer: [
    ".example.com",
    ".example",
    ".co.example",
    ".example.net",
    ".de.example",
    ".fr.example",
    ".co.uk.example",
    ".jp.example",
    ".com.br.example",
    ".in.example",
    ".group.example",
    ".co.il.example",
  ],
  startup: [".ai.example", ".io.example", ".example", ".app.example", ".dev.example", ".so.example", ".xyz.example"],
  recruiting: [".example.com", ".careers.example", ".jobs.example"],
  agency: [".studio.example", ".agency.example", ".example.com"],
  academy: [".academy.example", ".edu.example", ".school.example"],
  course: [".courses.example", ".edu.example", ".learn.example"],
  association: [".example.org", ".org.example", ".ngo.example"],
  community: [".example.org", ".community.example", ".dev.example", ".club.example"],
};
function shortSlug(value) {
  if (value.length <= 28) return value;
  const initials = value
    .split("-")
    .map((word) => word[0])
    .join("");
  return initials.length >= 3 ? initials : value.slice(0, 28).replace(/-+$/, "");
}

function makeOrg() {
  const kind = orgKinds.length ? weighted(orgKinds) : null;
  const pattern = kind ? kindPattern(kind.name) : "employer";
  for (let attempt = 0; attempt < 300; attempt++) {
    const made = orgNames[pattern]();
    let [name, given] = Array.isArray(made) ? made : [made];
    if (attempt > 60) name = `${name} ${one(places)}`;
    const key = name.toLowerCase();
    if (usedNames.organizations.has(key)) continue;
    usedNames.organizations.add(key);
    const short = shortSlug((given ?? slug(name)) || `org-${d(5)}`);
    const label = short.replace(/-/g, chance(0.6) ? "" : "-") || short;
    return { name, kind, slug: short, domain: `${pattern === "startup" && chance(0.15) ? "get" : ""}${label}${one(domainEnds[pattern])}` };
  }
  throw new Error("could not make a unique organization name");
}

const now = Date.now();
const dayMs = 86_400_000;
const months = s("January February March April May June July August September October November December");
const weekdays = s("Monday Tuesday Wednesday Thursday Friday");
const events = p(
  "a meetup|PyCon|a JSConf afterparty|a university alumni dinner|a hackathon|a friend's wedding|a climbing gym|an open source sprint|a DevOps Days hallway|a recruiting fair|an online AMA|a product launch|a book club|a co-working space",
);
const teams = p("platform|payments|growth|data|infrastructure|mobile|search|security|developer experience|machine learning|billing|core product|design systems");
const hobbies = p("bouldering|sourdough|long-distance cycling|chess|trail running|film photography|board games|sailing|jazz piano|football|gardening|mechanical keyboards");
const channels = p("WhatsApp|Signal|LinkedIn messages|a quick call|Telegram|Slack DMs|text messages");
const cultureNotes = p(
  "long hours before releases|strong mentoring|slow promotions|great parental leave|a lot of reorganizations|friendly code reviews|unclear roadmap|generous learning budget|heavy on-call|very flat hierarchy|political leadership team|excellent documentation culture",
);
const ranges = [
  () => `${int(70, 140)}k to ${int(150, 260)}k`,
  () => `€${int(55, 95)}k plus bonus`,
  () => `£${int(60, 120)},000`,
  () => `${int(18, 45)}k a month`,
  () => `around ${int(90, 180)}k base with equity`,
  () => `¥${int(6, 14)}M`,
];
const tokens = {
  n: () => String(int(2, 9)),
  dayn: () => String(int(1, 28)),
  month: () => one(months),
  weekday: () => one(weekdays),
  topic: () => one(topics),
  event: () => one(events),
  city: () => one(cities),
  team: () => one(teams),
  hobby: () => one(hobbies),
  tool: () => one(techs),
  channel: () => one(channels),
  culture: () => one(cultureNotes),
  range: () => one(ranges)(),
};
const sentences = {
  contacts: [
    "Met at {event} in {month}. We talked about {topic} for almost an hour.",
    "Very responsive, usually replies within {n} days.",
    "Prefers {channel} over email.",
    "Used to work at {o} before the current role.",
    "Works closely with {c}; said to mention their name.",
    "Knows the {team} team well and offered to pass my CV along.",
    "Follow up after {month} {dayn}.",
    "Big fan of {hobby}; good small-talk topic.",
    "Was on the hiring panel for a {topic} role last year.",
    "Sent me a list of open roles on {weekday}.",
    "Said the interview loop has {n} rounds, the last one with the VP.",
    "Not hiring right now, but will ping me when headcount opens.",
    "Recommended reading up on {topic} before applying.",
    "We overlapped at {o} for about {n} months.",
    "Introduced by {c} over coffee in {city}.",
    "Timezone is tricky: only free after 17:00 {city} time.",
    "Mentor figure. Gave honest feedback on my portfolio.",
    "Careful: left the last conversation on read for {n} weeks.",
    "Moving to {city} in {month}; may change teams.",
    "Runs the {tool} guild internally and speaks at meetups.",
  ],
  organizations: [
    "Hiring freeze lifted in {month}; {n} open roles on the careers page.",
    "Interview process: recruiter screen, take-home, then {n} onsite rounds.",
    "Reviews mention {culture}.",
    "Roughly {n}0 engineers, split across {city} and {city}.",
    "Compensation bands are public, which is rare.",
    "Competes with {o} in the {topic} space.",
    "Raised a round in {month}; growing the {team} team.",
    "Stack is mostly {tool} with some legacy {tool}.",
    "Office is a {n}-minute walk from the station. Hybrid, {n} days in.",
    "Known for slow replies: expect {n} weeks between steps.",
    "Sponsors visas; relocation package confirmed by a recruiter.",
    "Layoffs reported in {month}; ask about runway.",
    "Engineering blog is good, especially the posts on {topic}.",
    "Partnered with {o} on a joint product.",
    "Remote-first since 2021, yearly offsite in {city}.",
    "Applied once before in {month}; rejected after the take-home.",
    "Typical offer: {range}.",
    "{c} says the {team} team is the one to join.",
  ],
  applications: [
    "Applied through the careers page. Recruiter is {c}.",
    "Take-home due {month} {dayn}: build a small {topic} service.",
    "System design round with {c} went well.",
    "Comp range mentioned on the call: {range}.",
    "Waiting on feedback since {month} {dayn}.",
    "Ask about {topic} and on-call.",
    "Referred by {c}, who used to work at {o}.",
    "Second round is a pairing session in {tool}.",
    "Hiring manager seemed keen; said the decision comes in {n} days.",
    "Role reports into the {team} team.",
    "Posting was taken down on {weekday}; still in process.",
    "Need to send references by {month} {dayn}.",
    "Offer would need to beat the one from {o}.",
    "Culture interview: prepare stories about {topic}.",
    "They want a start date in {month}.",
    "Rescheduled twice. Next slot {weekday} at 10:00 {city} time.",
    "Recruiter mentioned {culture}.",
    "Relocation to {city} is on the table.",
  ],
};
const bullets = [
  "Read their engineering blog",
  "Prepare questions about {topic}",
  "Brush up on {tool}",
  "Good: {culture}",
  "Bad: {culture}",
  "Send a thank-you note",
  "Check salary data for {city}",
  "Ask {c} for an intro",
  "Update CV with the {topic} project",
  "Research {o}",
  "Book time off for the onsite",
  "Review notes from {event}",
];
const listTitles = ["Prep", "Pros and cons", "Next steps", "To do", "Open questions", "What I learned"];
const multilingual = [
  "Hablamos en español; prefiere WhatsApp antes que el correo.",
  "Wir haben uns auf der Konferenz in Hamburg kennengelernt.",
  "Entretien prévu la semaine prochaine, à confirmer.",
  "לחזור אליהם אחרי החגים.",
  "来週フォローアップする。",
  "下周再跟进，等HR回复。",
  "Отправить резюме до пятницы.",
  "المقابلة القادمة يوم الثلاثاء.",
  "Volgende week terugbellen over het aanbod.",
  "Enviar portfólio atualizado até sexta-feira.",
  "다음 주에 다시 연락하기로 함.",
  "Spotkanie przełożone na przyszły tydzień.",
];
const questions = [
  "How is on-call shared?",
  "How big is the team, and how do they review code?",
  "What does the first 90 days look like?",
  "Why is the role open?",
  "How are promotions decided?",
  "What is the deploy cadence?",
  "How much of the roadmap is fixed for the year?",
  "Who would I pair with most?",
  "What happened to the last person in this role?",
  "Is the salary band public internally?",
  "How do you handle incidents and postmortems?",
  "What is the remote policy in practice?",
  "Which parts of the stack are being rewritten?",
  "How is performance reviewed?",
  "What would make someone fail in this role?",
];
const generalLines = [
  "Checked in {month}.",
  "Needs a second look.",
  "Confirmed by email.",
  "See the thread from {weekday}.",
  "Waiting on a reply.",
  "Agreed during the call in {city}.",
  "Details in the shared doc.",
  "Numbers are approximate.",
];
const shortPhrases = ["See notes", "TBD", "Ask recruiter", "Updated last quarter", "Confirmed by email", "Via a friend", "Needs checking", "From their website", "Second-hand info", "Pending"];
const jobTitles = p(
  "Staff Engineer|Engineering Manager|Senior Recruiter|Head of Talent|Product Designer|CTO|Founder & CEO|Data Scientist|Developer Advocate|Principal Engineer|VP Engineering|Technical Sourcer|People Partner|QA Lead",
);
const exchanges = s("NASDAQ NYSE LSE TSE FRA TSX ASX Euronext SIX TASE HKEX BSE");

const fillTokens = (template) => template.replace(/\{(\w+)\}/g, (match, key) => (key === "c" || key === "o" ? match : tokens[key]()));
const text = (value, marks) => (marks ? { type: "text", text: value, marks } : { type: "text", text: value });

function pickRecord(type, ctx) {
  const preferred = ctx.prefer?.[type] ?? [];
  const pool = pools[type];
  if (preferred.length && chance(0.7)) return one(preferred);
  return pool.length ? one(pool) : undefined;
}

function inline(template, ctx, marks) {
  const nodes = [];
  for (const piece of fillTokens(template).split(/(\{c\}|\{o\})/)) {
    if (piece === "{c}" || piece === "{o}") {
      const type = piece === "{c}" ? "contacts" : "organizations";
      const record = pickRecord(type, ctx);
      if (record) nodes.push({ type: "mention", attrs: { type, id: record.id, label: record.name } });
      else nodes.push(text(type === "contacts" ? "a contact" : "another company", marks));
    } else if (piece) nodes.push(text(piece, marks));
  }
  return nodes;
}

function merged(nodes) {
  const out = [];
  for (const node of nodes) {
    const last = out.at(-1);
    if (node.type === "text" && last?.type === "text" && JSON.stringify(last.marks ?? null) === JSON.stringify(node.marks ?? null)) last.text += node.text;
    else out.push({ ...node });
  }
  return out;
}

function paragraph(bank, ctx, count) {
  const nodes = [];
  for (const [index, template] of some(bank, count, count).entries()) {
    if (index > 0) nodes.push(text(" "));
    const marks = chance(0.08) ? [{ type: "bold" }] : chance(0.06) ? [{ type: "italic" }] : undefined;
    nodes.push(...inline(template, ctx, marks));
  }
  return { type: "paragraph", content: merged(nodes) };
}

function note(type, ctx) {
  const bank = sentences[type];
  const count = weighted([
    [1, 22],
    [2, 28],
    [3, 20],
    [4, 12],
    [5, 8],
    [6, 5],
    [int(12, 22), 2],
    [int(30, 45), 0.5],
  ]);
  const blocks = Array.from({ length: count }, () => paragraph(bank, ctx, int(1, 3)));
  if (chance(0.28)) {
    const items = some(bullets, 2, 6).map((item) => ({ type: "listItem", content: [{ type: "paragraph", content: merged(inline(item, ctx)) }] }));
    const title = one(listTitles);
    const lead = chance(0.5) ? { type: "heading", attrs: { level: one([2, 3]) }, content: [text(title)] } : { type: "paragraph", content: [text(`${title}:`, [{ type: "bold" }])] };
    const list = chance(0.75) ? { type: "bulletList", content: items } : { type: "orderedList", attrs: { start: 1 }, content: items };
    blocks.splice(int(1, blocks.length), 0, lead, list);
  }
  if (chance(0.08)) blocks.push({ type: "paragraph", content: [text(one(multilingual))] });
  if (chance(0.05)) blocks.push({ type: "blockquote", content: [paragraph(bank, ctx, 1)] });
  return { type: "doc", content: blocks };
}

function urlFor(label, ctx) {
  const short = ctx.slug ?? "company";
  const domain = ctx.domain ?? "example.com";
  const l = label.toLowerCase();
  const person = ctx.type === "contacts";
  if (/linkedin/.test(l)) {
    if (!person) return `https://www.linkedin.com/company/${short}-example`;
    return chance(0.7) ? `https://www.linkedin.com/in/${ctx.f}-${ctx.l || "x"}-${hex(8)}` : `https://www.linkedin.com/in/${ctx.handle.replace(/[._]/g, "-")}-example`;
  }
  if (/glassdoor/.test(l)) return `https://www.glassdoor.com/Overview/Working-at-${short}-example`;
  if (/career|jobs/.test(l))
    return one([`https://careers.${domain}`, `https://${domain}/careers`, `https://jobs.${domain}`, `https://www.${domain}/about/careers`, `https://${domain}/join-us`, `https://${domain}/en/jobs`]);
  if (/posting|job|listing|advert|opening/.test(l)) {
    const role = slug(ctx.roleName ?? "engineer") || "role";
    return one([
      `https://careers.${domain}/jobs/${d(int(5, 8))}`,
      `https://${domain}/careers/${role}-${d(6)}`,
      `https://boards.greenhouse.example/${short}/jobs/${d(7)}`,
      `https://jobs.lever.example/${short}/${randomUUID()}`,
      `https://${short}.workday.example/en-US/External/job/${role}_R-${d(5)}`,
      `https://apply.workable.example/${short}/j/${hex(10).toUpperCase()}/`,
      `https://jobs.ashby.example/${short}/${randomUUID()}`,
      `https://www.${domain}/en/company/careers/open-positions/${role}?ref=${one(["linkedin", "newsletter", "referral", "meetup"])}&gh_jid=${d(7)}`,
    ]);
  }
  if (person) {
    const handle = ctx.handle.replace(/[._]/g, "");
    return one([
      `https://${handle}.example`,
      `https://${handle}.dev.example`,
      `https://github.example/${ctx.handle.replace(/_/g, "-")}`,
      `https://${ctx.f}.blog.example`,
      `https://medium.example/@${ctx.handle}`,
      `https://${ctx.l || ctx.f}.me.example/about`,
      `https://www.${handle}.example/portfolio`,
    ]);
  }
  if (/website|site|home|web|url/.test(l)) return one([`https://www.${domain}`, `https://${domain}`, `https://www.${domain}/en`, `http://${domain}`, `https://${domain}/about`]);
  return `https://${domain}/${slug(label) || "page"}`;
}

function emailFor(label, ctx) {
  if (ctx.type === "contacts") return `${ctx.handle}@${one(personalDomains)}`;
  const l = label.toLowerCase();
  const box = /hr|people|talent|recruit|hiring/.test(l)
    ? one(["hr", "people", "talent", "recruiting", "careers", "jobs", "hiring", "personal", "rrhh", "bewerbung", "recrutement"])
    : /press|media/.test(l)
      ? "press"
      : one(["hello", "info", "contact", "office", "team"]);
  return `${box}@${ctx.domain ?? "example.com"}`;
}

function textFor(label, ctx) {
  const l = label.toLowerCase();
  if (/ticker|symbol|stock/.test(l)) {
    const letters =
      ascii(ctx.name ?? "")
        .replace(/[^A-Za-z]/g, "")
        .toUpperCase()
        .slice(0, int(2, 5)) || acronym();
    return chance(0.55) ? `${one(exchanges)}: ${letters}` : letters;
  }
  if (/title|position|job/.test(l)) return one(jobTitles);
  if (/city|address|office|hq|headquarter|based/.test(l)) return one(cities);
  return one(shortPhrases);
}

function longTextFor(label) {
  if (/question|ask/i.test(label)) return some(questions, 2, 6).join("\n");
  return some(generalLines, 1, 4).map(fillTokens).join("\n");
}

function numberFor(def) {
  const l = def.label.toLowerCase();
  let min = def.min ?? undefined;
  let max = def.max ?? undefined;
  if (min === undefined && max === undefined)
    [min, max] = /year|experience/.test(l)
      ? [0, 30]
      : /percent|%|score|match/.test(l)
        ? [0, 100]
        : /employee|headcount|people|size/.test(l)
          ? [1, 20000]
          : /rating|star|rank|closeness/.test(l)
            ? [1, 5]
            : [0, 100];
  else if (min === undefined) min = Math.min(0, max - 100);
  else if (max === undefined) max = min + 100;
  return int(Math.ceil(min), Math.floor(max));
}

function dateFor(def) {
  const l = def.label.toLowerCase();
  const [from, to] = /deadline|due|follow|next|start|interview|remind/.test(l) ? [-25, 100] : /birth/.test(l) ? [-20000, -8000] : /last|met|since|joined|applied/.test(l) ? [-700, 0] : [-240, 60];
  const day = new Date(now + int(from, to) * dayMs);
  if (!def.time) return day.toISOString().slice(0, 10);
  day.setUTCHours(int(6, 18), one([0, 0, 15, 30, 30, 45]), 0, 0);
  return day.toISOString();
}

function salary() {
  if (chance(0.68)) {
    const amount = weighted([
      [() => int(28, 60) * 1000, 18],
      [() => int(60, 150) * 1000, 45],
      [() => int(150, 320) * 1000, 25],
      [() => int(32, 65) * 10000, 5],
      [() => int(45000, 210000), 5],
      [() => int(18, 96) * 100000, 2],
    ])();
    return { amount, period: "year" };
  }
  return {
    amount: weighted([
      [() => int(18, 120) * 100, 55],
      [() => int(120, 320) * 100, 30],
      [() => int(2500, 28000), 10],
      [() => int(15, 90) * 10000, 5],
    ])(),
    period: "month",
  };
}

function optionFor(def, ctx) {
  const choices = options(def.list);
  if (!choices.length) return undefined;
  if (def.several) return some(choices, 1, Math.min(choices.length, chance(0.15) ? 8 : 4)).map((option) => option.id);
  const same = ctx.kindName && choices.find((option) => option.name.toLowerCase() === ctx.kindName.toLowerCase());
  return (same && chance(0.6) ? same : one(choices)).id;
}

function relationFor(def, ctx) {
  const preferred = ctx.prefer?.[def.target] ?? [];
  const pool = pools[def.target] ?? [];
  if (!pool.length && !preferred.length) return undefined;
  const pick = () => (preferred.length && (chance(0.7) || !pool.length) ? one(preferred) : one(pool));
  if (!def.several) return pick().id;
  const ids = new Set();
  const n = int(1, 3);
  for (let i = 0; i < 12 && ids.size < n; i++) ids.add(pick().id);
  return [...ids];
}

const unknownKinds = new Set();
function valueFor(def, ctx) {
  switch (def.kind) {
    case "text":
      return textFor(def.label, ctx);
    case "longText":
      return longTextFor(def.label);
    case "richText":
      return note(ctx.type, ctx);
    case "number":
      return numberFor(def);
    case "date":
      return dateFor(def);
    case "checkbox":
      return chance(0.5);
    case "url":
      return urlFor(def.label, ctx);
    case "email":
      return emailFor(def.label, ctx);
    case "phone":
      return phone();
    case "list":
      return optionFor(def, ctx);
    case "relation":
      return relationFor(def, ctx);
    case "salary":
      return salary();
    default:
      unknownKinds.add(def.kind);
      return undefined;
  }
}

function customValues(type, ctx, skip = () => false) {
  const values = {};
  for (const def of defs[type]) {
    if (skip(def)) continue;
    const value = valueFor(def, ctx);
    if (value !== undefined) values[def.id] = value;
  }
  return values;
}

const fillAtEnd = {
  organizations: (def) => def.kind === "relation" && def.target !== "organizations",
  contacts: (def) => def.kind === "relation" && def.target === "applications",
};

const stages = [...options("stages")].sort((a, b) => a.position - b.position);
function stagePath() {
  const of = (category) => stages.filter((stage) => stage.extras?.category === category);
  const open = of("open");
  const won = of("won");
  const lost = of("lost");
  const active = stages.filter((stage) => !["open", "won", "lost"].includes(stage.extras?.category));
  const path = [];
  if (open.length && chance(0.4)) path.push(one(open));
  if (path.length && chance(0.3)) return path;
  for (const stage of active) {
    path.push(stage);
    const r = random();
    if (r < 0.3) return path;
    if (r < 0.6 && lost.length) return [...path, one(lost)];
  }
  if (won.length && chance(0.4)) path.push(one(won));
  else if (lost.length) path.push(one(lost));
  if (!path.length && stages.length) path.push(one(stages));
  return path;
}

function historyTimes(count) {
  const gaps = Array.from({ length: count - 1 }, () => int(1, 24) * dayMs + int(0, 600) * 60_000);
  const last = now - (chance(0.5) ? int(2, 96) * 3_600_000 : int(4, count === 1 ? 330 : 150) * dayMs) - int(0, 59) * 60_000;
  let at = last - gaps.reduce((sum, gap) => sum + gap, 0);
  const times = [at];
  for (const gap of gaps) {
    at += gap;
    times.push(at);
  }
  return times.map((time) => new Date(Math.floor(time / 60_000) * 60_000).toISOString());
}

const started = Date.now();
const done = {
  organizations: 0,
  contacts: 0,
  applications: 0,
  interactions: 0,
  contactOrganizationLinks: 0,
  contactApplicationLinks: 0,
  stageHistoryEntries: 0,
  organizationsRelationsFilled: 0,
  contactsRelationsFilled: 0,
};
const samples = { organizations: [], contacts: [], applications: [], interactions: [] };
const tick = (key, total) => {
  done[key]++;
  if (done[key] % 100 === 0 || done[key] === total) console.log(`${key} ${done[key]}/${total} (${Math.round((Date.now() - started) / 1000)}s)`);
};
async function times(count, work) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, count) }, async () => {
      while (next < count) {
        const index = next++;
        await work(index);
      }
    }),
  );
}

console.log(JSON.stringify({ seed, dry, want, before, fields: Object.fromEntries(counted.map((type) => [type, defs[type].length])) }));

const locations = options("locations");
const fresh = { organizations: [], contacts: [], applications: [] };
await times(want.organizations, async () => {
  const org = makeOrg();
  const ctx = { type: "organizations", name: org.name, slug: org.slug, domain: org.domain };
  const values = {
    name: org.name,
    ...(org.kind && { kind: org.kind.id }),
    ...(locations.length && { location: one(locations).id }),
    notes: note("organizations", ctx),
    ...customValues("organizations", ctx, fillAtEnd.organizations),
  };
  if (samples.organizations.length < 2) samples.organizations.push(values);
  const record = await written("POST", "/api/entities/organizations", values);
  const entry = { id: record.id, name: org.name, slug: org.slug, domain: org.domain };
  pools.organizations.push(entry);
  fresh.organizations.push(entry);
  tick("organizations", want.organizations);
});

const contactKinds = options("contact-kinds");
const roles = options("roles");
const orgContacts = new Map();
const busyEmployers = pools.organizations.length ? some(pools.organizations, 30, 60) : [];
await times(want.contacts, async () => {
  const person = makePerson();
  const kind = contactKinds.length ? one(contactKinds) : null;
  const employers = busyEmployers.length ? [chance(0.25) ? one(busyEmployers) : one(pools.organizations)] : [];
  if (employers.length && chance(0.18)) employers.push(...some(pools.organizations, 1, chance(0.2) ? 2 : 1).filter((org) => org !== employers[0]));
  const handle = handleOf(person);
  const personal = kind && /friend|family|personal/i.test(kind.name);
  const ctx = {
    type: "contacts",
    name: person.name,
    f: person.f,
    l: person.l,
    handle,
    kindName: kind?.name,
    slug: employers[0]?.slug,
    domain: employers[0]?.domain,
    prefer: { organizations: employers },
  };
  const values = {
    name: person.name,
    ...(kind && { kind: kind.id }),
    email: `${handle}@${personal || !employers.length ? one(personalDomains) : employers[0].domain}`,
    phone: phone(),
    notes: note("contacts", ctx),
    ...customValues("contacts", ctx, fillAtEnd.contacts),
  };
  if (samples.contacts.length < 2) samples.contacts.push(values);
  const record = await written("POST", "/api/entities/contacts", values);
  const entry = { id: record.id, name: person.name };
  pools.contacts.push(entry);
  fresh.contacts.push(entry);
  for (const org of employers) {
    const same = kind && roles.find((role) => role.name.toLowerCase() === kind.name.toLowerCase());
    const role = roles.length ? (same && chance(0.6) ? same : one(roles)) : null;
    await call("POST", "/api/links/contact-organizations", { contactId: record.id, organizationId: org.id, ...(role && { roleId: role.id }) });
    orgContacts.set(org.id, [...(orgContacts.get(org.id) ?? []), entry]);
    done.contactOrganizationLinks++;
  }
  tick("contacts", want.contacts);
});

const hiringRoles = options("hiring-roles");
const busyOrgs = pools.organizations.length ? some(pools.organizations, 40, 80) : [];
if (want.applications && !pools.organizations.length) throw new Error("an Application needs an Organization, and there is none");
await times(want.applications, async () => {
  const org = chance(0.35) ? one(busyOrgs) : one(pools.organizations);
  const role = roles.length ? one(roles) : null;
  const path = stagePath();
  const people = orgContacts.get(org.id) ?? [];
  const ctx = { type: "applications", name: org.name, slug: org.slug, domain: org.domain, roleName: role?.name, prefer: { contacts: people, organizations: [org] } };
  const values = {
    organization: org.id,
    ...(role && { role: role.id }),
    ...(path.length && { stage: path[0].id }),
    notes: note("applications", ctx),
    ...customValues("applications", ctx),
  };
  if (samples.applications.length < 2) samples.applications.push(values);
  const record = await written("POST", "/api/entities/applications", values);
  pools.applications.push({ id: record.id, name: org.name });

  if (path.length) {
    const url = `/api/entities/applications/${record.id}/stage-history`;
    const [first] = await call("GET", url);
    const at = historyTimes(path.length);
    await call("PATCH", `${url}/${first.id}`, { enteredAt: at[0] });
    for (let i = 1; i < path.length; i++) await call("POST", url, { stageId: path[i].id, enteredAt: at[i] });
    done.stageHistoryEntries += path.length;
  }

  const linked = new Set();
  const wanted = Math.min(
    weighted([
      [1, 50],
      [2, 35],
      [3, 15],
    ]),
    pools.contacts.length,
  );
  for (let i = 0; i < 20 && linked.size < wanted; i++) linked.add(people.length && chance(0.6) ? one(people) : one(pools.contacts));
  for (const person of linked) {
    const hiringRole = hiringRoles.length && chance(0.9) ? one(hiringRoles) : null;
    await call("POST", "/api/links/contact-applications", { contactId: person.id, applicationId: record.id, ...(hiringRole && { roleId: hiringRole.id }) });
    done.contactApplicationLinks++;
  }
  fresh.applications.push({ id: record.id, organization: org, contacts: [...linked] });
  tick("applications", want.applications);
});

for (const type of ["organizations", "contacts"]) {
  const waiting = defs[type].filter(fillAtEnd[type]);
  if (!waiting.length || !fresh[type].length) continue;
  const list = fresh[type];
  await times(list.length, async (index) => {
    const record = list[index];
    const ctx = { type, name: record.name, selfId: record.id, prefer: type === "organizations" ? { contacts: orgContacts.get(record.id) ?? [] } : {} };
    const values = {};
    for (const def of waiting) {
      const value = valueFor(def, ctx);
      if (value !== undefined) values[def.id] = value;
    }
    if (Object.keys(values).length) await call("PATCH", `/api/entities/${type}/${record.id}`, values);
    tick(`${type}RelationsFilled`, list.length);
  });
}

const mediums = options("mediums");
const interactionLinks = () => {
  const r = random();
  if (fresh.applications.length && (r < 0.6 || !(fresh.contacts.length + fresh.organizations.length))) {
    const app = one(fresh.applications);
    const people = app.contacts.length && chance(0.75) ? some(app.contacts, 1, 2) : [];
    return {
      applications: [app.id],
      ...(people.length && { contacts: people.map((person) => person.id) }),
      ...(chance(0.3) && { organizations: [app.organization.id] }),
      ctx: { prefer: { contacts: app.contacts, organizations: [app.organization] } },
    };
  }
  if (fresh.contacts.length && (r < 0.9 || !fresh.organizations.length)) {
    const person = one(fresh.contacts);
    return { contacts: [person.id], ctx: { prefer: { contacts: [person] } } };
  }
  const org = one(fresh.organizations);
  return { organizations: [org.id], ctx: { prefer: { organizations: [org] } } };
};
const occurredAt = () => {
  const day = now + (chance(0.08) ? int(1, 20) : -int(0, 400)) * dayMs;
  const at = new Date(day);
  at.setUTCHours(int(6, 19), one([0, 0, 15, 30, 45]), 0, 0);
  return at.toISOString();
};
const interactionCount = fresh.applications.length + fresh.contacts.length + fresh.organizations.length ? want.interactions : 0;
await times(interactionCount, async () => {
  const { ctx: links, ...linked } = interactionLinks();
  const kind = weighted([
    ["message", 55],
    ["call", 25],
    ["meeting", 20],
  ]);
  const ctx = { type: "interactions", ...links };
  const values = {
    occurredAt: occurredAt(),
    kind,
    direction: kind !== "meeting" && chance(0.45) ? "incoming" : "outgoing",
    ...(mediums.length && chance(0.7) && { medium: one(mediums).id }),
    ...linked,
    ...(chance(0.45) && { notes: note(linked.applications ? "applications" : linked.contacts ? "contacts" : "organizations", ctx) }),
    ...customValues("interactions", ctx),
  };
  if (samples.interactions.length < 2) samples.interactions.push(values);
  await written("POST", "/api/entities/interactions", values);
  tick("interactions", interactionCount);
});

if (verbose) {
  console.log(
    "organization names:",
    fresh.organizations
      .slice(0, 40)
      .map((record) => record.name)
      .join(" | "),
  );
  console.log(
    "contact names:",
    fresh.contacts
      .slice(0, 60)
      .map((record) => record.name)
      .join(" | "),
  );
  for (const type of counted) console.log(`sample ${type}:`, JSON.stringify(samples[type][0]));
}
const after = {};
if (!dry) for (const type of counted) after[type] = (await call("GET", `/api/entities/${type}`)).length;
console.log(JSON.stringify({ seed, dry, created: done, before, after, unknownKinds: [...unknownKinds], stats, seconds: Math.round((Date.now() - started) / 1000) }));
