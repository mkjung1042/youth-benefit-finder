// 매칭 정확도 표본 만들기: 예시 인물 5명 × 정책 전체를 앱과 같은 규칙(match.js)으로 매칭한 뒤
// "맞음" 20쌍 + "안 맞음" 20쌍을 무작위로 뽑아 docs/accuracy/sample.csv로 저장해요.
// - 시드가 고정이라 같은 데이터로 다시 돌리면 같은 표본이 나와요.
// - 인물마다 "맞음" 4쌍 + "안 맞음" 4쌍씩 뽑아요 (한 사람에게 몰리지 않게).
// - 관심 분야는 자격이 아니라 고르는 취향이라 빼고 매칭해요. "안 맞음"이 관심 분야 차이로 채워지지 않게요.
// - 마감이 지났는지는 오늘이 아니라 데이터를 만든 날 기준으로 봐요 (다시 돌려도 같은 결과).
// - 원문 자격은 tmp/youth-all.json(온통청년 원본)에서 읽어요. 없으면 npm run sync 또는 node scripts/fetch-policies.js.
// 사용: node scripts/accuracy-sample.js
// 검증용 표본: node scripts/accuracy-sample.js --seed 20261228 --only 맞음 --exclude sample.csv --out holdout.csv
// - --seed: 시드 (기본 20261227)   --only 맞음|안 맞음: 한쪽만 인물마다 4쌍씩 (20쌍)
// - --exclude: docs/accuracy/의 다른 표본에 나온 정책은 빼요 (같은 정책을 다른 인물로 다시 보는 것도 빼서, 새 정책만).
//   표본 안에서도 같은 정책이 두 번 나오지 않게 해요
// - --out: docs/accuracy/ 아래 파일 이름 (기본 sample.csv)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";

const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
const ONLY = arg("--only", null), OUT_NAME = arg("--out", "sample.csv"), EXCLUDE = arg("--exclude", null);
if (ONLY && !["맞음", "안 맞음"].includes(ONLY)) { console.log('❌ --only는 "맞음" 또는 "안 맞음"이에요'); process.exit(1); }

await import("../public/js/match.js");
const M = globalThis.YbfMatch;

const SEED = Number(arg("--seed", 20261227));
const PER_PERSON = 4; // 인물 5명 × 4 = 20쌍씩
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const RAW_FILE = new URL("../tmp/youth-all.json", import.meta.url);
if (!existsSync(RAW_FILE)) { console.log("❌ tmp/youth-all.json이 없어요. node scripts/fetch-policies.js 로 먼저 받아 주세요"); process.exit(1); }

const live = read("../public/data/policies-live.json");
const personas = read("../public/data/personas.json");
const regions = read("../public/data/regions.json");
const raw = new Map(read("../tmp/youth-all.json").policies.map((p) => [p.plcyNo, p]));
M.setRegions(regions);

// 앱과 같은 범위: 데이터를 만든 날(한국 시간) 기준으로 마감이 지나지 않은 정책
const baseDay = new Date(new Date(live.builtAt).getTime() + 9 * 3600e3).toISOString().slice(0, 10);
// --exclude: 다른 표본에 나온 정책 (상세 주소의 정책 번호로 찾아요)
const excluded = new Set();
if (EXCLUDE) {
  const file = new URL(`../docs/accuracy/${EXCLUDE}`, import.meta.url);
  if (!existsSync(file)) { console.log(`❌ docs/accuracy/${EXCLUDE}가 없어요`); process.exit(1); }
  for (const m of readFileSync(file, "utf8").matchAll(/ythPlcyDetail\/(\d+)/g)) excluded.add(m[1]);
}
const excludedFromFile = excluded.size;
const policies = live.policies
  .filter((p) => !/^\d{4}-\d{2}-\d{2}$/.test(p.deadline || "") || p.deadline >= baseDay)
  .filter((p) => !excluded.has(p.id))
  .sort((a, b) => a.id.localeCompare(b.id));

// ---------- 시드 고정 난수 (mulberry32) ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(SEED);
function pick(list, n) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}

// ---------- 인물 → 앱이 쓰는 사용자 값 (app.js의 페르소나 버튼과 같게) ----------
const toUser = (p) => ({
  hhSize: 1, hhIncome: null, school: "", marriage: "", housing: "", tags: [], showAll: false, sigungu: "",
  ...p, sido: p.region, job: p.employment, interests: []
});
const won = (n) => Number(n).toLocaleString();
function personLine(p) {
  const gu = M.sigunguName(p.sigungu);
  const hh = p.hhIncome != null ? ` (${p.hhSize}인 가구 ${won(p.hhIncome)}만 원)` : "";
  return `${p.name} · ${p.age}세 · ${p.region}${gu ? " " + gu : ""} · ${p.employment} · 연소득 ${won(p.income)}만 원${hh} · ${p.housing}`;
}

// ---------- 원문 자격 (온통청년 코드는 온통청년 화면의 이름으로) ----------
const JOB = { "0013001": "재직자", "0013002": "자영업자", "0013003": "미취업자", "0013004": "프리랜서", "0013005": "일용근로자", "0013006": "(예비)창업자", "0013007": "단기근로자", "0013008": "영농종사자", "0013009": "기타", "0013010": "제한없음" };
const SCHOOL = { "0049001": "고졸 미만", "0049002": "고교 재학", "0049003": "고졸 예정", "0049004": "고교 졸업", "0049005": "대학 재학", "0049006": "대졸 예정", "0049007": "대학 졸업", "0049008": "석·박사", "0049009": "기타", "0049010": "제한없음" };
const SBIZ = { "0014001": "중소기업", "0014002": "여성", "0014003": "기초생활수급자", "0014004": "한부모가정", "0014005": "장애인", "0014006": "농업인", "0014007": "군인", "0014008": "지역인재", "0014009": "기타", "0014010": "제한없음" };
const MARRIAGE = { "0055001": "기혼", "0055002": "미혼", "0055003": "제한없음" };
const clean = (s) => String(s ?? "").replace(/\p{Co}/gu, " ").replace(/\s+/g, " ").trim();
const codes = (s) => clean(s).split(",").map((x) => x.trim()).filter(Boolean);
const names = (s, map) => codes(s).map((c) => map[c] || c).join(", ") || "(비어 있음)";

const ZIP_NAME = new Map();
for (const [sido, list] of Object.entries(regions.sigungu)) for (const [c, n] of list) ZIP_NAME.set(c, `${sido} ${n}`);
for (const [now, olds] of Object.entries(regions.oldCodes)) for (const o of olds) if (!ZIP_NAME.has(o)) ZIP_NAME.set(o, ZIP_NAME.get(now) || o);
for (const [c, sido] of Object.entries(regions.wholeSido)) ZIP_NAME.set(c, `${sido} 전체`);
function regionText(zipCd) {
  const list = codes(zipCd);
  if (!list.length) return "(비어 있음)";
  const sidos = new Set(list.map((z) => z.slice(0, 2)));
  if (sidos.size >= 15) return `시·군·구 코드 ${list.length}개(시·도 ${sidos.size}곳, 사실상 전국)`;
  const shown = list.slice(0, 6).map((z) => ZIP_NAME.get(z) || z).join(", ");
  return list.length > 6 ? `${shown} 외 ${list.length - 6}곳` : shown;
}
function incomeText(r) {
  if (r.earnCndSeCd === "0043002") return `연소득 ${clean(r.earnMinAmt) || 0}~${clean(r.earnMaxAmt) || 0}만 원`;
  if (r.earnCndSeCd === "0043003") return `기타: ${clean(r.earnEtcCn) || "(비어 있음)"}`;
  return "무관";
}
function rawQualification(r) {
  if (!r) return "(원문 없음)";
  const parts = [
    `나이: ${clean(r.sprtTrgtMinAge) || "-"}~${clean(r.sprtTrgtMaxAge) || "-"}세 (연령 제한 여부 코드 ${clean(r.sprtTrgtAgeLmtYn) || "-"})`,
    `지역: ${regionText(r.zipCd)}`,
    `소득: ${incomeText(r)}`,
    `취업 상태: ${names(r.jobCd, JOB)}`,
    `학력: ${names(r.schoolCd, SCHOOL)}`,
    `특화 대상: ${names(r.sbizCd, SBIZ)}`,
    `혼인: ${MARRIAGE[r.mrgSttsCd] || "(비어 있음)"}`
  ];
  const extra = clean(r.addAplyQlfcCndCn), no = clean(r.ptcpPrpTrgtCn);
  if (extra) parts.push(`추가 자격: ${extra}`);
  if (no) parts.push(`참여 제한: ${no}`);
  return parts.join(" | ");
}

// ---------- 매칭하고 뽑기 ----------
const rows = [];
let total = { match: 0, miss: 0, hidden: 0 };
for (const person of personas) {
  const user = toUser(person);
  const match = [], miss = [];
  for (const p of policies) {
    const r = M.check(user, p);
    if (r.ok) match.push({ p, why: [...r.reasons, ...r.warns].join(" / ") || "제한 조건 없음" });
    else if (r.onlyHidden) total.hidden++; // 직접 받는 혜택이 아니라 앱이 숨기는 정책: 표본에서 빼요
    else miss.push({ p, why: M.missedConditions(user, p).map((m) => M.missText(m)).join(" / ") });
  }
  total.match += match.length; total.miss += miss.length;
  if ((ONLY !== "안 맞음" && match.length < PER_PERSON) || (ONLY !== "맞음" && miss.length < PER_PERSON)) { console.log(`❌ ${person.name}: 맞음 ${match.length}, 안 맞음 ${miss.length}개라 ${PER_PERSON}쌍씩 뽑을 수 없어요`); process.exit(1); }
  // 검증용(--exclude)이면 앞 인물이 뽑은 정책도 빼서 20쌍 모두 다른 정책으로
  const fresh = (list) => (EXCLUDE ? list.filter((x) => !excluded.has(x.p.id)) : list);
  if (ONLY !== "안 맞음") for (const x of pick(fresh(match), PER_PERSON)) { rows.push({ person, judge: "맞음", ...x }); if (EXCLUDE) excluded.add(x.p.id); }
  if (ONLY !== "맞음") for (const x of pick(fresh(miss), PER_PERSON)) { rows.push({ person, judge: "안 맞음", ...x }); if (EXCLUDE) excluded.add(x.p.id); }
}
// 맞음 20쌍 먼저, 그다음 안 맞음 20쌍 (사람이 판단할 때 순서를 섞고 싶으면 엑셀에서 정렬하면 돼요)
rows.sort((a, b) => (a.judge === b.judge ? 0 : a.judge === "맞음" ? -1 : 1));

const HEAD = ["번호", "인물", "정책 이름", "정책 원문 자격", "프로그램 판단", "프로그램이 든 이유", "사람 판단", "메모", "온통청년 상세 주소"];
const cell = (v) => { const s = String(v ?? ""); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const lines = [HEAD, ...rows.map((x, i) => [
  i + 1, personLine(x.person), x.p.name, rawQualification(raw.get(x.p.id)), x.judge, x.why, "", "", x.p.detailUrl
])].map((r) => r.map(cell).join(","));

const OUT_DIR = new URL("../docs/accuracy/", import.meta.url);
mkdirSync(OUT_DIR, { recursive: true });
// BOM: 엑셀에서 열어도 한글이 깨지지 않게
writeFileSync(new URL(OUT_NAME, OUT_DIR), "\uFEFF" + lines.join("\r\n") + "\r\n");
console.log(`✅ docs/accuracy/${OUT_NAME}: ${rows.length}쌍 (데이터 ${live.builtAt.slice(0, 10)}, 정책 ${policies.length}건, 시드 ${SEED}${excludedFromFile ? `, 다른 표본 정책 ${excludedFromFile}건 뺌` : ""})`);
console.log(`   전체 쌍: 맞음 ${total.match}, 안 맞음 ${total.miss}, 직접 받는 혜택이 아니라 숨김 ${total.hidden}`);
