// 온통청년 원본 정책 한 건 → 화면용 정책 한 건으로 바꾸는 규칙 (build-policies.js와 테스트가 함께 써요)
// 온통청년이 주는 자격 항목(지역·나이·소득·취업·학력·혼인·특화 대상)과 본문에서 읽는 조건을 화면에서 바로 비교할 수 있게 바꿔요.
import { SIGUNGU, OLD_CODES, WHOLE_SIDO } from "./regions.js";
import { checkTargetOf, conditionsFrom } from "./target-check.js";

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
  // 긴 시·도 이름 ("충청북도 취업박람회"). 두 곳 이상 나오면 정하지 않아요
  const found = Object.keys(SIDO_LONG).filter((s) => SIDO_LONG[s].some((n) => name.includes(n)));
  if (found.length === 1) return { sido: found[0], codes: sidoCodes(found[0]) };
  return null;
}

// ---------- 본문으로 지역 바로잡기 ----------
// 온통청년 지역 코드가 사실상 전국인데 본문에 "의성군에 거주중인", "관내 거주 청년"처럼 지역이 적힌 정책이 있어요.
// "관내·도내"는 운영 기관(예: 대구광역시 북구)의 지역으로 봐요. 전국·거주지 무관이라고 적혀 있거나,
// 지역이 우대 조건으로만 나오거나, 서로 다른 지역이 여러 곳 나오면 바꾸지 않아요.
const SIDO_LONG = {
  서울: ["서울특별시", "서울시"], 부산: ["부산광역시", "부산시"], 대구: ["대구광역시", "대구시"], 인천: ["인천광역시", "인천시"],
  광주: ["광주광역시"], 대전: ["대전광역시", "대전시"], 울산: ["울산광역시", "울산시"], 세종: ["세종특별자치시", "세종시"],
  경기: ["경기도"], 강원: ["강원특별자치도", "강원도"], 충북: ["충청북도"], 충남: ["충청남도"], 전북: ["전북특별자치도", "전라북도"],
  전남: ["전라남도"], 경북: ["경상북도"], 경남: ["경상남도"], 제주: ["제주특별자치도", "제주도"]
};
function sidoCodes(sido) { return SIGUNGU[sido].map(([c]) => c); }
const PLACE_AFTER = String.raw`\s*(?:에\s*|에서\s*|내\s*)?(?:거주|주소|주민등록|관내)`;
const REGION_SOFT = /^[^.。]{0,16}?(우대|우선|가점|가산)/;
const PLACES = [
  ...[...NAME_TO_CODES].filter(([k]) => k.length >= 2).map(([k, v]) => [k, v]),
  ...Object.entries(SIDO_LONG).flatMap(([sido, names]) => names.map((n) => [n, { sido, codes: sidoCodes(sido) }]))
].map(([k, v]) => [new RegExp(`(?:^|[\\s(·,)])${k}${PLACE_AFTER}`, "g"), v]);
// 운영 기관 이름("대구광역시 북구 경제교통국", "경상북도 의성군")에서 지역 찾기
function orgRegion(org, sidoOnly) {
  const sido = Object.keys(SIDO_LONG).find((s) => SIDO_LONG[s].some((n) => org.startsWith(n)));
  if (!sido) {
    const first = org.split(" ")[0];
    return NAME_TO_CODES.has(first) && !sidoOnly ? NAME_TO_CODES.get(first) : null;
  }
  if (sidoOnly) return { sido, codes: sidoCodes(sido) };
  const words = new Set(org.split(/\s+/));
  const gu = SIGUNGU[sido].filter(([, n]) => words.has(n.split(" ")[0]));
  return { sido, codes: gu.length ? gu.map(([c]) => c) : sidoCodes(sido) };
}
export function regionFromText(text, org) {
  if (/전국|(거주지|지역|주소지)\s*(무관|제한\s*없)/.test(text)) return null;
  const hits = new Map();
  const add = (r) => { if (r) hits.set(r.codes.join(","), r); };
  for (const [re, v] of PLACES) {
    for (const m of text.matchAll(re)) if (!REGION_SOFT.test(text.slice(m.index + m[0].length))) { add(v); break; }
  }
  if (/관내|도내/.test(text)) add(orgRegion(org, !/관내/.test(text)));
  return hits.size === 1 ? [...hits.values()][0] : null;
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

// ---------- 글에서 읽는 대상 ----------
// 정책 설명·혜택 문장에만 대상이 적힌 경우가 있어요 (예: "쪽방, 고시원 등에 거주하는 주거취약계층이 …").
// 그 단어가 한 번이라도 우대·가점·예외로 나오거나("수급자의 경우 … 제외"), 다른 대상과 나열되면("구직단념청년 및 자립준비청년 등")
// 그 대상만 받는 정책이 아니라서 대상으로 보지 않아요.
const TEXT_TARGETS = [
  ["주거취약", /주거\s*취약|비주택\s*거주/g],
  ["고립은둔", /고립\s*[·ㆍ・‧,/]?\s*은둔|은둔\s*형?\s*외톨이/g],
  ["자립준비", /자립\s*준비\s*청년|보호\s*종료\s*(아동|청년|자)/g],
  ["수급자", /수급\s*(자|가구)/g]
];
const SEP = "[,，·ㆍ・‧/]|및|또는";
const SOFT_AFTER = /^[^.。]{0,16}?(우대|우선|가점|가산|제외|경우|포함|면제|추가\s*지원|별도|불가|제한)/;
// ※ 뒤 문장은 덧붙이는 설명(중복 지원 불가 등)이라 대상이 아니에요
const SOFT_BEFORE = /((우대|우선|가점|가산|제외)\s*[:：]?\s*[^.。]{0,10}|단\s*[,，]\s*|※\s*)$/;
// 나열 바로 뒤이거나, 나열 뒤 짧은 말 하나를 사이에 둔 경우 ("청년 및 쉼표(고립·은둔)")
const LIST_BEFORE = new RegExp(`(${SEP}|등|와|과|\\d\\)|\\*)\\s*[^\\s,.]{0,4}[(（]?\\s*$`);
// 뒤에 다른 대상이 이어지거나("주거취약계층 청년 및 귀농청년"), "자립준비청년: …"처럼 대상 목록의 한 항목인 경우
const LIST_AFTER = new RegExp(`^(청년|계층|층|아동|자|가구)?(인)?\\s*(청년)?들?\\s*[)）]?\\s*(\\d\\)|\\*+)?\\s*(${SEP}|등(?![에의])|[와과]\\s|[:：])`);
export function targetsFromText(text) {
  const out = [];
  for (const [key, re] of TEXT_TARGETS) {
    const found = [...text.matchAll(re)];
    if (!found.length) continue;
    const loose = found.some((m) => {
      const before = text.slice(Math.max(0, m.index - 14), m.index), after = text.slice(m.index + m[0].length);
      return SOFT_AFTER.test(after) || SOFT_BEFORE.test(before) || LIST_BEFORE.test(before) || LIST_AFTER.test(after);
    });
    if (!loose) out.push(key);
  }
  return out;
}

// ---------- 출생연도 → 나이 ----------
// "'2009년생 이후부터", "1992.1.1. 이후 출생자", "1987. 1. 1. ~ 2007. 12. 31. 출생자", "2007.1.1. 이전 출생자"
// 만 나이는 만든 날(today) 기준이에요. 자녀의 출생("… 이후 출생한 자녀")은 신청자 나이가 아니라서 빼요.
function ageOn(y, m, d, today) {
  const ty = +today.slice(0, 4), tmd = today.slice(4, 8);
  return ty - y - (tmd < String(m).padStart(2, "0") + String(d).padStart(2, "0") ? 1 : 0);
}
function fullYear(y, today) {
  if (y.length === 4) return +y;
  const n = +y, cur = +today.slice(2, 4);
  return n <= cur ? 2000 + n : 1900 + n;
}
const DATE = String.raw`(?:['‘’]?(\d{2}|\d{4}))\s*(?:[.년]\s*(\d{1,2})\s*[.월]\s*(\d{1,2})\s*[.일]?)?`;
const NOT_APPLICANT = /^[^.。]{0,6}(자녀|아동|아이|영유아|신생아|영아|아기|자\s*녀)/;
export function birthRange(text, today) {
  const yes = (m, i) => !NOT_APPLICANT.test(text.slice(i)) && !/(자녀|아동|아이)\s*[(（]?\s*$/.test(text.slice(Math.max(0, m.index - 6), m.index));
  const mk = (y, mo, d) => [fullYear(y, today), mo ? +mo : null, d ? +d : null];
  // 기간: A ~ B 출생 / A~B년생
  const range = new RegExp(`${DATE}\\s*(?:년생)?\\s*[~∼～\\-]\\s*${DATE}\\s*(?:사이\\s*)?(?:출생|년생|생(?![산활계명]))`, "g");
  for (const m of text.matchAll(range)) {
    if (!yes(m, m.index + m[0].length)) continue;
    const [y1, m1, d1] = mk(m[1], m[2], m[3]), [y2, m2, d2] = mk(m[4], m[5], m[6]);
    if (y1 < 1950 || y2 < y1) continue;
    return { maxAge: ageOn(y1, m1 || 1, d1 || 1, today), minAge: ageOn(y2, m2 || 12, d2 || 31, today), note: `${y1}~${y2}년생` };
  }
  // 한쪽: A 이후·부터 출생 / A년생 이후·부터 / A 이전·까지 출생
  const one = new RegExp(`${DATE}\\s*(년생|생)?\\s*(이후|부터|이전|까지)\\s*(?:부터\\s*)?(출생|생(?![산활계명])|지원|신청|가능)?`, "g");
  for (const m of text.matchAll(one)) {
    const byYearForm = Boolean(m[4]), born = m[6] === "출생" || m[6] === "생";
    if (!byYearForm && !born) continue; // "2026년 이후 지원"처럼 출생 이야기가 아니면 건너뛰어요
    if (!m[2] && !byYearForm) continue;  // "2009 이후 출생"처럼 월·일도 '년생'도 없으면 확실하지 않아요
    if (!yes(m, m.index + m[0].length)) continue;
    const [y, mo, d] = mk(m[1], m[2], m[3]);
    if (y < 1950) continue;
    const jan1 = !mo || (mo === 1 && d === 1);
    if (m[5] === "이후" || m[5] === "부터") return { maxAge: ageOn(y, mo || 1, d || 1, today), note: jan1 ? `${y}년생 이후` : `${y}년 ${mo}월 ${d}일 이후` };
    if (m[5] === "이전") { const t = new Date(Date.UTC(y, (mo || 1) - 1, (d || 1) - 1)); return { minAge: ageOn(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), today), note: `${y}년 ${mo || 1}월 ${d || 1}일 이전` }; }
    return { minAge: ageOn(y, mo || 12, d || 31, today), note: `${y}년생까지` };
  }
  return null;
}

// ---------- 개인이 신청할 수 없는 사업 ----------
// 회사·사업장이 신청하는 지원("클린사업장 조성지원", "(대상) 관내 중소기업", "소상공인 … 융자")과
// 시스템 구축·시설 건립처럼 신청할 곳이 없는 사업은 '개인 대상 아님'으로 숨겨요 (행사·정보 제공 정책과 같이).
// 대상 칸("(대상) …", "지원대상 : …")이나 "○○기업 대상"에 회사만 있을 때만 그렇게 봐요.
// 대상 칸에 사람(근로·재직 청년, 취업 희망자, 예비창업자, 대표자, 도민 …)이 함께 있으면 개인 대상이에요.
const BIZ = "(?:청년\\s*)?(?:중소|소규모|창업|벤처)?\\s*(?:기업|사업장|업체|소상공인|사업주|법인|개사)";
const PERSON = /재직|근무|근로|종사|취업|직원|구직|희망자|[예에]정자|졸업|학생|도민|시민|군민|구민|주민|개인|대표자|창업자|청년(?!\s*(창업\s*)?(기업|소상공인|사업|업체))/;
// 대상 칸: "(대상)", "[지원대상]", "대상 :", "신청자격:" 뒤로 다음 항목(ㅇ ○ - ※ (…))까지
const TARGET_LABEL = /(?:[(\[【<]\s*(?:사업|지원)?\s*대상\s*[)\]】>]|(?:사업|지원)?\s*대상\s*[:：]|신청\s*자격\s*[:：])/g;
const CLAUSE_END = /\s(?:ㅇ|○|●|◦|❍|ㅁ|□|■|▶|-|\d\.|※)\s?|\s?[(\[](?:주요\s*)?(?:내용|지원|사업|목적|기간|방법|규모|추진|전달|선정|신청|문의|금액|예산|운영)|[.。](?=\s|$)|$/; // "기업.기관"의 점은 끝이 아니에요
const BIZ_RE = new RegExp(BIZ);
const ORG_RECIPIENT = /(사업주|대학부설연구소|연구소|대학|학교|기관)(?:을|를|에|에게|의)\s*[^.。]{0,25}?(지원|인프라|구축)|운영비\s*지원/;
const PERSON_BENEFIT = /(청년|국민|도민|시민|군민|주민|학생|구직자|근로자|노동자|참여자|수강생|교육생)(들|층)?\s*(에게|을\s*대상|를\s*대상|이\s*신청|이\s*참여)/;
const PERSON_TARGET = /(청년(?!\s*(창업\s*)?(기업|소상공인|사업|업체))|희망자|[예에]정자|창업자|개인|구직자|근로자|학생|도민|시민)[^.。]{0,12}?(을|를)?\s*대상/;
const BIZ_POSTFIX = new RegExp(`(${BIZ})\\s*(?:을|를)?\\s*대상`, "g");
const BIZ_LOAN = new RegExp(`(${BIZ})[^.。]{0,14}?(융자|대출\\s*지원|보증\\s*지원)`, "g");
const NO_APPLY = /(시스템|플랫폼|전산|DB|데이터베이스)\s*(구축|고도화|개발|개편)|(건립|건축|신축)(\s*사업)?\s*$/;
export function notForPerson(name, text) {
  if (NO_APPLY.test(name)) return true;
  if (/사업장/.test(name) && !/청년\s*(창업|근로|노동)/.test(name)) return true;
  // 대상 칸마다: 회사만 있으면 회사 대상, 사람이 있으면 개인 대상
  let biz = false, person = false;
  for (const m of text.matchAll(TARGET_LABEL)) {
    const rest = text.slice(m.index + m[0].length, m.index + m[0].length + 80);
    const end = rest.search(CLAUSE_END);
    const clause = end < 1 ? rest : rest.slice(0, end);
    if (PERSON.test(clause)) person = true;
    else if (BIZ_RE.test(clause) || /대학|연구소|기관|학교|지자체/.test(clause)) biz = true;
  }
  if (person) return false;
  if (biz) return true;
  // 사업주·대학·연구소·기관에 주는 지원 ("유연근무를 허용한 사업주를 지원", "대학부설연구소의 인프라 지원", "운영비 지원")
  // 청년·국민에게 주거나 청년을 대상으로 하면 기관을 거쳐도 개인 대상이에요
  if (!PERSON_BENEFIT.test(text) && ORG_RECIPIENT.test(text)) return true;
  // 대상 칸이 없을 때: 사람이 대상이라고 적혀 있으면 개인 대상, 아니면 "청년 창업기업 대상 …", "소상공인 … 융자"
  if (PERSON_TARGET.test(text) || !/기업|소상공인|사업장|업체|창업|자영업/.test(name)) return false;
  for (const re of [BIZ_POSTFIX, BIZ_LOAN]) {
    for (const m of text.matchAll(re)) {
      const before = text.slice(Math.max(0, m.index - 12), m.index);
      if (!/(재직|근무|근로)\s*$/.test(before) && !PERSON.test(m[0].replace(m[1], ""))) return true;
    }
  }
  return false;
}

// ---------- 원문 나이와 코드 비교 ----------
// 온통청년 나이 코드가 원문과 다른 정책이 있어요 (예: 코드 34~99세, 원문 "만 19세~39세").
// 원문의 나이 범위가 하나도 코드와 같지 않으면 표시해서, 화면에서 나이를 이유로 들지 않게 해요.
const AGE_RANGES = [
  [/(?:만\s*)?(\d{1,2})\s*세?\s*(?:~|∼|～|-|부터)\s*(?:만\s*)?(\d{1,2})\s*세(?!\s*미만)/g, 0],
  [/(?:만\s*)?(\d{1,2})\s*세\s*이상\s*[~,]?\s*(?:만\s*)?(\d{1,2})\s*세\s*이하/g, 0],
  [/(?:만\s*)?(\d{1,2})\s*세?\s*(?:이상\s*)?(?:~|∼|～|-|부터)?\s*(?:만\s*)?(\d{1,2})\s*세\s*미만/g, 1]
];
export function textAgeRanges(text) {
  const out = [];
  for (const [re, under] of AGE_RANGES) for (const m of text.matchAll(re)) {
    const a = +m[1], b = +m[2] - under;
    if (a >= 10 && b <= 70 && a < b) out.push([a, b]);
  }
  return out;
}

// today: 한국 날짜 YYYYMMDD. stats: { unknownCodes: Set, fixedByName: 0, fixedByText: 0 } (선택)
// 결과: { policy } 또는 신청이 끝나 뺄 정책이면 { drop: "closed" | "expired" }
// keepClosed: 마감된 정책도 만들어요 (정확도 표본을 지금 규칙으로 다시 판단할 때)
// 교육·상담·예방처럼 누구나 듣는 사업은 사는 집으로 좁히지 않아요
const NO_RENT_NARROW = /교육|상담|예방|정보|안내|박람회|아카데미/;

export function buildPolicy(p, { today, stats = { unknownCodes: new Set(), fixedByName: 0, fixedByText: 0 }, keepClosed = false } = {}) {
  const name = clean(String(p.plcyNm ?? "").replace(/\p{Co}/gu, ""));
  // 1) 신청이 끝난 정책 빼기
  if (!keepClosed && (p.aplyPrdSeCd === "0057003" || /\(?\s*(접수\s*)?마감\s*\)?/.test(name.slice(0, 12)))) { return { drop: "closed" }; }
  const [start, end] = clean(p.aplyYmd).split("~").map((x) => x.trim());
  if (!keepClosed && /^\d{8}$/.test(end || "") && end < today) { return { drop: "expired" }; }
  const bizEnd = clean(p.bizPrdEndYmd);
  if (!keepClosed && /^\d{8}$/.test(bizEnd) && bizEnd < today) { return { drop: "expired" }; }

  // 2) 지역: 시도 15곳 이상이면 전국, 아니면 시군구 코드 목록을 그대로 둬요
  let zips = codes(p.zipCd);
  zips.forEach((z) => { if (!KNOWN.has(z)) stats.unknownCodes.add(z); });
  const sidos = [...new Set(zips.map((z) => KNOWN.get(z)?.[0]).filter(Boolean))];
  let nationwide = new Set(zips.map((z) => z.slice(0, 2))).size >= 15;
  if (nationwide) {
    const byName = regionFromName(name);
    if (byName) { nationwide = false; zips = byName.codes; sidos.splice(0, sidos.length, byName.sido); stats.fixedByName++; }
  }
  if (nationwide) {
    const byText = regionFromText([p.plcyExplnCn, p.plcySprtCn, p.addAplyQlfcCndCn].map(clean).join(" "), clean(p.sprvsnInstCdNm));
    if (byText) { nationwide = false; zips = byText.codes; sidos.splice(0, sidos.length, byText.sido); stats.fixedByText = (stats.fixedByText || 0) + 1; }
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
  // 참여 제한·추가 자격·본문의 출생연도("2009년생 이후부터")를 나이 조건에 반영해요
  // 코드와 겹치는 쪽만 남기고, 실제로 좁혔을 때만 출생연도를 이유로 써요 (원문 오타로 넓어지지 않게)
  let birth = birthRange(`${expl} ${support} ${extra} ${no}`, today);
  if (birth) {
    const before = [minAge, maxAge];
    if (birth.maxAge != null) maxAge = Math.min(maxAge, birth.maxAge);
    if (birth.minAge != null) minAge = Math.max(minAge, birth.minAge);
    if (before[0] === minAge && before[1] === maxAge) birth = null;
  }
  const text = `${name} ${support} ${extra}`;
  const lclsf = clean(p.lclsfNm), mclsf = clean(p.mclsfNm);
  let needsNoHouse = /무주택/.test(text);
  const needsLiveApart = /부모(님)?\s*(와|과|로부터)?\s*(따로|별도|떨어져)|세대\s*분리|독립\s*(거주|가구|세대)/.test(text);
  // 월세·전세 정책만 좁혀요. '전월세'는 둘 다라서 빼고 세요('전월세'에는 '전세'라는 글자가 없어서 월세로만 읽히던 문제)
  // 교육·상담·예방처럼 누구나 듣는 사업은 좁히지 않아요
  let rent = null;
  const BOTH = /전월세|전\s*[·ㆍ/,]\s*월세|(?<![가-힣])전\s+월세/g; // "희망충전 월세"는 아니에요
  const noBoth = (s) => s.replace(BOTH, "");
  const oneOf = (s) => { const m = /월세/.test(s), j = /전세/.test(s); return m !== j ? (m ? ["월세"] : ["전세"]) : null; };
  if (!NO_RENT_NARROW.test(name)) {
    if (/주거/.test(lclsf) || /전월세/.test(mclsf)) rent = oneOf(noBoth(text));
    // 이름에 월세·전세 중 하나만 있으면 이름을 따라요 (본문에 '전세대출보증'처럼 다른 쪽이 나와도)
    if (new RegExp(BOTH.source).test(name)) rent = null; // 이름이 전월세면 둘 다
    else rent = oneOf(name) || rent;
  }

  // 원문 나이가 코드와 어긋나는지 (코드가 '제한 없음'이거나 출생연도로 정했으면 비교하지 않아요)
  let ageMismatch = false;
  if (!birth && (minAge > 0 || maxAge < 99)) {
    const ranges = textAgeRanges(`${name} ${expl} ${support} ${extra}`);
    // 경계 1살 차이("45세 미만"인데 코드 45)는 같다고 보고, 범위가 여럿이면 합친 범위도 비교해요
    if (ranges.length > 1) ranges.push([Math.min(...ranges.map((r) => r[0])), Math.max(...ranges.map((r) => r[1]))]);
    ageMismatch = ranges.length > 0 && !ranges.some(([a, b]) => Math.abs(a - minAge) <= 1 && Math.abs(b - maxAge) <= 1);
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
  // 설명·혜택·추가 자격 문장에만 대상이 적힌 경우 (참여 제한 문장은 빼요: 거기 나오는 대상은 '안 되는 사람'이라서)
  for (const key of targetsFromText(`${expl} ${support} ${extra}`)) {
    if (key === "수급자") { if (!sbiz) sbiz = ["0014003"]; } // 이미 다른 특화 대상 코드가 있으면 더하지 않아요 (조건이 느슨해지지 않게)
    else if (!targets.includes(key)) targets.push(key);
  }

  // 7) 신청 기간
  const startD = ymd(start || ""), endD = ymd(end || "");
  const deadline = endD || (p.aplyPrdSeCd === "0057002" ? "상시" : "공고 확인");

  const category = (CATEGORY.find(([re]) => re.test(lclsf)) || [null, "기타"])[1];
  const detailUrl = `https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/${p.plcyNo}`;
  const url = [clean(p.aplyUrlAddr), clean(p.refUrlAddr1)].find((u) => /^https?:\/\//.test(u)) || detailUrl;
  const docs = tidy(p.sbmsnDcmntCn), how = tidy(p.plcyAplyMthdCn);
  // 재학생 참여 제한 ("재학생의 참여 제한(졸업예정자는 가능)", "청년(비재학생) 대상")
  const noStudents = /(재학생|휴학생|재학\s*중인?\s*(자|청년)?)[^.。]{0,10}?(참여\s*)?(제한|불가|제외)/.test(no) || /비\s*재학생|재학생\s*제외/.test(`${expl} ${support} ${extra}`);
  // 원문 대상 문장 중 입력으로 확인되는 것(연소득·나이·무주택·1인가구·사는 집·하는 일)은 조건으로 바꿔요.
  // 온통청년 코드가 이미 있는 항목은 코드를 그대로 써요.
  const cond = conditionsFrom({ expl, support, extra, how });
  if (cond.maxIncome && maxIncome === null && medianPct === null) { maxIncome = cond.maxIncome; incomeNote = incomeNote || `연소득 ${maxIncome.toLocaleString()}만 원 이하`; }
  // 나이: 코드가 없거나, 대상 문장의 나이가 코드 범위 안에서 더 좁을 때만 대상 문장을 따라요
  if (cond.minAge != null && !birth && cond.minAge >= minAge && cond.maxAge <= maxAge) { minAge = cond.minAge; maxAge = cond.maxAge; ageMismatch = false; }
  if (cond.needsNoHouse) needsNoHouse = true;
  const singleOnly = Boolean(cond.singleOnly);
  if (cond.rent && !rent && !NO_RENT_NARROW.test(name)) rent = cond.rent;
  if (cond.jobs && !jobs) jobs = cond.jobs;
  if (cond.targets && !targets.length) targets.push(...cond.targets);
  // 남은 대상 문장이 입력한 조건으로 확인되지 않으면 그 문장을 남겨요 → 화면에서 '확인이 필요한 혜택'
  const checkTarget = checkTargetOf({ expl, support, extra, how }, {
    jobs, schools, sbiz, marriage, targets: targets.length ? targets : null, rent, needsNoHouse, needsLiveApart, singleOnly, maxIncome, medianPct, noStudents
  });

  return { policy: {
    id: p.plcyNo,
    name,
    minAge, maxAge,
    ...(birth ? { birthNote: birth.note } : {}),
    ...(ageMismatch ? { ageMismatch } : {}),
    nationwide,
    ...(nationwide ? {} : { zips }),
    regions: nationwide ? ["전국"] : sidos,
    wholeSido,
    maxIncome, medianPct, incomeNote,
    jobs, schools, sbiz, marriage,
    rent, needsNoHouse, needsLiveApart,
    ...(singleOnly ? { singleOnly } : {}),
    targets: targets.length ? targets : null,
    ...(noStudents ? { noStudents } : {}),
    ...(checkTarget ? { checkTarget } : {}),
    personal: !NOT_PERSONAL.has(p.plcyPvsnMthdCd) && category !== "참여" && !notForPerson(name, `${expl} ${support} ${extra}`),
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
  } };
}
