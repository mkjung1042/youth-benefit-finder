// 카드 금액 줄 추출 테스트 (public/js/amount.js)
// 원칙: 원문에 있는 구절만 그대로 보여주고, 못 찾으면 null (금액을 지어내지 않아요)
import test from "node:test";
import assert from "node:assert/strict";

await import("../public/js/amount.js");
const { extractAmount } = globalThis.YbfAmount;
const amt = (benefit, detail = "") => extractAmount({ benefit, detail });

test("지원 금액 구절을 원문 그대로 뽑아요", () => {
  assert.equal(amt("실제 납부하는 월세 최대 20만원까지 지원(※생애 1회, 최대 24개월)"), "실제 납부하는 월세 최대 20만원까지 지원(※생애 1회, 최대 24개월)");
  assert.equal(amt("ㅇ (주요내용) 월세 지원금 월 20만원(최대 12회) 지급"), "월세 지원금 월 20만원(최대 12회) 지급");
  assert.equal(amt("호종료자 ㅇ 지원내용: 1인 월 50만원(60회)"), "1인 월 50만원(60회)");
});

test("뽑은 문장은 항상 원문 안에 그대로 있어요", () => {
  const texts = [
    "전국 응급의료기관에 자살시도로 내원한 자에게 치료비 지원 * 지원금액 : 1인당 연간 100만원 한도",
    "대중교통 이용 시, 이용 금액의 30%* 환급(월 15회 한도)",
    "업에 군민 신규채용시 1인당 월 70만원씩 12개월 지급"
  ];
  for (const t of texts) {
    const got = amt(t);
    assert.ok(got, t);
    assert.ok(t.includes(got), `${got} 이(가) 원문에 없어요`);
  }
});

test("자격 조건 금액(소득·보증금 상한, 시급)은 혜택 금액으로 쓰지 않아요", () => {
  assert.equal(amt("SGI)에 가입한 임차보증금 3억원 이하, 연소득 기준 충족 청년"), null);
  assert.equal(amt("제주특별자치도 생활임금 적용(시급 12,110원), 4대보험 가입"), null);
  assert.equal(amt("ㅇ 수도권 과밀억제권역: 50% → 60%"), null);
});

test("금액이 없으면 null", () => {
  assert.equal(amt("사회에 갓 진입한 청년층의 주거비 부담 완화를 통해 사회 진입을 돕고"), null);
  assert.equal(amt(""), null);
  assert.equal(extractAmount({}), null);
});

test("benefit에 없으면 detail에서 찾아요", () => {
  assert.equal(amt("청년 창업 지원", "목적 설명. 지원 내용: 창업응원금 30만원 지원"), "창업응원금 30만원 지원");
});

test("기업·기관·법인 대상 금액은 개인 혜택이 아니라서 금액 줄을 비워요", () => {
  assert.equal(amt("청년고용 우수기업 지원: 기업별 6백만원 ~ 24백만원 이내 지원"), null);
  assert.equal(amt("수행기관 기관별 최대 5,000만원 지원"), null);
  assert.equal(amt("참여 법인당 최대 1,000만원 지원"), null);
  // 개인 금액은 그대로 보여요
  assert.equal(amt("1인당 월 50만원 지급"), "1인당 월 50만원 지급");
  // 사업장 임대료는 청년창업자 본인이 받는 혜택이라 보여줘요
  assert.equal(amt("선정월부터 3개월간 사업장 월 임대료 70% 지원 · 월 20만원 한도"), "선정월부터 3개월간 사업장 월 임대료 70% 지원 · 월 20만원 한도");
});

const { cleanText } = globalThis.YbfAmount;

test("금액 줄 앞의 군더더기(앞 문장 꼬리·중간 머리말·주소)는 빼고 금액 부분부터 보여줘요", () => {
  assert.equal(amt("(사업대상) 청년기본법상 청년(19~34세), 지자체 조례 등에 따라 청년연령 등은 다를 수 있음 (지원내용) 월 215만원 수준(세전)"), "월 215만원 수준(세전)");
  assert.equal(amt("보호종료일 기준으로 과거 2년 이상 연속하여 보호받는 자 지원내용 : 매월 50만원 지급"), "매월 50만원 지급");
  assert.equal(amt("고용보험 미가입자 지원내용 : 월30만원씩 최대 3개월간 장려금"), "월30만원씩 최대 3개월간 장려금");
  assert.equal(amt("기준중위소득 120% 이하 (지원내용) 임차료 월 20만원 이하 지원"), "임차료 월 20만원 이하 지원");
  assert.equal(amt("신청(복지로(http://www.bokjiro.go.kr)) 자립수당 매월 50만원 현금 지급"), "자립수당 매월 50만원 현금 지급");
  // 뒤에 붙은 사업량·지원인원·수행기관 같은 다른 항목은 떼요
  assert.equal(amt("(지원내용) 임차료 월 20만원 이하 지원(최대 12개월) (사 업 량) 250가구"), "임차료 월 20만원 이하 지원(최대 12개월)");
  assert.equal(amt("연차별 정착금 매월 110~90만원 차등 지급 지원인원 : 65명"), "연차별 정착금 매월 110~90만원 차등 지급");
  // 머리말을 떼도 (지원 규모)였다는 단서는 남겨요
  assert.equal(amt("호남·제주 (지원 규모) 총 50억 원(5개 사업단 × 10억 원)"), "총 50억 원(5개 사업단 × 10억 원)");
  // 업체·기업이 받는 돈은 금액 줄로 쓰지 않아요
  assert.equal(amt("(지원한도) 업체당 최대 7천만원 이내 지원"), null);
  // 무엇에 주는 돈인지 알려 주는 앞말은 그대로 둬요
  assert.equal(amt("이사비용 실비 지원(1회 / 최대 150만원)"), "이사비용 실비 지원(1회 / 최대 150만원)");
  assert.equal(amt("채용장려금 : 월 60만원(1인) 최대 12개월 지원"), "채용장려금 : 월 60만원(1인) 최대 12개월 지원");
});

test("금액 줄이 문장 중간에서 시작하지 않아요: 쌍점 머리말부터, 붙어 쓴 ㅁ·□ 기호는 나눔", () => {
  assert.equal(amt("대출한도: 다음 중 작은 금액으로 산정 호당대출한도: 최대 1,440만원 (매월 최대 60만원 이내) ※ 주거급여 수급자의 경우 제외"), "호당대출한도: 최대 1,440만원 (매월 최대 60만원 이내)");
  assert.equal(amt("ㅁ대상: 연소득 7천만원 이하인 만 19~34세 무주택 청년 ㅇ (월세) 보증금 1억원 이하 및 월세 70만원 이하 ㅁ보증한도*: (전세) 최대 2억원, (월세) 최대 1,200만원"), "보증한도*: (전세) 최대 2억원, (월세) 최대 1,200만원");
  assert.equal(amt("ㅁ보증한도*: (전세) 최대 2억원, (월세) 최대 1,200만원 *대출한도"), "보증한도*: (전세) 최대 2억원, (월세) 최대 1,200만원");
  // 잘린 원문 끝의 "/…"는 떼요
  assert.equal(amt("➊ (지원대상) 미취업 또는 취업초기 청년 & [34세 이하&취·창업 1년 이내] ➋ (대출·상환조건) 금리 年 4.5% /…"), "(대출·상환조건) 금리 年 4.5%");
  // 금액 머리말이 아니면 그대로 (앞말까지 보여줘요)
  assert.equal(amt("생애 첫 지원 : 창작준비-활동-발표 지원(3백만원)"), "생애 첫 지원 : 창작준비-활동-발표 지원(3백만원)");
  assert.equal(cleanText("□지원내용: 월 20만원"), "월 20만원");
  assert.equal(cleanText("교육 제공 ㅁ지원금액: 월 20만원"), "교육 제공 · 지원금액: 월 20만원");
});

test("본문 앞의 ㅇ·○·*·- 기호와 (내용) 같은 머리말을 지워요", () => {
  assert.equal(cleanText("ㅇ (내용) 참여자 참여수당 지급"), "참여자 참여수당 지급");
  assert.equal(cleanText("○ (지원내용) 교육비 지원"), "교육비 지원");
  assert.equal(cleanText("- 내 용 : 둘째아 10만원, 셋째아 이상 20만원 지급"), "둘째아 10만원, 셋째아 이상 20만원 지급");
  assert.equal(cleanText("* 지원금액 : 1인당 연간 100만원 한도"), "1인당 연간 100만원 한도");
  assert.equal(cleanText("ㅇ (주요내용) 월세 지원금 월 20만원"), "월세 지원금 월 20만원");
});

test("본문 앞의 □ ■ ㅁ ◦ ▶ ※ 머리 기호도 지워요", () => {
  assert.equal(cleanText("□ 청년 월세 지원"), "청년 월세 지원");
  assert.equal(cleanText("■ (지원내용) 교육비 지원"), "교육비 지원");
  assert.equal(cleanText("ㅁ (만기) 40년"), "(만기) 40년");
  assert.equal(cleanText("◦ 취업 상담"), "취업 상담");
  assert.equal(cleanText("▶ 지원금액 : 월 20만원"), "월 20만원");
  assert.equal(cleanText("※ 자산심사 부적격자 제외"), "자산심사 부적격자 제외");
  assert.equal(cleanText("□ ▶ 월 20만원"), "월 20만원");
  // 낱말 안의 ㅁ·※는 건드리지 않아요
  assert.equal(cleanText("ㅁㅁ 아카데미"), "ㅁㅁ 아카데미");
});

test("가운데 나오는 머리 기호는 ' · '로 이어 줘요", () => {
  assert.equal(cleanText("ㅁ (만기) 40년 ㅁ (금리/한도) 연 2.5%"), "(만기) 40년 · (금리/한도) 연 2.5%");
  assert.equal(cleanText("교육비 지원 □ 상담 지원\n■ 멘토링"), "교육비 지원 · 상담 지원 · 멘토링");
  // 문장 중간의 ※는 앞뒤 공백을 정리하고 " · "로 이어 줘요
  assert.equal(cleanText("대출금리 연 1.3% ※ 자산심사 있음"), "대출금리 연 1.3% · 자산심사 있음");
  assert.equal(cleanText("월 20만원 지원※중복 지원 불가"), "월 20만원 지원 · 중복 지원 불가");
  assert.equal(cleanText("월 20만원 지원 · ※ 중복 지원 불가"), "월 20만원 지원 · 중복 지원 불가");
  // 괄호 바로 안의 ※는 그대로 (빈칸만 정리)
  assert.equal(cleanText("월세 지원(※생애 1회)"), "월세 지원(※생애 1회)");
  assert.equal(cleanText("월세 지원( ※ 생애 1회)"), "월세 지원(※ 생애 1회)");
  // 맨 끝에 혼자 남은 ※는 지워요
  assert.equal(cleanText("월세 지원 ※"), "월세 지원");
});

test("1. 2. 처럼 번호가 이어지면 번호 대신 ' · '로 이어 줘요", () => {
  assert.equal(cleanText("1. 지역인재 합동채용설명회 2. 취업지원 사업 3. 모의고사"), "지역인재 합동채용설명회 · 취업지원 사업 · 모의고사");
  assert.equal(cleanText("1) 상담\n2) 교육"), "상담 · 교육");
  assert.equal(cleanText("① 어업 ② 농업"), "어업 · 농업");
  // 쌍점·쉼표 바로 뒤의 번호는 ' · ' 없이 번호만 지워요
  assert.equal(cleanText("대상 : ①정읍시 거주, ②1인 소상공인"), "대상 : 정읍시 거주, 1인 소상공인");
  // 번호가 하나뿐이거나 이어지지 않으면 그대로
  assert.equal(cleanText("연 1. 5회 지원"), "연 1. 5회 지원");
  assert.equal(cleanText("지원 2. 상담 4. 교육"), "지원 2. 상담 4. 교육");
  // 소수점은 번호가 아니에요
  assert.equal(cleanText("금리 1.5% 2.0% 인하"), "금리 1.5% 2.0% 인하");
});

test("짝이 안 맞는 따옴표를 바로잡아요", () => {
  assert.equal(cleanText("사각지대에 놓인 ’일하는 청년‘의 노후설계 지원"), "사각지대에 놓인 ‘일하는 청년’의 노후설계 지원");
  assert.equal(cleanText("청년 ‘마음건강 바우처 지원"), "청년 마음건강 바우처 지원");
  assert.equal(cleanText('"ㅇ (내용) 참여자 참여수당 지급'), "참여자 참여수당 지급");
  assert.equal(cleanText("청년 “미래 설계 지원"), "청년 미래 설계 지원");
});

test("그 밖의 원문 글자는 바꾸지 않아요", () => {
  const keep = [
    "(상환유예) 근로소득이 발생한 채무자",
    "청년 월세 - 최대 20만원",
    '"청년" 지원사업',
    "‘청년 마음’ 상담 지원",
    "’26년 사업비 지원",
    "케이팝 사관학교 설치(2단계) : ‘24",
    "운영(’19년~’21년) 시범사업",
    "‘7979 서울 러닝크루’를 통해 서울을 달려요",
    "내용증명 발송 비용 지원",
    "사회에 갓 진입한 청년층의 주거비 부담 완화"
  ];
  for (const t of keep) assert.equal(cleanText(t), t);
  assert.equal(cleanText("ㅇ(상환유예) 근로소득"), "(상환유예) 근로소득");
  assert.equal(cleanText("※ ‘25. 3. 30. 이전 보증 가입자는 최대 30만원"), "‘25. 3. 30. 이전 보증 가입자는 최대 30만원");
  assert.equal(cleanText(""), "");
  assert.equal(cleanText(null), "");
});

test("금액 줄도 같은 정리를 거쳐요", () => {
  assert.equal(amt('"ㅇ (내용) 참여자 참여수당(1인 20만원) 및 지자체 사업비(1인 80만원) 지급'), "참여자 참여수당(1인 20만원) 및 지자체 사업비(1인 80만원) 지급");
});

const { benefitRest } = globalThis.YbfAmount;

test("설명이 금액 줄과 같은 내용으로 시작하면 그 부분을 빼요", () => {
  assert.equal(benefitRest("지원(1인 연 2회, 최대 20만원 한도) 시험 응시료 실비 지원", "지원(1인 연 2회, 최대 20만원 한도) 시험 응시료"), "실비 지원");
  assert.equal(benefitRest("ㅇ (내용) 참여자 참여수당(1인 20만원) 지급, 교육 운영", "참여자 참여수당(1인 20만원) 지급"), "교육 운영");
  // 띄어쓰기가 달라도 같은 내용이면 같다고 봐요
  assert.equal(benefitRest("월  20만원 지원 - 최대 12개월", "월 20만원 지원"), "최대 12개월");
});

test("빼고 남는 게 없으면 빈 문자열 (설명 줄을 숨겨요)", () => {
  const t = "실제 납부하는 월세 최대 20만원까지 지원(※생애 1회, 최대 24개월)";
  assert.equal(benefitRest(t, t), "");
  assert.equal(benefitRest("1인당 월 50만원 지급.", "1인당 월 50만원 지급"), "");
});

test("금액 줄과 다르게 시작하면 설명은 그대로예요 (정리만)", () => {
  const t = "사회에 갓 진입한 청년층의 주거비 부담 완화";
  assert.equal(benefitRest(t, "월 임차료 지원(최대 20만원)"), t);
  assert.equal(benefitRest(t, null), t);
  assert.equal(benefitRest("ㅇ 청년 마음건강 지원", null), "청년 마음건강 지원");
  // 금액이 설명 중간에 있으면 앞부분만 같은 게 아니라서 그대로 둬요
  assert.equal(benefitRest("교육비 지원 및 월 20만원 지급", "월 20만원 지급"), "교육비 지원 및 월 20만원 지급");
  assert.equal(benefitRest("", "월 20만원"), "");
});

test("정책 이름 앞의 [남구] 같은 꼬리표는 화면에서만 떼요", () => {
  const A = globalThis.YbfAmount;
  assert.equal(A.cleanName("[남구] 증명사진 무료 지원"), "증명사진 무료 지원");
  assert.equal(A.cleanName("  [무료강좌] [광주] 재테크 강좌"), "재테크 강좌");
  assert.equal(A.cleanName("【고용노동부】 국민취업지원제도"), "국민취업지원제도");
  // 가운데·끝의 대괄호는 그대로, 꼬리표뿐이면 원래 이름 그대로
  assert.equal(A.cleanName("청년 [특별] 지원"), "청년 [특별] 지원");
  assert.equal(A.cleanName("[남구]"), "[남구]");
  assert.equal(A.cleanName(null), "");
});
