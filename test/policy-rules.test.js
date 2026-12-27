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
