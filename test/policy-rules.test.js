// 온통청년 원본 → 화면용 정책 변환 규칙 테스트 (scripts/policy-rules.js)
import test from "node:test";
import assert from "node:assert/strict";
import { buildPolicy } from "../scripts/policy-rules.js";
import { SIGUNGU } from "../scripts/regions.js";

// 온통청년에서 '전국'으로 들어오는 정책처럼 시·군·구 코드를 모두 붙여요
const ALL_ZIPS = Object.values(SIGUNGU).flat().map(([c]) => c).join(",");
const RAW = {
  plcyNo: "T1", plcyNm: "테스트 청년 지원", plcyExplnCn: "", plcySprtCn: "", addAplyQlfcCndCn: "", ptcpPrpTrgtCn: "",
  lclsfNm: "복지문화", mclsfNm: "취약계층 및 금융지원", plcyPvsnMthdCd: "0042008", aplyPrdSeCd: "0057002", aplyYmd: "", bizPrdEndYmd: "",
  zipCd: ALL_ZIPS, sprtTrgtMinAge: "19", sprtTrgtMaxAge: "39", earnCndSeCd: "0043001", earnMinAmt: "0", earnMaxAmt: "0", earnEtcCn: "",
  jobCd: "0013010", schoolCd: "0049010", sbizCd: "0014010", mrgSttsCd: "0055003", sprvsnInstCdNm: "보건복지부",
  aplyUrlAddr: "", refUrlAddr1: "", sbmsnDcmntCn: "", plcyAplyMthdCn: ""
};
const build = (over) => buildPolicy({ ...RAW, ...over }, { today: "20261227" }).policy;

test("원인 ① 설명·혜택 문장에만 있는 대상도 특화 대상으로 읽어요", () => {
  assert.deepEqual(build({ plcySprtCn: "쪽방, 고시원 등에 거주하는 주거취약계층이 공공임대 주택 이주 시 이사비 지원" }).targets, ["주거취약"]);
  assert.deepEqual(build({ plcySprtCn: "(사업대상) 고립은둔 청년 (지원내용) SNS 상담" }).targets, ["고립은둔"]);
  assert.deepEqual(build({ plcyExplnCn: "고립·은둔 청년의 사회 복귀를 돕는 프로그램" }).targets, ["고립은둔"]);
  assert.deepEqual(build({ addAplyQlfcCndCn: "보호종료 5년 이내 자립준비청년" }).targets, ["자립준비"]);
  assert.deepEqual(build({ plcySprtCn: "(대상) 기초생활수급자 청년에게 자립 장려금 지원" }).sbiz, ["0014003"]);
  assert.deepEqual(build({ plcySprtCn: "임차급여를 지급받는 수급가구 내 만 19세 이상 30세 미만의 미혼자녀" }).sbiz, ["0014003"]);
});

test("원인 ① 대상이 아니라 우대·제외·예시로 나오는 단어는 대상으로 보지 않아요", () => {
  // 고시원이 '사는 집 종류'의 하나로 나오는 경우
  assert.equal(build({ plcySprtCn: "주택, 오피스텔, 고시원 등에 거주하는 무주택 청년에게 월세 지원" }).targets, null);
  // 수급자가 예외·우대로 나오는 경우
  assert.equal(build({ plcySprtCn: "※ 주거급여 수급자의 경우 대출한도에서 주거급여 수급액만큼 제외" }).sbiz, null);
  assert.equal(build({ addAplyQlfcCndCn: "청년 누구나 (기초생활수급자 우선 선발)" }).sbiz, null);
  assert.equal(build({ plcySprtCn: "주거취약계층 가점 부여" }).targets, null);
  // 일반 청년과 함께 대상인 경우
  assert.equal(build({ plcySprtCn: "청년 및 고립·은둔 청년 누구나 참여" }).targets, null);
  // 여러 대상 중 하나로 나열된 경우 (그 대상만 받는 게 아니라서)
  assert.equal(build({ plcySprtCn: "참여 이력이 없는 구직단념청년 및 아동복지시설 등에서 퇴소한 자립준비청년 등(18세~34세)" }).targets, null);
  assert.equal(build({ plcySprtCn: "(사업 대상) 저소득층, 청년, 신혼부부 등 주거취약계층" }).targets, null);
  assert.equal(build({ plcySprtCn: "신규 입사한 청년 및 쉼표(고립·은둔) 청년에게 지원 (고립은둔청년) 6개월" }).targets, null);
  assert.equal(build({ plcySprtCn: "저소득층: 기초생활수급자 및 차상위계층 53% 환급" }).sbiz, null);
  assert.equal(build({ addAplyQlfcCndCn: "만 19~34세(단, 수급자‧차상위자는 15~39세)" }).sbiz, null);
  assert.equal(build({ plcySprtCn: "(주요내용)주거취약계층 청년 및 귀농귀촌청년들에게 저렴한 비용" }).targets, null);
  assert.equal(build({ plcySprtCn: "ㅇ 구직단념청년 ㅇ 자립준비청년: 아동복지시설 퇴소 5년이내 청년 ㅇ 청소년복지시설 입퇴소 청년" }).targets, null);
  // ※ 덧붙임 문장 (중복 지원 불가 안내 등)
  assert.equal(build({ plcySprtCn: "쉼터 퇴소 청소년 자립지원수당 ※ 보호종료아동 자립수당 수령 이력이 있는 자는 중복지원 불가" }).targets, null);
  // 참여 제한에 나오는 단어는 대상이 아니에요
  assert.equal(build({ ptcpPrpTrgtCn: "기초생활수급자는 참여 불가" }).sbiz, null);
});

test("원인 ① 이미 다른 특화 대상 코드가 있으면 글에서 읽은 수급자를 더하지 않아요 (조건이 느슨해지지 않게)", () => {
  assert.deepEqual(build({ sbizCd: "0014005", plcySprtCn: "(대상) 기초생활수급자" }).sbiz, ["0014005"]);
});

test("원인 ② 참여 제한·추가 자격의 출생연도를 나이 조건으로 바꿔요 (만든 날 기준)", () => {
  // 2026년에 2009년생 이후 = 만 17세까지
  const a = build({ sprtTrgtMinAge: "18", sprtTrgtMaxAge: "26", ptcpPrpTrgtCn: "'2009년생 이후부터 지원 가능" });
  assert.deepEqual([a.minAge, a.maxAge, a.birthNote], [18, 17, "2009년생 이후"]);
  assert.equal(build({ plcySprtCn: "(사업대상) 만18세~26세 청년('09년생부터 지원)" }).maxAge, 17);
  // 1992.1.1. 이후 출생 = 2026년 12월에 만 34세까지
  const b = build({ addAplyQlfcCndCn: "1992.1.1. 이후 출생자" });
  assert.deepEqual([b.minAge, b.maxAge, b.birthNote], [19, 34, "1992년생 이후"]);
  // 1월 1일이 아니면 생일이 지났는지까지 봐요: 1990.12.31. 이후 출생 → 12월 27일에는 만 35세까지
  assert.equal(build({ addAplyQlfcCndCn: "1990년 12월 31일 이후 출생한 청년" }).maxAge, 35);
  // 기간: 1987.1.1.~2007.12.31. 출생자 → 만 18~39세, 온통청년 코드(19~45세)와 겹치는 19~39세
  const c = build({ sprtTrgtMaxAge: "45", addAplyQlfcCndCn: "1987. 1. 1. ~ 2007. 12. 31. 출생자" });
  assert.deepEqual([c.minAge, c.maxAge, c.birthNote], [19, 39, "1987~2007년생"]);
  // 이전 출생 → 아래쪽 나이
  assert.equal(build({ sprtTrgtMinAge: "0", addAplyQlfcCndCn: "2007.1.1. 이전 출생자" }).minAge, 19);
});

test("원인 ② 출생연도가 코드보다 좁히지 않으면(원문 오타 포함) 코드 나이를 그대로 써요", () => {
  // "15세~34세, 2026년 기준 1992. 1. 1.~2021. 12. 31. 출생" (2011을 2021로 잘못 적음)
  const a = build({ sprtTrgtMinAge: "15", sprtTrgtMaxAge: "34", plcySprtCn: "청년층(15세~34세, 2026년 기준 1992. 1. 1.~2021. 12. 31. 출생)" });
  assert.deepEqual([a.minAge, a.maxAge, a.birthNote], [15, 34, undefined]);
});

test("원인 ② 자녀의 출생일이나 출생연도 없는 문장은 나이 조건으로 보지 않아요", () => {
  const a = build({ plcySprtCn: "2024년 1월 1일 이후 출생한 자녀를 둔 청년 부부" });
  assert.deepEqual([a.minAge, a.maxAge, a.birthNote], [19, 39, undefined]);
  assert.equal(build({ addAplyQlfcCndCn: "자녀(2023.1.1. 이후 출생자) 양육 가구" }).maxAge, 39);
  assert.equal(build({ addAplyQlfcCndCn: "1월 1일 이후 출생자" }).maxAge, 39);
});

test("원인 ③ 이름의 긴 시·도 이름(충청북도, 경상남도 …)도 지역으로 읽어요", () => {
  const a = build({ plcyNm: "충청북도 취업박람회" });
  assert.deepEqual([a.nationwide, a.regions], [false, ["충북"]]);
  assert.deepEqual(build({ plcyNm: "2026 경상남도 청년 일자리" }).regions, ["경남"]);
  assert.deepEqual(build({ plcyNm: "전북특별자치도 청년 정착 지원" }).regions, ["전북"]);
  // 시·도 두 곳이 나오면 어느 한 곳으로 정하지 않아요
  assert.equal(build({ plcyNm: "충청북도·충청남도 공동 박람회" }).nationwide, true);
});

test("원인 ③ 지역 코드가 사실상 전국인데 본문에 '○○군에 거주'·'관내'가 있으면 그 지역 정책으로 봐요", () => {
  const a = build({ plcySprtCn: "ㅇ (목적)관내 청년기업 융자지원 ㅇ (대상)의성군에 거주중인 청년기업", sprvsnInstCdNm: "경상북도 의성군" });
  assert.deepEqual([a.nationwide, a.regions, a.zips], [false, ["경북"], ["47730"]]);
  // '관내'만 있으면 운영 기관의 지역 (대구광역시 북구 → 대구 북구, 중구·북구처럼 흔한 이름도 시·도와 함께 찾아요)
  const b = build({ addAplyQlfcCndCn: "관내 거주 청년", sprvsnInstCdNm: "대구광역시 북구 경제교통국" });
  assert.deepEqual([b.regions, b.zips], [["대구"], ["27230"]]);
  // 시·도 기관이면 시·도 전체
  const c = build({ plcySprtCn: "도내 거주 청년", sprvsnInstCdNm: "충청남도 일자리노동정책과" });
  assert.deepEqual([c.regions, c.wholeSido], [["충남"], ["충남"]]);
  assert.deepEqual(build({ addAplyQlfcCndCn: "신청일 기준 서울특별시에 주민등록을 둔 청년" }).regions, ["서울"]);
});

test("원인 ③ 전국 정책이거나 지역을 하나로 정할 수 없으면 그대로 전국이에요", () => {
  assert.equal(build({ plcySprtCn: "전국 청년 누구나 (의성군에 거주하는 청년 우대)", sprvsnInstCdNm: "경상북도 의성군" }).nationwide, true);
  assert.equal(build({ plcySprtCn: "관내 대학 연계 프로그램", sprvsnInstCdNm: "보건복지부" }).nationwide, true);
  assert.equal(build({ plcySprtCn: "서울시 거주 또는 부산시 거주 청년" }).nationwide, true);
  assert.equal(build({ plcySprtCn: "거주지 무관, 의성군 거주 청년 우선" }).nationwide, true);
});

test("원인 ④ 회사·사업장이 신청하는 지원은 개인 대상이 아니에요", () => {
  assert.equal(build({ plcyNm: "클린사업장 조성지원 사업", plcySprtCn: "중소사업장의 유해·위험요인 개선에 필요한 비용의 일부 지원" }).personal, false);
  assert.equal(build({ plcyNm: "청년기업 융자지원사업", plcySprtCn: "ㅇ (대상)의성군에 거주중인 청년기업(소상공인, 중소기업) ㅇ (주요내용)소상공인5천만원, 중소기업 1억원 한도 융자지원" }).personal, false);
  assert.equal(build({ plcySprtCn: "(지원대상) 관내 중소기업 (지원내용) 청년 신규 채용 시 인건비 월 200만원 지원" }).personal, false);
  assert.equal(build({ addAplyQlfcCndCn: "대상: 도내 소재 사업장 및 법인" }).personal, false);
  assert.equal(build({ plcyNm: "청년창업특례보증 지원", plcySprtCn: "광주광역시 소재 청년 창업기업 대상 특례보증 지원" }).personal, false);
  assert.equal(build({ plcySprtCn: "ㅇ (대상)4차산업분야 완주군 청년 기업 ㅇ (주요내용) 사업화 지원" }).personal, false);
});

test("원인 ④ 개인이 신청할 수 있으면 회사 이야기가 나와도 개인 대상이에요", () => {
  assert.equal(build({ plcySprtCn: "중소기업 재직 청년에게 교통비 월 5만원 지원" }).personal, true);
  assert.equal(build({ plcySprtCn: "(대상) 중소기업에 재직 중인 청년 근로자" }).personal, true);
  assert.equal(build({ plcySprtCn: "(대상) 예비창업자 및 창업 3년 이내 청년기업 대표자" }).personal, true);
  assert.equal(build({ plcySprtCn: "청년 창업자에게 사업장 임차료 지원" }).personal, true);
  // "청년을 대상으로 기업과 함께 …"는 기업이 대상이 아니에요
  assert.equal(build({ plcySprtCn: "도내 청년을 대상으로 기업 맞춤형 교육훈련 제공" }).personal, true);
  // 대상 칸에 사람이 함께 있으면 개인 대상
  assert.equal(build({ plcySprtCn: "1. 대상 : 18~45세 이하 전남 거주 중소기업 및 사회적경제기업 근로 청년" }).personal, true);
  assert.equal(build({ plcySprtCn: "ㅇ (대상) 도내 원전 관련 기업.기관 취업 희망자 ㅇ (주요내용) 교육" }).personal, true);
  assert.equal(build({ plcySprtCn: "ㅇ (대상)1인 창조기업 및 창업에정자 ㅇ (주요내용) 공간 지원" }).personal, true);
  assert.equal(build({ plcySprtCn: "ㅇ (대상) 지역중소벤처기업, (예비)창업자, 포항시민 등 ㅇ (주요내용) 창업 지원" }).personal, true);
  // 대상 칸이 없어도 사람이 대상이라고 적혀 있으면 개인 대상
  assert.equal(build({ plcySprtCn: "청년 취업희망자 및 식품외식기업 대상으로 인턴 연수비 지원" }).personal, true);
  // 대상 칸 없이 회사 지원과 청년 지원이 섞인 사업은, 이름이 회사·창업 사업일 때만 회사 대상으로 봐요
  assert.equal(build({ plcyNm: "청년 엔지니어 육성 사업", plcySprtCn: "- 인턴십 참여 기업 대상 청년 인턴 인건비 일부 지원 - 근속 시 고용정주수당 지급" }).personal, true);
});

test("원인 ④ 시스템 구축·시설 건립처럼 신청할 수 없는 사업은 숨기는 정책과 같이", () => {
  assert.equal(build({ plcyNm: "공공임대 대기자통합시스템 구축" }).personal, false);
  assert.equal(build({ plcyNm: "청년 일자리 플랫폼 고도화" }).personal, false);
  assert.equal(build({ plcyNm: "청년복합문화센터 건립" }).personal, false);
  // 입주자·참여자를 모집하는 시설 운영은 신청할 수 있어요
  assert.equal(build({ plcyNm: "청년쉐어하우스 조성 및 운영" }).personal, true);
  assert.equal(build({ plcyNm: "청년 일자리 플랫폼 운영" }).personal, true);
});

test("원인 ⑤ 이름에 '월세'·'전세'가 있는 주거 정책은 그 주거 형태 조건을 걸어요", () => {
  // 본문에 '전세대출보증'이 나와도 이름이 월세대출이면 월세
  assert.deepEqual(build({ plcyNm: "주거안정월세대출", lclsfNm: "주거", mclsfNm: "전월세 및 주거급여 지원", plcySprtCn: "담보별 대출한도: 한국주택금융공사 전세대출보증" }).rent, ["월세"]);
  assert.deepEqual(build({ plcyNm: "청년 전세자금 대출이자 지원", lclsfNm: "주거", plcySprtCn: "월세 거주자는 별도 사업" }).rent, ["전세"]);
  // 주거 분류가 아니어도 이름이 월세 지원이면 월세
  assert.deepEqual(build({ plcyNm: "청년 월세 한시 특별지원" }).rent, ["월세"]);
  // 전월세는 둘 다, 교육·상담은 누구나
  assert.equal(build({ plcyNm: "청년 전월세 보증금 이자 지원", lclsfNm: "주거" }).rent, null);
  assert.equal(build({ plcyNm: "전세피해 예방 교육", lclsfNm: "주거" }).rent, null);
  // 이름이 전월세면 본문에 전세만 나와도 둘 다
  assert.equal(build({ plcyNm: "청년 전월세 임차보증금 대출이자 지원", lclsfNm: "주거", plcySprtCn: "전세자금 대출 이자 지원" }).rent, null);
  // '희망충전 월세'의 '전 월세'는 전월세가 아니에요
  assert.deepEqual(build({ plcyNm: "제주 청년 희망충전 월세 지원", lclsfNm: "주거" }).rent, ["월세"]);
});

test("원인 ⑥ 온통청년 나이 코드가 원문 나이와 어긋나면 표시해요", () => {
  assert.equal(build({ sprtTrgtMinAge: "34", sprtTrgtMaxAge: "99", plcySprtCn: "(대상) 만 19세~39세 청년" }).ageMismatch, true);
  assert.equal(build({ sprtTrgtMinAge: "19", sprtTrgtMaxAge: "39", addAplyQlfcCndCn: "만 18세 이상 34세 이하 청년" }).ageMismatch, true);
  // 같으면 표시하지 않아요 (여러 표기, '미만'은 한 살 아래까지)
  assert.equal(build({ plcySprtCn: "만 19~39세 청년" }).ageMismatch, undefined);
  assert.equal(build({ plcySprtCn: "만 19세 이상 39세 이하" }).ageMismatch, undefined);
  assert.equal(build({ plcySprtCn: "19세 이상 40세 미만" }).ageMismatch, undefined);
  // 원문에 범위가 여럿이면 하나라도 같으면 괜찮아요
  assert.equal(build({ sprtTrgtMinAge: "13", plcySprtCn: "가족돌봄청년 : 13~39세, 고립은둔청년 : 19~39세" }).ageMismatch, undefined);
  // 경계 1살 차이("45세 미만"인데 코드 45)는 같다고 봐요
  assert.equal(build({ sprtTrgtMinAge: "18", sprtTrgtMaxAge: "45", plcySprtCn: "만 18세 이상 45세 미만" }).ageMismatch, undefined);
  assert.equal(build({ sprtTrgtMinAge: "17", sprtTrgtMaxAge: "48", plcySprtCn: "18~49세 청년" }).ageMismatch, undefined);
  // 범위를 합치면 코드와 같은 경우 (가족돌봄 13~34세 + 고립은둔 19~39세 = 13~39세)
  assert.equal(build({ sprtTrgtMinAge: "13", plcySprtCn: "가족돌봄청년(13~34세), 고립은둔청년(19~39세)" }).ageMismatch, undefined);
  // 코드가 '제한 없음'이면 비교하지 않아요
  assert.equal(build({ sprtTrgtMinAge: "0", sprtTrgtMaxAge: "0", plcySprtCn: "만 18~39세" }).ageMismatch, undefined);
});

test("keepClosed: 마감된 정책도 만들 수 있어요 (정확도 표본 다시 판단용)", () => {
  const closed = { ...RAW, aplyYmd: "20260101 ~ 20260301" };
  assert.deepEqual(buildPolicy(closed, { today: "20261227" }), { drop: "expired" });
  assert.equal(buildPolicy(closed, { today: "20261227", keepClosed: true }).policy.id, "T1");
});

// ---------- 3단계 판단: 원문 대상이 입력한 조건으로 확인되는지 ----------
test("3단계: 원문 대상 문장이 입력한 조건으로 확인되지 않으면 checkTarget에 그 문장을 남겨요", () => {
  assert.equal(build({ plcySprtCn: "○정신건강 위험군에게 심리상담 서비스 바우처를 제공함" }).checkTarget, "정신건강 위험군");
  assert.equal(build({ plcySprtCn: "전국 응급의료기관에 자살시도로 내원한 자에게 치료비 지원" }).checkTarget, "자살시도로 내원한 자");
  assert.equal(build({ addAplyQlfcCndCn: "3개 대학(청암대, 동신대, 세한대) 문의 3개 대학 재학생 중 금연희망 청년" }).checkTarget, "3개 대학(청암대, 동신대, 세한대) 문의 3개 대학 재학생 중 금연희망 청년");
  assert.equal(build({ plcySprtCn: "ㅇ (대상) 도내 청소년 및 대학생 ㅇ (내용) 교육" }).checkTarget, "도내 청소년 및 대학생");
  // 각주(*)에서 끊어요
  assert.equal(build({ plcySprtCn: "(대상) 사회 진입을 위한 자금이 필요한 미취업 또는 취업초기 청년* * (개인신용평점 하위 20%)" }).checkTarget, "사회 진입을 위한 자금이 필요한 미취업 또는 취업초기 청년");
  assert.equal(build({ plcySprtCn: "입주 청년 크리에이터에게는 촬영 스튜디오를 저렴하게 제공" }).checkTarget, "입주 청년 크리에이터");
  // '이용자가 … 신청'처럼 절차 설명의 이용자는 대상 문장이 아니에요
  assert.equal(build({ plcyExplnCn: "정서적 어려움이 있는 국민에게 상담 제공", plcyAplyMthdCn: "이용자가 직접 제공기관을 선택하여 서비스 신청" }).checkTarget, "정서적 어려움이 있는 국민");
  // 꾸미는 말이 앞 목적어와 함께여야 뜻이 통해요
  assert.equal(build({ plcySprtCn: "주거급여를 받는 부부에게 이사비 지원" }).checkTarget, "주거급여를 받는 부부");
});

test("3단계: 일반 대상(청년·나이·도민·누구나·관심 있는/희망하는 청년)과 지역은 확인된 것으로 봐요", () => {
  for (const t of [
    "▪️ 대상: 주거정책에 관심있는 청년 ▪️ 내용: 강의",
    "ㅇ (대상)19~45세 청년 ㅇ (주요내용) 프로그램",
    "도민 문화 향유를 위해 1인당 6만원 쿠폰",
    "청년들에게 낮은 이자로 월세 대출 지원",
    "(대상) 서울시에 거주하는 만 19세 이상 39세 이하 청년",
    "첨단산업 분야 취·창업을 희망하는 청년(만19세 ~ 34세 이하 청년)",
    "(지원대상) 관내 거주 청년 누구나",
    "선정된 청년에게 월 50만원 지급",
    // 대상 중 하나가 '청년'·'도민'이면 누구나 (나머지는 함께 적힌 대상일 뿐)
    "(대상) 도내 무주택 신혼부부 및 청년",
    "(대상) SW중심대학 재학생 및 도민",
    // 누구나·가능이 적힌 괄호는 덧붙임
    "(지원대상) - (연령 기준) 19세~39세(공연관람, 프로그램 참여는 누구나 참여 가능) - (소득 기준) 해당없음",
    // 지역이 붙은 말, 스스로 고르는 대상
    "(대상) 경기도민 대학생 및 경기도내 청년",
    "(대상) 귀농귀촌 희망자",
    "(대상) 청년과 취·창업 준비생",
    // 주어("상담사가")는 대상이 아니에요
    "상담 신청 후 상담사가 청년에게 유선으로 연락",
    "중남미 지역기구에 우리 청년들을 파견",
    // 따옴표·괄호에 잘린 조각은 읽지 않아요
    "ㅇ ‘청년 모두를 위한 재무상담’을 받은 청년에게는 우대금리 제공"
  ]) assert.equal(build({ plcySprtCn: t }).checkTarget, undefined, t);
});

test("대상 문장은 말 덩어리 처음부터 뽑아요 (문장 중간에서 자르지 않아요)", () => {
  assert.equal(build({ plcyExplnCn: "월세 부담으로 고민인 청년들에게 청년전용 월세자금 대출" }).checkTarget, "월세 부담으로 고민인 청년들");
  assert.equal(build({ plcySprtCn: "사회초년생 등 내 집 찾기가 어려운 1인가구에게 전월세 계약상담 제공" }).checkTarget, "내 집 찾기가 어려운 1인가구");
});

test("입력으로 확인되는 대상은 조건으로 바꿔요: 연소득·나이·무주택·1인가구·사는 집·하는 일", () => {
  const a = build({ plcySprtCn: "ㅁ대상: 연소득 7천만원 이하인 만 19~34세 무주택 청년 ㅇ (전세) 보증금 7억원 이하" });
  assert.equal(a.checkTarget, undefined);
  assert.equal(a.maxIncome, 7000);
  assert.deepEqual([a.minAge, a.maxAge], [19, 34]);
  assert.equal(a.needsNoHouse, true);
  const b = build({ plcyAplyMthdCn: "참여기관 모집·선정 후 미취업 청년이 면접정장 무료대여 서비스 신청" });
  assert.equal(b.checkTarget, undefined);
  assert.deepEqual(b.jobs, ["0013003"]);
  assert.deepEqual(build({ plcySprtCn: "(대상) 구직 청년" }).jobs, ["0013003"]);
  assert.equal(build({ plcySprtCn: "(대상) 군포시 거주(예정) 1인 가구 청년" }).checkTarget, undefined);
  const c = build({ plcySprtCn: "(대상) 관내 1인가구 청년" });
  assert.equal(c.checkTarget, undefined);
  assert.equal(c.singleOnly, true);
  assert.deepEqual(build({ plcySprtCn: "(대상) 월세로 거주하는 청년" }).rent, ["월세"]);
  assert.deepEqual(build({ plcySprtCn: "(대상) 전세로 거주하는 청년" }).rent, ["전세"]);
  assert.equal(build({ plcySprtCn: "(대상) 연소득 3,600만원 이하 청년" }).maxIncome, 3600);
  // "청년, 신혼부부 등 주거취약계층"은 청년도 대상이에요 (청년이 예시로 들어간 대상)
  const h = build({ plcyExplnCn: "청년, 신혼부부 등 주거취약계층을 대상으로 주택 중개보수를 지원", addAplyQlfcCndCn: "(대상자) 중개보수 먼저 지급→ (市) 자부담(1천원) 공제하고 지원" });
  assert.equal(h.targets, null);
  assert.equal(h.checkTarget, undefined);
  // 입력 칸이 있는 특화 대상(고립·은둔 등)도 대상 문장에 있으면 조건으로
  const g = build({ plcyExplnCn: "고립·은둔청년과 가족에 대한 맞춤지원", addAplyQlfcCndCn: "서울시 거주 19~39세 고립·은둔 청년" });
  assert.deepEqual(g.targets, ["고립은둔"]);
  assert.equal(g.checkTarget, undefined);
  // 확인 안 되는 말이 남아도 확인되는 조건은 걸러요 (1인가구는 걸고, 나머지는 확인 필요)
  const d = build({ plcySprtCn: "사회초년생 등 내 집 찾기가 어려운 1인가구에게 전월세 계약상담 제공" });
  assert.equal(d.singleOnly, true);
  assert.equal(d.checkTarget, "내 집 찾기가 어려운 1인가구");
});

test("조건으로 바꾸지 않는 경우: 나열·우대 문장, 코드가 이미 있는 나이·소득", () => {
  // 나열이면 하나만 맞아도 되니까 좁히지 않아요
  assert.equal(build({ plcySprtCn: "(대상) 미취업자 또는 재직자" }).jobs, null);
  assert.equal(build({ plcySprtCn: "(대상) 도내 무주택 신혼부부 및 청년" }).checkTarget, undefined);
  // "등"이 붙으면 다른 대상도 있다는 뜻이에요
  assert.equal(build({ plcySprtCn: "(대상) 미취업 청년 등" }).jobs, null);
  // 다른 대상 문장에 재직·창업이 있으면 하는 일을 좁히지 않아요
  assert.equal(build({ plcySprtCn: "(대상) 미취업 청년 (내용) 상담", addAplyQlfcCndCn: "중소·중견기업 재직 청년" }).jobs, null);
  // 아이·자녀 나이는 신청하는 사람 나이가 아니에요
  assert.deepEqual([build({ sprtTrgtMinAge: "0", sprtTrgtMaxAge: "0", plcySprtCn: "(대상) 만 12세 이하 아동 (0~12세)" }).maxAge], [99]);
  assert.equal(build({ sprtTrgtMinAge: "0", sprtTrgtMaxAge: "0", plcySprtCn: "(대상) 긴급돌봄이 필요한 0~12세(를 돌보는 부모)" }).maxAge, 99);
  // 교육·예방 사업은 사는 집으로 좁히지 않아요
  assert.equal(build({ plcyNm: "전세사기 피해 예방 아카데미", plcySprtCn: "(대상) 전세로 거주하는 청년" }).rent, null);
  // 우대·가점 문장의 대상은 조건이 아니에요
  assert.equal(build({ plcySprtCn: "미취업 청년에게 가점 부여" }).jobs, null);
  // 대상 문장의 나이가 온통청년 나이 코드보다 넓으면 코드를 그대로 둬요
  const e = build({ sprtTrgtMinAge: "19", sprtTrgtMaxAge: "39", plcySprtCn: "(대상) 만 19~45세 청년" });
  assert.deepEqual([e.minAge, e.maxAge], [19, 39]);
  // 소득 상한 코드가 있으면 그대로 둬요
  assert.equal(build({ earnCndSeCd: "0043002", earnMaxAmt: "5000", plcySprtCn: "(대상) 연소득 7천만원 이하 청년" }).maxIncome, 5000);
});

test("3단계: 앱이 실제로 거르는 조건이면 확인된 것으로 봐요 (코드가 있을 때만)", () => {
  // 취업 상태 코드가 '미취업'이면 미취업 청년은 확인됨
  assert.equal(build({ jobCd: "0013003", plcySprtCn: "(대상) 미취업 청년" }).checkTarget, undefined);
  // 무주택·월세는 본문 규칙이 잡아요
  assert.equal(build({ lclsfNm: "주거", plcySprtCn: "(대상) 월세로 거주하는 무주택 청년" }).checkTarget, undefined);
  // 글에서 읽은 대상(고립은둔)도 확인됨
  assert.equal(build({ plcySprtCn: "(사업대상) 고립은둔 청년 (지원내용) SNS 상담" }).checkTarget, undefined);
});

test("3단계: 참여 제한의 '재학생 참여 제한'은 noStudents", () => {
  assert.equal(build({ ptcpPrpTrgtCn: "◦(구직청년 프로그램) 재학생의 참여 제한(졸업예정자는 가능)" }).noStudents, true);
  assert.equal(build({ plcyExplnCn: "청년(비재학생) 대상으로 단기 집중교육" }).noStudents, true);
  assert.equal(build({ plcyExplnCn: "청년(비재학생) 대상으로 단기 집중교육" }).checkTarget, undefined);
  assert.equal(build({ ptcpPrpTrgtCn: "타 사업 참여자는 참여 제한" }).noStudents, undefined);
});

test("회사·기관 대상 확장: 사업주, 대학·연구소·기관에 주는 지원은 개인 대상 아님", () => {
  assert.equal(build({ plcyExplnCn: "소속 근로자의 필요에 따라 유연근무 사용을 허용한 사업주를 지원" }).personal, false);
  assert.equal(build({ plcyExplnCn: "이공분야 대학부설연구소의 인프라 지원을 통해 대학의 연구거점을 구축" }).personal, false);
  assert.equal(build({ plcyExplnCn: "대학의 취업지원 기능을 통합하여 역량 강화", plcySprtCn: "프로그램 운영비 지원" }).personal, false);
  // 기관을 통해 청년에게 주는 지원은 개인 대상
  assert.equal(build({ plcySprtCn: "대학의 교육 체계와 교내 기반 시설(인프라)을 활용하여 청년들에게 재도약 기회를 제공" }).personal, true);
});
