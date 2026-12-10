// tmp/youth-all.json(온통청년 원본) → public/data/policies-live.json(화면용)
// 신청이 끝난 정책은 빼고, 지금 화면의 매칭 형식(나이·지역·소득·취업·주거)으로 바꿉니다.
import { readFileSync, writeFileSync } from "node:fs";

const SRC = new URL("../tmp/youth-all.json", import.meta.url);
const OUT = new URL("../public/data/policies-live.json", import.meta.url);
const raw = JSON.parse(readFileSync(SRC, "utf8"));

const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ""); // 한국 날짜

// 법정동 시도 코드 앞 2자리 → 화면의 지역 이름 (12: 전남광주통합특별시)
const SIDO = {
  11: ["서울"], 26: ["부산"], 27: ["대구"], 28: ["인천"], 29: ["광주"], 30: ["대전"], 31: ["울산"], 36: ["세종"],
  41: ["경기"], 42: ["강원"], 51: ["강원"], 43: ["충북"], 44: ["충남"], 45: ["전북"], 52: ["전북"],
  46: ["전남"], 12: ["광주", "전남"], 47: ["경북"], 48: ["경남"], 50: ["제주"]
};
const ALL_EMP = ["재직", "구직", "학생"];
const ALL_HOUSE = ["월세", "전세", "자가", "부모님집"];
const JOB = {
  "0013001": ["재직"], "0013002": ["재직"], "0013004": ["재직"], "0013005": ["재직"], "0013007": ["재직"], "0013008": ["재직"],
  "0013003": ["구직", "학생"], "0013006": ["구직"]
};
const CATEGORY = [
  [/주거/, "주거"], [/일자리/, "일자리"], [/교육/, "교육"], [/금융|복지|문화/, "복지·문화"], [/참여|기반|권리/, "참여"]
];

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
// "○ 지원내용 : ..." 같은 머리표·항목 이름을 떼서 카드에 읽기 좋게 만들어요
const BULLETS = "○●◦•❍❏□■▶▷▸►◆◇";
const tidy = (s) => clean(String(s ?? "").replace(/\p{Co}/gu, " "))
  .replace(new RegExp(`^[\\s${BULLETS}\\-–※>]+`), "")
  .replace(/^(지원\s*내용|사업\s*내용|지원\s*규모|내용)\s*[:：]\s*/, "")
  .replace(new RegExp(`\\s*[${BULLETS}]\\s*`, "g"), " ")
  .trim();
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const ymd = (s) => (/^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null);
const isEmpty = (s) => !s || s === "-" || s === "해당없음" || s === "없음";

// 시도마다 전체 시군구 코드 모으기 (전국 대상 정책에 모든 코드가 들어 있어요)
const fullSido = {};
for (const p of raw.policies) {
  for (const z of clean(p.zipCd).split(",").filter(Boolean)) (fullSido[z.slice(0, 2)] ??= new Set()).add(z);
}

let dropped = { closed: 0, expired: 0, noRegion: 0 };
const out = [];
for (const p of raw.policies) {
  const name = clean(String(p.plcyNm ?? "").replace(/\p{Co}/gu, ""));
  // 1) 신청이 끝난 정책 빼기
  if (p.aplyPrdSeCd === "0057003" || /\(?\s*(접수\s*)?마감\s*\)?/.test(name.slice(0, 12))) { dropped.closed++; continue; }
  const [start, end] = clean(p.aplyYmd).split("~").map((x) => x.trim());
  if (/^\d{8}$/.test(end || "") && end < today) { dropped.expired++; continue; }
  const bizEnd = clean(p.bizPrdEndYmd);
  if (/^\d{8}$/.test(bizEnd) && bizEnd < today) { dropped.expired++; continue; }

  // 2) 지역
  const zips = clean(p.zipCd).split(",").filter(Boolean);
  const sidoCodes = [...new Set(zips.map((z) => z.slice(0, 2)))];
  if (!sidoCodes.length) { dropped.noRegion++; continue; }
  const nationwide = sidoCodes.length >= 15;
  const regions = nationwide ? ["전국"] : [...new Set(sidoCodes.flatMap((c) => SIDO[c] || []))];
  if (!regions.length) { dropped.noRegion++; continue; }
  const partial = !nationwide && sidoCodes.some((c) => zips.filter((z) => z.startsWith(c)).length < (fullSido[c]?.size || 0) * 0.9);

  // 3) 나이 (0이나 99 같은 값은 '제한 없음')
  let minAge = parseInt(p.sprtTrgtMinAge, 10) || 0;
  let maxAge = parseInt(p.sprtTrgtMaxAge, 10) || 0;
  if (!maxAge || maxAge >= 99) { minAge = minAge || 0; maxAge = 99; }

  // 4) 소득: 연소득 상한이 숫자로 있을 때만 걸러요. 나머지는 안내 문구로 보여줘요.
  let maxIncome = null, incomeNote = "";
  if (p.earnCndSeCd === "0043002") {
    const mx = parseInt(p.earnMaxAmt, 10) || 0, mn = parseInt(p.earnMinAmt, 10) || 0;
    if (mx > 0) maxIncome = mx;
    incomeNote = mx > 0 ? `연소득 ${mn ? mn.toLocaleString() + "~" : ""}${mx.toLocaleString()}만 원${mn ? "" : " 이하"}` : "";
  } else if (p.earnCndSeCd === "0043003" && !isEmpty(clean(p.earnEtcCn))) {
    incomeNote = cut(clean(p.earnEtcCn), 120);
  }

  // 5) 취업 상태
  const jobs = clean(p.jobCd).split(",").filter(Boolean);
  const employment = !jobs.length || jobs.some((j) => !JOB[j]) ? ALL_EMP : [...new Set(jobs.flatMap((j) => JOB[j]))];

  // 6) 주거 형태: 월세·전세 정책만 좁혀요
  const lclsf = clean(p.lclsfNm), mclsf = clean(p.mclsfNm);
  const text = `${name} ${clean(p.plcySprtCn)}`;
  let housing = ALL_HOUSE;
  if (/주거/.test(lclsf) || /전월세/.test(mclsf)) {
    const m = /월세/.test(text), j = /전세/.test(text);
    if (m && !j) housing = ["월세"];
    else if (j && !m) housing = ["전세"];
    else if (m && j) housing = ["월세", "전세"];
  }

  // 7) 신청 기간
  const startD = ymd(start || ""), endD = ymd(end || "");
  const deadline = endD || (p.aplyPrdSeCd === "0057002" ? "상시" : "공고 확인");

  const category = (CATEGORY.find(([re]) => re.test(lclsf)) || [null, "기타"])[1];
  const support = tidy(p.plcySprtCn), expl = tidy(p.plcyExplnCn);
  const detailUrl = `https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/${p.plcyNo}`;
  const url = [clean(p.aplyUrlAddr), clean(p.refUrlAddr1)].find((u) => /^https?:\/\//.test(u)) || detailUrl;
  const docs = tidy(p.sbmsnDcmntCn), how = tidy(p.plcyAplyMthdCn), extra = tidy(p.addAplyQlfcCndCn), no = tidy(p.ptcpPrpTrgtCn);

  out.push({
    id: p.plcyNo,
    name,
    minAge, maxAge, regions, maxIncome, employment, housing,
    benefit: cut(support || expl, 140),
    deadline,
    applyStart: startD,
    url,
    detailUrl,
    category,
    sub: mclsf.split(",")[0],
    org: clean(p.sprvsnInstCdNm),
    partial,
    incomeNote,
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

writeFileSync(OUT, JSON.stringify({ fetchedAt: raw.fetchedAt, builtAt: new Date().toISOString(), count: out.length, policies: out }));
const size = (JSON.stringify(out).length / 1024 / 1024).toFixed(2);
console.log(`✅ ${out.length}건 → public/data/policies-live.json (${size}MB)`);
console.log(`   빠진 정책: 마감 ${dropped.closed}건, 기간 지남 ${dropped.expired}건, 지역 없음 ${dropped.noRegion}건`);
