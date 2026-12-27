// 자격 비교 규칙 테스트 (public/js/match.js)
import test from "node:test";
import assert from "node:assert/strict";

await import("../public/js/match.js");
const M = globalThis.YbfMatch;
M.setRegions({
  sigungu: { 서울: [["11440", "마포구"], ["11470", "양천구"]], 인천: [["28125", "제물포구"]] },
  oldCodes: { "28125": ["28110", "28140"] },
  wholeSido: { "30000": "대전" }
});

const USER = { age: 27, sido: "서울", sigungu: "11440", income: 3000, hhSize: 1, hhIncome: null, job: "재직", school: "대학 졸업", marriage: "미혼", housing: "월세", tags: [], interests: [], showAll: false };
const POLICY = { id: "x", source: "온통청년", minAge: 19, maxAge: 39, nationwide: true, regions: ["전국"], maxIncome: null, medianPct: null, incomeNote: "", jobs: null, schools: null, sbiz: null, marriage: null, rent: null, needsNoHouse: false, needsLiveApart: false, targets: null, personal: true, interest: "주거", deadline: "상시" };
const ok = (u, p) => M.check({ ...USER, ...u }, { ...POLICY, ...p }).ok;

test("시·군·구 정책은 그 동네 사람에게만 보여요", () => {
  assert.equal(ok({}, { nationwide: false, regions: ["서울"], zips: ["11440"], wholeSido: [] }), true);
  assert.equal(ok({ sigungu: "11470" }, { nationwide: false, regions: ["서울"], zips: ["11440"], wholeSido: [] }), false);
});

test("행정구역이 바뀌어도 예전 코드 정책을 찾아요 (인천 중구 → 제물포구)", () => {
  assert.equal(ok({ sido: "인천", sigungu: "28125" }, { nationwide: false, regions: ["인천"], zips: ["28110"], wholeSido: [] }), true);
});

test("기준 중위소득 %는 가구원 수로 계산해요", () => {
  // 2026년 2인 가구 중위소득 4,199,292원 × 60% ≈ 월 252만 원
  const p = { medianPct: 60 };
  assert.equal(ok({ hhSize: 2, hhIncome: 2400 }, p), true);  // 월 200만 원
  assert.equal(ok({ hhSize: 2, hhIncome: 3600 }, p), false); // 월 300만 원
  // 가구 소득을 모르면 빼지 않고 '확인 필요'로 남겨요
  const r = M.check({ ...USER, hhSize: 3 }, { ...POLICY, ...p });
  assert.equal(r.ok, true);
  assert.match(r.warns[0], /중위소득 60%/);
});

test("학력·혼인·특화 대상 조건을 지켜요", () => {
  assert.equal(ok({}, { schools: ["0049005"] }), false);
  assert.equal(ok({ school: "대학 재학" }, { schools: ["0049005"] }), true);
  assert.equal(ok({}, { marriage: "기혼" }), false);
  assert.equal(ok({}, { sbiz: ["0014001"] }), false);
  assert.equal(ok({ tags: ["중소기업"] }, { sbiz: ["0014001"] }), true);
});

test("주거 조건: 자가는 무주택 정책에서, 부모님 집은 독립 거주 정책에서 빠져요", () => {
  assert.equal(ok({ housing: "자가" }, { needsNoHouse: true }), false);
  assert.equal(ok({ housing: "부모님집" }, { needsLiveApart: true }), false);
  assert.equal(ok({ housing: "전세" }, { rent: ["월세"] }), false);
});

test("관심 분야를 고르면 그 분야만, 참여형 정책은 기본으로 숨겨요", () => {
  assert.equal(ok({ interests: ["취업"] }, {}), false);
  assert.equal(ok({ interests: ["주거", "취업"] }, {}), true);
  const r = M.check(USER, { ...POLICY, personal: false });
  assert.equal(r.ok, false);
  assert.equal(r.onlyHidden, true);
  assert.equal(ok({ showAll: true }, { personal: false }), true);
});

test("나에게 더 딱 맞는 정책이 먼저 나와요", () => {
  const local = { ...POLICY, id: "local", nationwide: false, regions: ["서울"], zips: ["11440"], wholeSido: [] };
  const national = { ...POLICY, id: "national" };
  const { list } = M.findMatches(USER, [national, local]);
  assert.deepEqual(list.map((x) => x.p.id), ["local", "national"]);
});

test("연소득을 비워 두면 소득 조건은 빼지 않고 '확인 필요'로 남겨요", () => {
  const r = M.check({ ...USER, income: null }, { ...POLICY, maxIncome: 3500 });
  assert.equal(r.ok, true);
  assert.equal(r.reasons.some((x) => /연소득/.test(x)), false);
  assert.match(r.warns[0], /연소득 3,500만 원 이하인지 확인 필요/);
  // 1인 가구 중위소득 조건도 소득을 모르면 확인 필요
  const m = M.check({ ...USER, income: null }, { ...POLICY, medianPct: 60 });
  assert.equal(m.ok, true);
  assert.match(m.warns[0], /중위소득 60%/);
  // 입력한 소득은 그대로 비교해요
  assert.equal(ok({ income: 4000 }, { maxIncome: 3500 }), false);
});

test("사는 집을 비워 두면 주거 조건으로 거르지 않고 '확인 필요'로 남겨요", () => {
  for (const p of [{ rent: ["월세"] }, { needsNoHouse: true }, { needsLiveApart: true }]) {
    const r = M.check({ ...USER, housing: "" }, { ...POLICY, ...p });
    assert.equal(r.ok, true, JSON.stringify(p));
    assert.equal(r.reasons.some((x) => /거주 청년|무주택/.test(x)), false);
    assert.equal(r.warns.length, 1);
  }
  // 고른 값은 그대로 걸러요
  assert.equal(ok({ housing: "전세" }, { rent: ["월세"] }), false);
  assert.equal(ok({ housing: "자가" }, { needsNoHouse: true }), false);
  // 예전 예시 데이터(15건)도 비워 두면 주거로 거르지 않아요
  const legacy = { id: "l", minAge: 19, maxAge: 39, regions: ["전국"], maxIncome: null, employment: ["재직"], housing: ["월세"] };
  assert.equal(M.check({ ...USER, housing: "" }, legacy).ok, true);
  assert.equal(M.check({ ...USER, housing: "자가" }, legacy).ok, false);
});

test("마감 빠른 순: 날짜가 있는 정책을 가까운 순으로, 상시·공고 확인은 뒤로 (같으면 잘 맞는 순 유지)", () => {
  const list = [
    { id: "a", deadline: "상시" },
    { id: "b", deadline: "2027-03-01" },
    { id: "c", deadline: "2026-12-31" },
    { id: "d", deadline: "공고 확인" },
    { id: "e", deadline: "2026-12-31" }
  ];
  assert.deepEqual(M.sortByDeadline(list).map((p) => p.id), ["c", "e", "b", "a", "d"]);
  assert.deepEqual(list.map((p) => p.id), ["a", "b", "c", "d", "e"]); // 원래 목록은 그대로
});
