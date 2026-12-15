// tmp/youth-all.json(온통청년 원본) → public/data/policies-live.json(화면용) + public/data/regions.json
// 신청이 끝난 정책은 빼고, 온통청년이 주는 자격 항목(지역·나이·소득·취업·학력·혼인·특화 대상)을
// 화면에서 바로 비교할 수 있는 형태로 바꿉니다.
import { readFileSync, writeFileSync, existsSync, appendFileSync } from "node:fs";
import { SIGUNGU, OLD_CODES, WHOLE_SIDO } from "./regions.js";

const SRC = new URL("../tmp/youth-all.json", import.meta.url);
const OUT = new URL("../public/data/policies-live.json", import.meta.url);
const OUT_REGIONS = new URL("../public/data/regions.json", import.meta.url);
const raw = JSON.parse(readFileSync(SRC, "utf8"));

const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ""); // 한국 날짜

// ---------- 온통청년 코드 (청년정책 통합검색 화면의 항목 순서와 같아요) ----------
const ANY = { job: "0013010", school: "0049010", marriage: "0055003", sbiz: "0014010" };
const OTHER = { job: "0013009", school: "0049009", sbiz: "0014009" }; // '기타'는 제한으로 보지 않아요
// 정책 제공 방법: 인프라 구축·정보 제공·규제는 개인이 직접 받는 혜택이 아니에요
const NOT_PERSONAL = new Set(["0042001", "0042011", "0042012"]);

const CATEGORY = [[/주거/, "주거"], [/일자리/, "일자리"], [/교육/, "교육"], [/금융|복지|문화/, "복지·문화"], [/참여|기반|권리/, "참여"]];
const BULLETS = "○●◦•❍❏□■▶▷▸►◆◇";

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const tidy = (s) => clean(String(s ?? "").replace(/\p{Co}/gu, " "))
  .replace(new RegExp(`^[\\s${BULLETS}\\-–※>]+`), "")
  .replace(/^(지원\s*내용|사업\s*내용|지원\s*규모|내용)\s*[:：]\s*/, "")
  .replace(new RegExp(`\\s*[${BULLETS}]\\s*`, "g"), " ")
  .trim();
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const ymd = (s) => (/^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null);
const isEmpty = (s) => !s || s === "-" || s === "해당없음" || s === "없음";
const codes = (s) => clean(s).split(",").map((x) => x.trim()).filter(Boolean);
// 코드 목록이 '제한 없음'이면 null, 아니면 제한된 코드 목록
const restricted = (list, any, other) => (!list.length || list.includes(any) || (other && list.includes(other)) ? null : list);

// ---------- 지역 ----------
const KNOWN = new Map(); // 코드 → [시도, 시군구]
for (const [sido, list] of Object.entries(SIGUNGU)) for (const [code, name] of list) KNOWN.set(code, [sido, name]);
for (const [now, olds] of Object.entries(OLD_CODES)) for (const old of olds) if (!KNOWN.has(old)) KNOWN.set(old, [KNOWN.get(now)[0], null]);
for (const [code, sido] of Object.entries(WHOLE_SIDO)) KNOWN.set(code, [sido, null]);
// 정책 이름에 지역이 분명히 적혀 있으면(예: "화순군 만원임대주택") 그 지역 정책으로 봐요.
// 온통청년에 전국 코드가 모두 붙어 있어도 실제로는 한 지역 정책인 경우가 있어서예요.
const NAME_TO_CODES = new Map();
const nameCount = {};
for (const list of Object.values(SIGUNGU)) for (const [, n] of list) { const k = n.split(" ")[0]; nameCount[k] = (nameCount[k] || 0) + 1; }
for (const [sido, list] of Object.entries(SIGUNGU)) for (const [code, n] of list) {
  const k = n.split(" ")[0];
  if (nameCount[k] > 1 && !/시$/.test(k)) continue; // 중구·동구처럼 여러 곳에 있는 이름은 건너뛰어요
  if (!NAME_TO_CODES.has(k)) NAME_TO_CODES.set(k, { sido, codes: [] });
  NAME_TO_CODES.get(k).codes.push(code);
}
const SIDO_NAMES = { 서울: "서울", 부산: "부산", 대구: "대구", 인천: "인천", 광주: "광주", 대전: "대전", 울산: "울산", 세종: "세종", 경기: "경기", 강원: "강원", 충북: "충북", 충남: "충남", 전북: "전북", 전남: "전남", 경북: "경북", 경남: "경남", 제주: "제주" };
function regionFromName(name) {
  const head = name.replace(/^\s*(\(.*?\)|\[.*?\]|20\d\d년?)\s*/g, "").trim();
  for (const [k, v] of NAME_TO_CODES) if (new RegExp(`(^|[\\s(])${k}`).test(name) && k.length >= 2) return { sido: v.sido, codes: v.codes };
  const m = head.match(/^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)(특별시|광역시|도|시|형|청년|\s)/);
  if (m) return { sido: SIDO_NAMES[m[1]], codes: SIGUNGU[SIDO_NAMES[m[1]]].map(([c]) => c) };
  return null;
}
// 무엇이 필요한지(관심 분야)로 고를 수 있게 묶어요
function interestOf(category, sub) {
  if (category === "주거") return "주거";
  if (/창업/.test(sub)) return "창업";
  if (/취업|재직자|권익보호/.test(sub)) return "취업";
  if (category === "교육" || /국제교류/.test(sub)) return "교육";
  if (/금융/.test(sub)) return "금융";
  if (/건강/.test(sub)) return "건강";
  if (/문화|예술/.test(sub)) return "문화";
  return "참여";
}

let unknownCodes = new Set();
let dropped = { closed: 0, expired: 0, duplicate: 0 };
let fixedByName = 0;
const out = [];
for (const p of raw.policies) {
  const name = clean(String(p.plcyNm ?? "").replace(/\p{Co}/gu, ""));
  // 1) 신청이 끝난 정책 빼기
  if (p.aplyPrdSeCd === "0057003" || /\(?\s*(접수\s*)?마감\s*\)?/.test(name.slice(0, 12))) { dropped.closed++; continue; }
  const [start, end] = clean(p.aplyYmd).split("~").map((x) => x.trim());
  if (/^\d{8}$/.test(end || "") && end < today) { dropped.expired++; continue; }
  const bizEnd = clean(p.bizPrdEndYmd);
  if (/^\d{8}$/.test(bizEnd) && bizEnd < today) { dropped.expired++; continue; }

  // 2) 지역: 시도 15곳 이상이면 전국, 아니면 시군구 코드 목록을 그대로 둬요
  let zips = codes(p.zipCd);
  zips.forEach((z) => { if (!KNOWN.has(z)) unknownCodes.add(z); });
  const sidos = [...new Set(zips.map((z) => KNOWN.get(z)?.[0]).filter(Boolean))];
  let nationwide = new Set(zips.map((z) => z.slice(0, 2))).size >= 15;
  if (nationwide) {
    const byName = regionFromName(name);
    if (byName) { nationwide = false; zips = byName.codes; sidos.splice(0, sidos.length, byName.sido); fixedByName++; }
  }
  const wholeSido = sidos.filter((s) => zips.includes(Object.keys(WHOLE_SIDO).find((c) => WHOLE_SIDO[c] === s)) ||
    SIGUNGU[s].every(([c]) => zips.includes(c) || (OLD_CODES[c] || []).some((o) => zips.includes(o))));

  // 3) 나이 (0이나 99 같은 값은 '제한 없음')
  let minAge = parseInt(p.sprtTrgtMinAge, 10) || 0;
  let maxAge = parseInt(p.sprtTrgtMaxAge, 10) || 0;
  if (!maxAge || maxAge >= 99) maxAge = 99;

  // 4) 소득
  let maxIncome = null, incomeNote = "", medianPct = null;
  if (p.earnCndSeCd === "0043002") {
    const mx = parseInt(p.earnMaxAmt, 10) || 0, mn = parseInt(p.earnMinAmt, 10) || 0;
    if (mx > 0) { maxIncome = mx; incomeNote = `연소득 ${mn ? mn.toLocaleString() + "~" : ""}${mx.toLocaleString()}만 원${mn ? "" : " 이하"}`; }
  } else if (p.earnCndSeCd === "0043003" && !isEmpty(clean(p.earnEtcCn))) {
    incomeNote = cut(tidy(p.earnEtcCn), 120);
    const m = incomeNote.match(/중위\s*소득\s*(?:의\s*)?(\d{2,3})\s*%/);
    if (m) medianPct = Number(m[1]);
  }

  // 5) 본문에서 읽는 조건 (온통청년 코드에 없는 자주 쓰이는 조건)
  const support = tidy(p.plcySprtCn), expl = tidy(p.plcyExplnCn);
  const extra = tidy(p.addAplyQlfcCndCn), no = tidy(p.ptcpPrpTrgtCn);
  const text = `${name} ${support} ${extra}`;
  const lclsf = clean(p.lclsfNm), mclsf = clean(p.mclsfNm);
  const needsNoHouse = /무주택/.test(text);
  const needsLiveApart = /부모(님)?\s*(와|과|로부터)?\s*(따로|별도|떨어져)|세대\s*분리|독립\s*(거주|가구|세대)/.test(text);
  let rent = null; // 월세·전세 정책만 좁혀요
  if (/주거/.test(lclsf) || /전월세/.test(mclsf)) {
    const m = /월세/.test(text), j = /전세/.test(text);
    if (m !== j) rent = m ? ["월세"] : ["전세"];
  }

  // 6) 온통청년 자격 코드
  let jobs = restricted(codes(p.jobCd), ANY.job, OTHER.job);
  let schools = restricted(codes(p.schoolCd), ANY.school, OTHER.school);
  let sbiz = restricted(codes(p.sbizCd), ANY.sbiz, OTHER.sbiz);
  let marriage = p.mrgSttsCd === "0055001" ? "기혼" : p.mrgSttsCd === "0055002" ? "미혼" : null;
  // 코드가 '제한 없음'이어도 정책 이름이 대상을 분명히 말하면 그걸 따라요
  if (!marriage && /신혼부부|예비부부|결혼/.test(name) && !/청년/.test(name.replace(/청년·?신혼|신혼·?청년/g, ""))) marriage = "기혼";
  if (!schools && /대학생/.test(name) && !/고등학생|고교/.test(name)) schools = ["0049005", "0049006"];
  if (!sbiz && /군\s*장병|군복무|병사|국군/.test(name)) sbiz = ["0014007"];
  // 이름으로 드러나는 대상 집단 (온통청년 코드에는 없지만 자주 쓰이는 조건)
  const targets = [];
  if (/신생아|출산|임신|임산부|자녀|육아|다자녀|아이\s*돌봄/.test(name)) targets.push("자녀");
  if (/예술인|예술가|문화예술인/.test(name)) targets.push("예술인");
  if (/가족돌봄|영\s*케어러/.test(name)) targets.push("가족돌봄");
  if (/자립준비|보호종료|보호대상/.test(name)) targets.push("자립준비");
  if (/농업인|영농|귀농|어업인|귀어|농촌\s*정착|임업인|농어업/.test(name)) targets.push("농어업");
  if (/사업주|고용\s*장려금|채용\s*기업|대체인력|기업\s*육성|기업\s*지원사업|소상공인/.test(name)) targets.push("사업자");

  // 7) 신청 기간
  const startD = ymd(start || ""), endD = ymd(end || "");
  const deadline = endD || (p.aplyPrdSeCd === "0057002" ? "상시" : "공고 확인");

  const category = (CATEGORY.find(([re]) => re.test(lclsf)) || [null, "기타"])[1];
  const detailUrl = `https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/${p.plcyNo}`;
  const url = [clean(p.aplyUrlAddr), clean(p.refUrlAddr1)].find((u) => /^https?:\/\//.test(u)) || detailUrl;
  const docs = tidy(p.sbmsnDcmntCn), how = tidy(p.plcyAplyMthdCn);

  out.push({
    id: p.plcyNo,
    name,
    minAge, maxAge,
    nationwide,
    ...(nationwide ? {} : { zips }),
    regions: nationwide ? ["전국"] : sidos,
    wholeSido,
    maxIncome, medianPct, incomeNote,
    jobs, schools, sbiz, marriage,
    rent, needsNoHouse, needsLiveApart,
    targets: targets.length ? targets : null,
    personal: !NOT_PERSONAL.has(p.plcyPvsnMthdCd) && category !== "참여",
    benefit: cut(support || expl, 140),
    deadline,
    applyStart: startD,
    url, detailUrl,
    category,
    sub: mclsf.split(",")[0].trim(),
    interest: interestOf(category, mclsf),
    org: clean(p.sprvsnInstCdNm),
    docs: isEmpty(docs) ? "" : cut(docs, 300),
    detail: cut([
      expl && `${expl}.`,
      support && `지원 내용: ${support}`,
      !isEmpty(how) && `신청 방법: ${how}`,
      !isEmpty(docs) && `제출 서류: ${docs}`,
      !isEmpty(extra) && `추가 자격: ${extra}`,
      !isEmpty(no) && `참여 제한: ${no}`
    ].filter(Boolean).join(" "), 900),
    source: "온통청년"
  });
}

// 같은 정책이 여러 번 등록된 경우(이름·지역이 같음) 하나만 남겨요
const seen = new Map();
for (const q of out) {
  const key = q.name.replace(/\s|\(.*?\)|20\d\d년?/g, "") + "|" + q.regions.join(",");
  const prev = seen.get(key);
  if (!prev) { seen.set(key, q); continue; }
  dropped.duplicate++;
  if ((q.deadline > prev.deadline && /^\d/.test(q.deadline)) || (!prev.docs && q.docs)) seen.set(key, q);
}
out.splice(0, out.length, ...seen.values());
// 이전 데이터와 비교: 늘어난·빠진 정책을 세고, 바뀐 게 없으면 파일을 그대로 둬요(불필요한 커밋 방지)
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
const prevIds = new Set((prev?.policies || []).map((q) => q.id));
const nowIds = new Set(out.map((q) => q.id));
const added = [...nowIds].filter((id) => !prevIds.has(id)).length;
const removed = [...prevIds].filter((id) => !nowIds.has(id)).length;
// 안전장치: API 장애로 일부만 받아진 경우, 기존 데이터를 덮어쓰지 않아요
if (prev && out.length < prev.policies.length * 0.5 && !process.argv.includes("--force")) {
  console.log(`❌ 정책 수가 ${prev.policies.length}건 → ${out.length}건으로 절반 넘게 줄었어요. API 이상일 수 있어 저장하지 않아요 (확실하면 --force).`);
  process.exit(1);
}
const changed = !prev || JSON.stringify(prev.policies) !== JSON.stringify(out);
if (changed) writeFileSync(OUT, JSON.stringify({ fetchedAt: raw.fetchedAt, builtAt: new Date().toISOString(), count: out.length, policies: out }));
writeFileSync(OUT_REGIONS, JSON.stringify({ sigungu: SIGUNGU, oldCodes: OLD_CODES, wholeSido: WHOLE_SIDO }));
const summary = changed
  ? `정책 ${out.length.toLocaleString()}건 (새로 추가 ${added}건, 빠짐 ${removed}건, 내용 변경 포함)`
  : `변경 없음 (정책 ${out.length.toLocaleString()}건)`;
console.log(`📋 ${summary}`);
// GitHub Actions 실행 화면에 요약을 남겨요
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### 온통청년 정책 동기화\n\n- ${summary}\n- 빠진 정책: 마감 ${dropped.closed}건, 기간 지남 ${dropped.expired}건, 중복 ${dropped.duplicate}건\n${unknownCodes.size ? `- ⚠ 지역표에 없는 코드: ${[...unknownCodes].join(", ")}\n` : ""}`);
}
const size = (JSON.stringify(out).length / 1024 / 1024).toFixed(2);
console.log(`✅ ${out.length}건 → public/data/policies-live.json (${size}MB), 지역표 → public/data/regions.json`);
console.log(`   빠진 정책: 마감 ${dropped.closed}건, 기간 지남 ${dropped.expired}건, 중복 ${dropped.duplicate}건`);
console.log(`   이름으로 지역을 바로잡은 정책: ${fixedByName}건`);
if (unknownCodes.size) console.log(`   ⚠ 지역표에 없는 코드: ${[...unknownCodes].join(", ")} → scripts/regions.js 에 추가해 주세요`);
