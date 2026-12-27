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

// ===== 아깝게 빠진 혜택 =====
const miss = (u, p) => M.missedConditions({ ...USER, ...u }, { ...POLICY, ...p });

test("빠진 조건 목록: 맞는 정책은 빈 목록, 안 맞는 조건은 모두 실제 값과 함께 돌려줘요", () => {
  assert.deepEqual(miss({}, {}), []);
  assert.deepEqual(miss({ income: 3820 }, { maxIncome: 3700 }), [{ key: "income", max: 3700, income: 3820 }]);
  assert.deepEqual(miss({ age: 18 }, { minAge: 19 }), [{ key: "age", min: 19, max: 39, age: 18, young: true }]);
  assert.deepEqual(miss({ interests: ["취업"] }, {}), [{ key: "interest", need: "주거" }]);
  // 여러 개가 안 맞으면 모두 담아요 (나이 + 소득)
  assert.deepEqual(miss({ age: 18, income: 4000 }, { maxIncome: 3700 }).map((m) => m.key), ["age", "income"]);
  // 지역이 다르면 region
  assert.deepEqual(miss({ sigungu: "11470" }, { nationwide: false, regions: ["서울"], zips: ["11440"], wholeSido: [] }).map((m) => m.key), ["region"]);
});

test("빠진 조건 목록은 check()와 같은 판단을 해요", () => {
  const cases = [
    [{}, { schools: ["0049005"] }], [{ school: "대학 재학" }, { schools: ["0049005"] }],
    [{}, { marriage: "기혼" }], [{ housing: "자가" }, { needsNoHouse: true }], [{ housing: "부모님집" }, { needsLiveApart: true }],
    [{}, { jobs: ["0013003"] }], [{}, { sbiz: ["0014001"] }], [{ tags: ["중소기업"] }, { sbiz: ["0014001"] }],
    [{ hhSize: 2, hhIncome: 3600 }, { medianPct: 60 }], [{ housing: "전세" }, { rent: ["월세"] }], [{ age: 40 }, {}]
  ];
  for (const [u, p] of cases) assert.equal(miss(u, p).length === 0, ok(u, p), JSON.stringify([u, p]));
});

test("빠진 이유 문장은 실제 값으로 써요", () => {
  const names = { 창업: "창업", 주거: "주거비" };
  const text = (u, p) => M.missText(miss(u, p)[0], names);
  assert.equal(text({ income: 3820 }, { maxIncome: 3700 }), "연소득 기준(3,700만 원)보다 120만 원 많아요");
  assert.equal(text({ age: 18 }, { minAge: 19 }), "만 19세부터예요. 내년에 해당돼요");
  assert.equal(text({ age: 17 }, { minAge: 19 }), "만 19세부터예요. 2년 뒤에 해당돼요");
  assert.equal(text({ interests: ["주거"] }, { interest: "창업" }), "관심 분야에 '창업'을 넣으면 보여요");
  assert.equal(text({ interests: ["창업"] }, { interest: "주거" }), "관심 분야에 '주거비'를 넣으면 보여요");
  assert.equal(text({ hhSize: 2, hhIncome: 3600 }, { medianPct: 60 }), "가구 소득이 중위소득 60%(2인 가구 월 252만 원)보다 월 48만 원 많아요");
  assert.equal(text({ housing: "자가" }, { needsNoHouse: true }), "무주택 청년 대상이에요");
  assert.equal(text({}, { sbiz: ["0014001"] }), "'중소기업 재직자'에 해당하면 받을 수 있어요");
});

test("아깝게 빠진 혜택: 조건 하나만 안 맞고, 바꿀 수 없는 지역·나이 초과는 빼요 (최대 6개)", () => {
  const u = { ...USER, interests: ["주거"] };
  const P = (id, extra) => ({ ...POLICY, id, ...extra });
  const list = [
    P("ok", {}),                                                     // 맞음 → 빠진 게 아님
    P("income", { maxIncome: 2900 }),                                 // 100만 원 차이 → 아깝다
    P("far-income", { maxIncome: 1000 }),                             // 2,000만 원 차이 → 아깝지 않음
    P("field", { interest: "창업" }),                                 // 관심 분야만 다름
    P("two", { maxIncome: 2900, interest: "창업" }),                  // 두 개 안 맞음
    P("region", { nationwide: false, regions: ["서울"], zips: ["11470"], wholeSido: [] }), // 지역 → 뺌
    P("old", { maxAge: 26 }),                                         // 나이 초과 → 뺌
    P("young", { minAge: 28 }),                                       // 내년이면 해당 → 아깝다
    P("hidden", { maxIncome: 2900, personal: false }),                // 참여형(숨김) → 뺌
    P("job", { jobs: ["0013003"] }),                                  // 재직자에게 미취업 청년 대상 → 아깝지 않음
    P("house", { needsNoHouse: true, rent: ["전세"] }),               // 사는 집이 달라서 → 뺌
    P("school", { schools: ["0049005"] })                             // 학력을 골랐는데 다름 → 뺌
  ];
  const ids = M.findNearMisses(u, list).map((x) => x.p.id);
  assert.deepEqual([...ids].sort(), ["field", "income", "young"]);
  // 학력 칸을 비워 둬서 빠졌다면 '고르면 확인할 수 있어요'로 보여줘요
  assert.deepEqual(M.findNearMisses({ ...u, school: "" }, [P("school", { schools: ["0049005"] })]).map((x) => x.p.id), ["school"]);
  // 금액·나이처럼 가까운 것이 관심 분야보다 먼저
  assert.equal(ids[ids.length - 1], "field");
  const many = Array.from({ length: 10 }, (_, i) => P("f" + i, { interest: "창업" }));
  assert.ok(M.findNearMisses(u, many).length <= 6);
});

test("원인 ① 글에서 읽은 대상(주거취약·고립은둔)은 해당 사항을 골라야 보이고, 이유는 '해당하면 받을 수 있어요'", () => {
  const text = (u, p) => M.missText(miss(u, p)[0]);
  assert.equal(ok({}, { targets: ["주거취약"] }), false);
  assert.equal(ok({ tags: ["주거취약"] }, { targets: ["주거취약"] }), true);
  assert.equal(ok({}, { targets: ["고립은둔"] }), false);
  assert.equal(ok({ tags: ["고립은둔"] }, { targets: ["고립은둔"] }), true);
  assert.equal(text({}, { targets: ["주거취약"] }), "'고시원·쪽방 등 주거취약 청년'에 해당하면 받을 수 있어요");
  assert.equal(text({}, { targets: ["자립준비"] }), "'자립준비청년'에 해당하면 받을 수 있어요");
});

test("원인 ② 출생연도로 정한 나이는 이유도 출생연도로 써요", () => {
  const text = (u, p) => M.missText(miss(u, p)[0]);
  const P = { minAge: 18, maxAge: 17, birthNote: "2009년생 이후" };
  assert.equal(ok({ age: 22 }, P), false);
  assert.equal(text({ age: 22 }, P), "2009년생 이후 출생자 대상이에요");
  const r = M.check({ ...USER, age: 30 }, { ...POLICY, minAge: 19, maxAge: 34, birthNote: "1992년생 이후" });
  assert.equal(r.ok, true);
  assert.ok(r.reasons.includes("1992년생 이후 출생자 대상"));
  assert.ok(!r.reasons.some((x) => /만 \d+~\d+세/.test(x)));
});

test("원인 ⑥ 나이 코드가 원문과 어긋나는 정책은 이유에서 나이 말을 빼고 확인하라고 해요", () => {
  const r = M.check({ ...USER, age: 35 }, { ...POLICY, minAge: 34, maxAge: 99, ageMismatch: true });
  assert.equal(r.ok, true);
  assert.ok(!r.reasons.some((x) => /세/.test(x)), r.reasons.join());
  assert.ok(r.warns.includes("나이 기준은 공고에서 확인 필요"));
});

test("3단계: 맞음 / 확인 필요 / 안 맞음", () => {
  const P = (id, extra) => ({ ...POLICY, id, ...extra });
  const r = M.findMatches(USER, [P("a", {}), P("b", { checkTarget: "미취업 청년" }), P("c", { maxAge: 20 })]);
  assert.deepEqual(r.list.map((x) => x.p.id), ["a"]);
  assert.deepEqual(r.toCheck.map((x) => x.p.id), ["b"]);
  assert.equal(M.check(USER, P("b", { checkTarget: "미취업 청년" })).level, "check");
  assert.equal(M.check(USER, P("a", {})).level, "ok");
  assert.equal(M.check(USER, P("c", { maxAge: 20 })).level, "no");
  assert.equal(M.checkText("미취업 청년"), "대상: 미취업 청년 — 해당하면 신청할 수 있어요");
});

test("1인 가구 대상(singleOnly): 가구원 수가 1명일 때만 맞음", () => {
  const p = { singleOnly: true };
  assert.equal(ok({ hhSize: 1 }, p), true);
  assert.equal(ok({ hhSize: 2 }, p), false);
  assert.equal(M.missText(miss({ hhSize: 3 }, p)[0]), "1인 가구 대상이에요");
  assert.ok(M.check({ ...USER, hhSize: 1 }, { ...POLICY, singleOnly: true }).reasons.includes("1인 가구 대상"));
});

test("3단계: 재학생 참여 제한이면 학생은 안 맞음 (졸업예정자는 괜찮아요)", () => {
  const p = { noStudents: true };
  assert.equal(ok({ job: "학생", school: "대학 재학" }, p), false);
  assert.equal(ok({ job: "구직", school: "대학 졸업예정" }, p), true);
  assert.equal(ok({ job: "재직", school: "대학 졸업" }, p), true);
  assert.equal(M.missText(miss({ job: "학생", school: "대학 재학" }, p)[0]), "재학생은 참여할 수 없어요");
});
