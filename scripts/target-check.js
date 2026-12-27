// 원문 대상 문장이 '입력한 조건으로 확인되는지' 보는 규칙 (policy-rules.js가 써요)
// 방식: 단어 목록을 늘려 '안 되는 대상'을 찾는 대신, 확인되는 말만 허용하고 나머지가 하나라도 있으면 '확인 필요'.
// 확인되는 말: 일반 대상(청년·만 ○세·도민·누구나·관심 있는/희망하는 청년), 지역 이름,
//              앱이 실제로 거르는 조건(그 정책에 코드나 규칙이 있을 때만: 미취업 → 취업 상태 코드 등)
import { SIGUNGU } from "./regions.js";

// ---------- 대상 문장 뽑기 ----------
// A. 대상 칸: "(대상)", "(사업대상)", "[지원대상]", "대상 :", "지원대상:", "모집대상 :" …
const LABEL = /(?:[(\[【<]\s*(?:사업|지원|참여|모집|신청)?\s*대상(?:자)?\s*[)\]】>]|(?:사업|지원|참여|모집|신청)?\s*대상(?:자)?\s*[:：])/g;
// 칸의 끝: 다음 항목 기호, 다음 칸 이름("내용:", "(주요내용)"), 문장 끝
const END = /\s?\*|\so(?=\s|$)|\s(?:ㅇ|○|●|◦|❍|ㅁ|□|■|▶|▪️?|▫|•|◆|◇|➢|-|\d\.|※)\s?|\s?[(\[](?:주요\s*)?(?:내용|지원|사업|목적|기간|방법|규모|추진|전달|선정|신청|문의|금액|예산|운영)|\s[^\s:：]{1,6}\s*[:：]|[.。](?=\s|$)|$/;
// B. "○○에게", C. "○○ 청년이 … 신청", D. "○○을 대상으로": 앞의 낱말을 3개까지 (조사로 끝나는 앞말·이음말에서 멈춰요)
const TO = /에게/g;
const APPLY = /(?:(?<![가-힣])(청년)이|(?<=[는은한된인]\s)(자)가)\s*[^.。]{0,30}?신청/g;
const AS_TARGET = /(?:을|를)?\s*대상으로/g;
const STOP_WORD = /^(후|및|또는|등|위해|통해|따라|중|전|위한|대한|통한|함께)$|[을를가]$|(?<!에)에$|(하여|하고|하며|해서|하면|으로|에서|부터)$/;
const SEG = /[,.;:()\[\]{}<>「」『』"“”'‘’!?]/;
// 꾸미는 말: 받침이 ㄴ이거나 '는·던'으로 끝나요 ("받는", "어려운", "선정된")
const isModifier = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && (c % 28 === 4 || /[는던]$/.test(w)); };
function phraseBefore(text, at, keepLast = "") {
  const before = text.slice(Math.max(0, at - 60), at);
  const seg = before.split(SEG).pop();
  const words = seg.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/^[○●◦❍ㅇ▪️•\-ㆍ·]+/u, ""));
  // 따옴표·괄호에 잘려 조사로 시작하면 앞말을 알 수 없어서 읽지 않아요 ("…재무상담’을 받은 청년")
  if (/^(을|를|이|가|은|는|의|에|로|으로|와|과)$/.test(words[0] || "") && words.length <= 4) return "";
  const out = [];
  // 말 덩어리의 처음(이음말·조사·앞 문장 끝)까지 거슬러 가요. 너무 길면 8낱말에서 멈춰요
  for (let i = words.length - 1; i >= 0 && out.length < 8; i--) {
    // "주거급여를 받는 부부", "월세 부담으로 고민인 청년들"처럼 꾸미는 말 앞의 목적어·까닭은 함께 가져가요
    const modifier = out.length >= 2 && ((isModifier(out[0]) && /([을를이가]|으로|로)$/.test(words[i])) || /[가-힣]적$/.test(words[i]));
    if (out.length && STOP_WORD.test(words[i]) && !modifier) break;
    if (!words[i]) break;
    out.unshift(words[i]);
  }
  // "청년, 신혼부부 등 주거취약계층"처럼 청년이 예시로 들어간 대상은 청년도 대상이라 읽지 않아요
  const prefix = out.length ? before.slice(0, before.lastIndexOf(out[0])) : "";
  if (/청년[^.。]{0,25}등\s*$/.test(prefix)) return "";
  return (out.join(" ") + keepLast).trim();
}
export function targetClauses({ expl = "", support = "", extra = "", how = "" }) {
  const body = `${expl} ${support}`;
  const out = [];
  for (const m of `${body} ${extra}`.matchAll(LABEL)) {
    const t = `${body} ${extra}`;
    const rest = t.slice(m.index + m[0].length, m.index + m[0].length + 100).replace(/^[\s\-–•▪️ㅇ○]+/u, "");
    const e = rest.search(END);
    out.push((e < 1 ? rest : rest.slice(0, e)).trim());
  }
  for (const src of [how, body]) for (const m of src.matchAll(APPLY)) { const head = phraseBefore(src, m.index); out.push(head ? `${head} ${m[1] || m[2]}` : ""); }
  for (const m of `${body} ${extra}`.matchAll(AS_TARGET)) {
    const t = `${body} ${extra}`;
    // "청년(비재학생) 대상으로"처럼 괄호까지 한 덩어리로
    const paren = t.slice(Math.max(0, m.index - 40), m.index).match(/([^\s,.]+\([^)]{1,20}\))\s*$/);
    out.push(paren ? paren[1] : phraseBefore(t, m.index));
  }
  for (const m of body.matchAll(TO)) out.push(phraseBefore(body, m.index));
  // E. 짧은 추가 자격이 사람으로 끝나면 그 문장 자체가 대상이에요
  const ex = extra.trim();
  if (ex && ex.length <= 100 && !/https?:|홈페이지|참조|확인하세요|공고/.test(ex) && /(청년|자|학생|생|인|층|가구|부부)$/.test(ex)) out.push(ex);
  // 절차 문장("중개보수 먼저 지급→ …")은 대상 문장이 아니에요
  return out.filter((c) => c && c.length >= 2 && !/→/.test(c));
}

// ---------- 확인되는 말 ----------
const SIDO = ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주",
  "서울특별시", "부산광역시", "대구광역시", "인천광역시", "광주광역시", "대전광역시", "울산광역시", "세종특별자치시", "경기도", "강원도", "강원특별자치도",
  "충청북도", "충청남도", "전라북도", "전북특별자치도", "전라남도", "경상북도", "경상남도", "제주도", "제주특별자치도",
  "서울시", "부산시", "대구시", "인천시", "대전시", "울산시", "세종시"];
const PLACE = new Set([...SIDO, ...Object.values(SIGUNGU).flat().flatMap(([, n]) => n.split(" "))]);
const GENERAL = new RegExp("^(" + [
  "청년", "청년층", "청년들", "우리", "국민", "전국민", "도민", "시민", "군민", "구민", "주민", "누구나", "일반", "일반인", "성인", "개인", "본인", "모든", "전체", "사람", "자", "분",
  "대상", "대상자", "만", "세", "이상", "이하", "미만", "초과", "이내", "부터", "까지", "및", "또는", "등", "기준", "현재", "신청일", "공고일", "해당", "해당하는", "해당자",
  "출생자", "출생", "이후", "이전", "년생", "내", "있는", "하는", "한", "된", "인", "중인", "중", "희망", "희망하는", "원하는", "참여", "참여하는", "참여한", "참가", "참가하는",
  "선정", "선정된", "선발", "선발된", "신청", "신청한", "신청하는", "거주", "거주하는", "거주중인", "거주한", "거주자", "예정", "예정인", "주소", "주소지", "주소를", "둔", "두고", "주민등록", "주민등록상", "등록",
  "소재", "관내", "도내", "지역", "전국", "국내", "지역의", "연령", "연령기준", "나이", "소득기준", "해당없음", "무관", "제한없음", "가능", "총", "1인당", "최대", "최소", "상태", "지원",
  "이상인", "이하인", "미만인", "이내인"
].join("|") + ")$");
// 앱이 거르는 조건: 이 정책에 그 조건(코드·규칙)이 있을 때만 확인됨
const CHECKED = [
  [/^(미취업|미취업자|구직|구직자|구직활동|구직중인|취업준비생|취준생|실업자|실업)$/, (p) => (p.jobs || []).includes("0013003")],
  [/^(재직|재직자|재직중인|근로자|직장인|노동자|근로)$/, (p) => (p.jobs || []).includes("0013001") || (p.sbiz || []).includes("0014001")],
  [/^중소기업$/, (p) => (p.sbiz || []).includes("0014001")],
  [/^(창업|창업자|예비창업자|\(예비\)창업자|자영업자|사업자)$/, (p) => (p.jobs || []).some((c) => c === "0013006" || c === "0013002") || (p.targets || []).includes("사업자")],
  [/^(대학생|대학|대학교|졸업|졸업자|졸업생|졸업예정자|고등학생|대학원생|고졸|대졸|학생)$/, (p) => Boolean(p.schools)],
  [/^(비재학생|재학생)$/, (p) => Boolean(p.noStudents)],
  [/^(신혼부부|신혼|부부|기혼|기혼자|결혼|혼인|혼인신고|미혼|미혼자|미혼남녀|예비부부)$/, (p) => Boolean(p.marriage)],
  [/^(무주택|무주택자)$/, (p) => Boolean(p.needsNoHouse)],
  [/^(1인가구|1인)$/, (p) => Boolean(p.singleOnly)],
  [/^(월세|전세|전월세|임차인|세입자)$/, (p) => Boolean(p.rent)],
  [/^(부모님|부모|별도|따로|별)$/, (p) => Boolean(p.needsLiveApart)],
  [/^(저소득|저소득층|소득|연소득)$/, (p) => p.maxIncome != null || p.medianPct != null],
  [/^여성$/, (p) => (p.sbiz || []).includes("0014002")],
  [/^(기초생활수급자|수급자|기초수급자|수급가구)$/, (p) => (p.sbiz || []).includes("0014003")],
  [/^(한부모|한부모가정|한부모가족)$/, (p) => (p.sbiz || []).includes("0014004")],
  [/^장애인$/, (p) => (p.sbiz || []).includes("0014005")],
  [/^(농업인|청년농업인|농업|어업인|영농|귀농|농어업인)$/, (p) => (p.sbiz || []).includes("0014006") || (p.targets || []).includes("농어업")],
  [/^(군인|장병|병사|군)$/, (p) => (p.sbiz || []).includes("0014007")],
  [/^지역인재$/, (p) => (p.sbiz || []).includes("0014008")],
  [/^(자립준비청년|자립준비|보호종료아동|보호종료)$/, (p) => (p.targets || []).includes("자립준비")],
  [/^(고립은둔|고립|은둔|고립은둔청년)$/, (p) => (p.targets || []).includes("고립은둔")],
  [/^(가족돌봄|가족돌봄청년)$/, (p) => (p.targets || []).includes("가족돌봄")],
  [/^(예술인|예술가)$/, (p) => (p.targets || []).includes("예술인")],
  [/^(자녀|임산부|임신|출산|부모)$/, (p) => (p.targets || []).includes("자녀")],
  [/^(주거취약|주거취약계층)$/, (p) => (p.targets || []).includes("주거취약")]
];
const AGE = /(?:만\s*)?\d{1,2}\s*세?\s*(?:~|∼|～|-)\s*(?:만\s*)?\d{1,2}\s*세(?:\s*(?:이하|미만|이상))?|(?:만\s*)?\d{1,2}\s*세(?:\s*(?:이상|이하|미만|초과|부터|까지))?|\d{2,4}\s*년생/g;
// "○○에 관심 있는", "○○을 희망하는"은 스스로 고르는 것이라 확인된 것으로 봐요 (앞말까지 지워요)
const SELF = /[^,·()]*?(?:희망하는|원하는|희망자|관심\s*(?:이\s*)?(?:있는|많은)|관심있는)/g;
// 덧붙임 괄호: "(공연관람은 누구나 참여 가능)", "(1인당 최대 3회)"
const ASIDE = /\([^()]*(?:누구나|가능|포함|참고|예시|1인당|최대|최소)[^()]*\)/g;
// 대상 나열: 하나라도 확인되면 그 대상으로 신청할 수 있어요 ("도내 무주택 신혼부부 및 청년")
const ALT = /\s(?:및|또는)\s|(?<!\d),(?!\d)\s*|(?<=[가-힣])(?:과|와)\s/;
const SPLIT = /[\s,·ㆍ・‧/()\[\]{}<>「」『』:;~\-+*※"'“”‘’!?○●◦❍ㅇ▪️•]+/u;
const JOSA = /(에게는|에게|에서|으로|로|은|는|이|가|을|를|에|의|와|과|도|만|들)$/;
const NUMERIC = /^\d+([.,]\d+)*(천|백|억)?(명|개|개소|곳|인|만원|천원|원|%|년|월|일|회|차|세|시|대)?$/;
// 지역이 붙은 말: "경기도민", "경기도내", "도외"
const isPlace = (w) => PLACE.has(w) || PLACE.has(w.replace(/(도민|시민|군민|구민|민|내|외)$/, "")) || /^(도외|시외|도내|시내|군내|구내)$/.test(w);
function wordsOf(text, p) {
  const out = [];
  for (let w of text.split(SPLIT)) {
    if (!w || /^[a-zA-Z]$/.test(w) || /^(은|는|이|가|을|를|에|의|와|과|도|․)$/.test(w)) continue;
    for (let i = 0; i < 2 && w.length > 1 && JOSA.test(w) && !GENERAL.test(w) && !isPlace(w); i++) w = w.replace(JOSA, "");
    if (!w || NUMERIC.test(w) || GENERAL.test(w) || isPlace(w)) continue;
    if (CHECKED.some(([re, ok]) => re.test(w) && ok(p))) continue;
    out.push(w);
  }
  return out;
}
export function unconfirmedWords(clause, p) {
  const text = clause.replace(/1\s*인\s*가구/g, "1인가구").replace(ASIDE, " ").replace(AGE, " ").replace(SELF, " ");
  const alts = text.split(ALT);
  if (alts.length > 1 && alts.some((a) => a.trim() && !wordsOf(a, p).length)) return [];
  return wordsOf(text, p);
}
// ---------- 입력으로 확인되는 대상 → 조건 ----------
// 연소득 ○ 이하, 만 ○~○세, 무주택, 1인가구, 월세·전세, 미취업·구직은 사용자가 입력하는 조건이라
// 확인 필요로 넘기지 않고 조건으로 바꿔요 (맞으면 맞음, 아니면 안 맞음).
// 나열("미취업자 또는 재직자")은 하나만 맞아도 되니까 좁히지 않고, 우대·가점 문장의 대상도 조건으로 쓰지 않아요.
const SOFT_AFTER = /^[^.。]{0,12}?(우대|가점|가산|우선|제외)/;
function conditionsOf(clause) {
  const plain = clause.replace(ASIDE, " ");
  if (ALT.test(plain) || /(?:^|\s)등$|\s등\s/.test(plain)) return null;
  const c = {};
  const inc = plain.match(/연\s*소득\s*(\d[\d,.]*)\s*(억|천만|만)?\s*원\s*(?:이하|미만)/);
  if (inc) {
    const n = parseFloat(inc[1].replace(/,/g, ""));
    c.maxIncome = Math.round(inc[2] === "억" ? n * 10000 : inc[2] === "천만" ? n * 1000 : inc[2] === "만" ? n : n / 10000);
  }
  const age = plain.match(/(?:만\s*)?(\d{1,2})\s*세?\s*(?:~|∼|～|-)\s*(?:만\s*)?(\d{1,2})\s*세(?:\s*(이하|미만))?/) ||
    plain.match(/(?:만\s*)?(\d{1,2})\s*세\s*이상\s*(?:만\s*)?(\d{1,2})\s*세\s*(이하|미만)/);
  // 아이·자녀 나이(만 12세 이하 등)는 신청하는 사람 나이가 아니에요
  if (age && +age[1] < +age[2] && +age[2] >= 15 && !/아동|자녀|영유아|유아|아이|초등|어린이|출산|임산부|돌보|돌봄/.test(plain)) { c.minAge = +age[1]; c.maxAge = +age[2] - (age[3] === "미만" ? 1 : 0); }
  if (/무주택/.test(plain)) c.needsNoHouse = true;
  if (/1\s*인\s*가구/.test(plain)) c.singleOnly = true;
  if (/전\s*[·ㆍ/]?\s*월세/.test(plain)) c.rent = ["전세", "월세"];
  else if (/월세/.test(plain) && !/전세/.test(plain)) c.rent = ["월세"];
  else if (/전세/.test(plain) && !/월세/.test(plain)) c.rent = ["전세"];
  if (/(?<![가-힣])(미취업|구직)/.test(plain)) c.jobs = ["0013003"];
  // 입력 칸이 있는 특화 대상
  const t = [["고립은둔", /고립\s*[·ㆍ・‧/]?\s*은둔/], ["자립준비", /자립\s*준비|보호\s*종료/], ["가족돌봄", /가족\s*돌봄/], ["주거취약", /주거\s*취약/]].filter(([, re]) => re.test(plain)).map(([k]) => k);
  if (t.length === 1) c.targets = t;
  return Object.keys(c).length ? c : null;
}
export function conditionsFrom(texts) {
  const full = `${texts.expl || ""} ${texts.support || ""} ${texts.extra || ""} ${texts.how || ""}`;
  const out = {};
  const clauses = targetClauses(texts);
  // 같은 정책의 다른 대상 문장에 재직·창업이 있으면 하는 일을 좁히지 않아요 (과정이 여럿인 사업)
  const otherJobs = clauses.some((c) => /재직|근로자|직장인|취업자|창업/.test(c));
  for (const clause of clauses) {
    const at = full.indexOf(clause);
    if (at >= 0 && SOFT_AFTER.test(full.slice(at + clause.length))) continue;
    const c = conditionsOf(clause);
    if (c) for (const k of Object.keys(c)) if (!(k in out) && !(k === "jobs" && otherJobs)) out[k] = c[k];
  }
  return out;
}

// 확인되지 않는 첫 대상 문장 (없으면 null)
export function checkTargetOf(texts, p) {
  for (const c of targetClauses(texts)) if (unconfirmedWords(c, p).length) return c.length > 80 ? c.slice(0, 79).trimEnd() + "…" : c;
  return null;
}
