// 연소득 해석 테스트 (public/js/income.js) — F10 연소득 단위 버그
// 단위: 연소득은 항상 '만 원/연'. 예) 연봉 3천만 원 → 3000
import test from "node:test";
import assert from "node:assert/strict";

await import("../public/js/income.js");
const { parseIncome, suggestIncomeFix, suggestMonthlyWon, formatMan } = globalThis.YbfIncome;

// 요청받은 8가지: 문장 → 연소득(만 원)
const CASES = [
  ["연봉 3,000만원", 3000],
  ["연봉 3천", 3000],
  ["연봉 1억", 10000],
  ["연봉 2.5천", 2500],
  ["월급 250만원", 3000],
  ["월 250", 3000],
  ["소득 없어", 0],
  ["월세 50만원 내고 연봉 3천", 3000],
];
for (const [text, want] of CASES) {
  test(`"${text}" → ${want}`, () => {
    assert.equal(parseIncome(text), want);
  });
}

// 지금 잘 되는 문장은 고친 뒤에도 그대로여야 해요
test("지금 되는 문장은 그대로 (회귀 방지)", () => {
  assert.equal(parseIncome("27살 마포구 월세 사는 직장인, 연봉 3천"), 3000);
  assert.equal(parseIncome("무직이에요"), 0);
  assert.equal(parseIncome("수입이 없어요"), 0);
  assert.equal(parseIncome("연봉 2800만"), 2800);
});

// 고칠 때 새로 틀리면 안 되는 문장들
const MUST = [
  ["3월 15일 졸업 예정이고 연봉 3천", 3000], // 날짜를 월급으로 읽으면 안 돼요
  ["월세 50만원 내", null],                   // 월세는 소득이 아니에요
  ["월 2회 알바", null],                     // 횟수는 금액이 아니에요
  ["연봉 3000", 3000],
  ["연봉 3,000 만 원", 3000],
  ["연봉 1억 2천", 12000],
  ["만 25세 연봉 2800만원", 2800],           // '만 25세'의 '만'은 단위가 아니에요
  ["적금 월 50만원 넣고 있어", null],         // 적금은 소득이 아니에요
  ["용돈 월 30만원", null],                   // 용돈도 소득으로 보지 않아요
  ["1000만원 모았어", null],                  // 모은 돈은 소득이 아니에요
];
for (const [text, want] of MUST) {
  test(`(지켜야 할 문장) "${text}" → ${want}`, () => {
    assert.equal(parseIncome(text), want);
  });
}

test("소득 말이 없으면 null (지어내지 않아요)", () => {
  assert.equal(parseIncome("27살 서울 월세 사는 직장인"), null);
  assert.equal(parseIncome(""), null);
});

// 소득·가구소득 칸: 100,000 이상이면 원 단위로 쓴 것으로 보고 만 원으로 바꿀지 물어봐요
test("소득 칸 100,000 이상 → 만 원으로 바꾼 값을 제안", () => {
  assert.equal(suggestIncomeFix(30000000), 3000); // "3,000만 원으로 바꿀까요?"
  assert.equal(suggestIncomeFix(100000), 10);
  assert.equal(suggestIncomeFix(99999), null);
  assert.equal(suggestIncomeFix(3000), null);
  assert.equal(suggestIncomeFix(0), null);
  assert.equal(suggestIncomeFix(null), null);
});

// 연봉 계산기 월급(원): 10,000 미만이면 만 원으로 쓴 것으로 보고 원으로 바꿀지 물어봐요
test("계산기 월소득 10,000 미만 → 원으로 바꾼 값을 제안", () => {
  assert.equal(suggestMonthlyWon(250), 2500000); // 250만 원
  assert.equal(suggestMonthlyWon(9999), 99990000);
  assert.equal(suggestMonthlyWon(10000), null);
  assert.equal(suggestMonthlyWon(2500000), null);
  assert.equal(suggestMonthlyWon(0), null);
});

test("만 원 값을 읽기 쉬운 말로 (안내 문구용)", () => {
  assert.equal(formatMan(30000000), "3,000억 원");
  assert.equal(formatMan(123456), "12억 3,456만 원");
  assert.equal(formatMan(3000), "3,000만 원");
});
