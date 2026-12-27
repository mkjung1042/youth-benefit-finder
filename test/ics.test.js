// 마감일 캘린더 파일(.ics) 만들기 테스트 (public/js/ics.js)
import test from "node:test";
import assert from "node:assert/strict";

await import("../public/js/ics.js");
const I = globalThis.YbfIcs;
const NOW = new Date("2026-12-27T08:30:05Z"); // 한국 시간 17:30:05

const P = { id: "20260101-ABC", name: "청년월세 지원", deadline: "2027-02-17", url: "https://example.go.kr/apply?a=1&b=2" };

test("날짜: 하루 종일 일정은 YYYYMMDD, 끝나는 날은 다음 날(달·해 넘김 포함)", () => {
  assert.equal(I.icsDate("2027-02-17"), "20270217");
  assert.equal(I.nextDay("2027-02-17"), "20270218");
  assert.equal(I.nextDay("2027-02-28"), "20270301");
  assert.equal(I.nextDay("2028-02-28"), "20280229"); // 윤년
  assert.equal(I.nextDay("2026-12-31"), "20270101");
  // 만든 시각(DTSTAMP)은 UTC
  assert.equal(I.stamp(NOW), "20261227T083005Z");
});

test("마감일이 없거나 상시면 일정을 만들지 않아요", () => {
  assert.equal(I.canAdd({ ...P, deadline: "" }), false);
  assert.equal(I.canAdd({ ...P, deadline: "상시" }), false);
  assert.equal(I.canAdd(P), true);
  assert.equal(I.buildIcs([{ ...P, deadline: "상시" }], NOW), null);
});

test("이스케이프: 역슬래시·쉼표·세미콜론·줄바꿈", () => {
  assert.equal(I.escapeText("a,b;c\\d"), "a\\,b\\;c\\\\d");
  assert.equal(I.escapeText("첫 줄\n둘째 줄\r\n셋째"), "첫 줄\\n둘째 줄\\n셋째");
});

test("75바이트 줄 접기: 한글을 쪼개지 않고, 이어지는 줄은 공백으로 시작해요", () => {
  const line = "SUMMARY:" + "가".repeat(60);
  const folded = I.foldLine(line);
  const parts = folded.split("\r\n");
  assert.ok(parts.length > 1);
  for (const [i, part] of parts.entries()) {
    assert.ok(Buffer.byteLength(part, "utf8") <= 75, `${i}번째 줄 ${Buffer.byteLength(part, "utf8")}바이트`);
    if (i > 0) assert.equal(part[0], " ");
    assert.ok(!part.includes("\uFFFD"));
  }
  // 펼치면 원래 줄
  assert.equal(folded.replace(/\r\n /g, ""), line);
  // 짧은 줄은 그대로
  assert.equal(I.foldLine("VERSION:2.0"), "VERSION:2.0");
});

test("일정 하나: 하루 종일, [마감] 제목, 신청 주소, 3일 전 알림", () => {
  const ics = I.buildIcs([P], NOW);
  const lines = ics.replace(/\r\n /g, "").split("\r\n");
  assert.ok(ics.includes("\r\n"));
  assert.ok(!/[^\r]\n/.test(ics), "줄바꿈은 모두 CRLF");
  assert.equal(lines[0], "BEGIN:VCALENDAR");
  assert.ok(lines.includes("VERSION:2.0"));
  assert.ok(lines.includes("DTSTART;VALUE=DATE:20270217"));
  assert.ok(lines.includes("DTEND;VALUE=DATE:20270218"));
  assert.ok(lines.includes("SUMMARY:[마감] 청년월세 지원"));
  assert.ok(lines.includes("DESCRIPTION:신청 페이지: https://example.go.kr/apply?a=1&b=2"));
  assert.ok(lines.includes("URL:https://example.go.kr/apply?a=1&b=2"));
  assert.ok(lines.includes("BEGIN:VALARM") && lines.includes("TRIGGER:-P3D") && lines.includes("ACTION:DISPLAY"));
  assert.ok(lines.includes("DTSTAMP:20261227T083005Z"));
  assert.ok(lines.some((l) => /^UID:.+@youth-benefit-finder\.vercel\.app$/.test(l)));
  assert.equal(lines.filter((l) => l === "BEGIN:VEVENT").length, 1);
  assert.equal(lines[lines.length - 2], "END:VCALENDAR");
  assert.equal(lines[lines.length - 1], "");
});

test("여러 일정: 마감일 있는 정책만 하나의 파일에, 제목의 쉼표도 이스케이프", () => {
  const ics = I.buildIcs([P, { ...P, id: "b", name: "취업, 창업 지원", deadline: "2027-03-01" }, { ...P, id: "c", deadline: "" }], NOW);
  const lines = ics.replace(/\r\n /g, "").split("\r\n");
  assert.equal(lines.filter((l) => l === "BEGIN:VEVENT").length, 2);
  assert.ok(lines.includes("SUMMARY:[마감] 취업\\, 창업 지원"));
  // UID는 서로 달라요
  const uids = lines.filter((l) => l.startsWith("UID:"));
  assert.equal(new Set(uids).size, 2);
});

test("파일 이름: 쓸 수 없는 글자는 빼요", () => {
  assert.equal(I.fileName([P]), "마감-청년월세 지원.ics");
  assert.equal(I.fileName([{ ...P, name: 'a/b:c*?"<>|d' }]), "마감-abcd.ics");
  assert.equal(I.fileName([P, P]), "혜택zip-관심정책-마감일.ics");
});
