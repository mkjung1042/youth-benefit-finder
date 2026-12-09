// 실행: npm test  (Node.js 18 이상, 실제 Gemini를 부르지 않고 가짜 응답으로 검사해요)
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleAi, rateLimited } from "../lib/ai-core.js";

const USER = { age: 27, region: "서울", income: 3000, employment: "재직", housing: "월세" };
const KEY = { GEMINI_API_KEY: "test-key" };

// Gemini 응답을 흉내 내는 가짜 fetch
function fakeGemini(answerFor) {
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), body: opts.body ? JSON.parse(opts.body) : null });
    if (String(url).includes("/models?")) {
      return Response.json({ models: [{ name: "models/gemini-test-flash", supportedGenerationMethods: ["generateContent"] }] });
    }
    const text = answerFor(JSON.parse(opts.body));
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  };
  return calls;
}

let ipSeq = 0;
const call = (method, body, env = KEY) => handleAi({ method, body, ip: `10.0.0.${++ipSeq}`, env });

test("GET은 AI 연결 여부만 알려주고 키는 내보내지 않는다", async () => {
  const on = await call("GET", null);
  assert.deepEqual(on.data, { ai: true });
  const off = await call("GET", null, {});
  assert.deepEqual(off.data, { ai: false });
});

test("잘못된 요청은 400으로 거절한다", async () => {
  assert.equal((await call("POST", { mode: "hack" })).status, 400);
  assert.equal((await call("POST", { mode: "parse", text: "" })).status, 400);
  assert.equal((await call("POST", { mode: "parse", text: "가".repeat(301) })).status, 400);
  assert.equal((await call("POST", { mode: "explain", user: USER, policyIds: ["없는정책"] })).status, 400);
  assert.equal((await call("POST", { mode: "explain", user: { ...USER, region: "<script>" }, policyIds: ["p1"] })).status, 400);
  assert.equal((await call("PUT", {})).status, 405);
});

test("키가 없으면 AI를 부르지 않고 빈 결과를 준다 (브라우저가 규칙 기반으로 대신)", async () => {
  const calls = fakeGemini(() => "{}");
  const r = await call("POST", { mode: "parse", text: "27살 서울 월세" }, {});
  assert.deepEqual(r.data, { user: null, ai: false });
  assert.equal(calls.length, 0);
});

test("parse: AI 결과를 허용된 값만 남기고 정리한다", async () => {
  fakeGemini(() => JSON.stringify({ age: 27, region: "화성", income: 3000, employment: "재직", housing: "월세" }));
  const r = await call("POST", { mode: "parse", text: "27살 화성 월세 직장인" });
  assert.deepEqual(r.data.user, { age: 27, income: 3000, region: null, employment: "재직", housing: "월세" });
});

test("explain: 정책 내용은 서버 데이터에서 찾고, 모르는 id의 답은 버린다", async () => {
  const calls = fakeGemini((req) => {
    const sent = JSON.parse(req.contents[0].parts[0].text);
    assert.ok(sent.policies.every((p) => p.name && p.benefit), "서버가 정책 내용을 채워 보내야 함");
    return JSON.stringify({ results: [{ id: "p1", reason: "조건이 맞아요" }, { id: "가짜", reason: "주입" }] });
  });
  const r = await call("POST", { mode: "explain", user: USER, policyIds: ["p1"], policies: [{ id: "p1", name: "조작된 이름" }] });
  assert.deepEqual(r.data.results, [{ id: "p1", reason: "조건이 맞아요" }]);
  const sent = JSON.parse(calls.at(-1).body.contents[0].parts[0].text);
  assert.notEqual(sent.policies[0].name, "조작된 이름");
});

test("ask: 답변 문장을 돌려준다", async () => {
  fakeGemini(() => "임대차계약서가 필요해요.");
  const r = await call("POST", { mode: "ask", user: USER, policyId: "p1", question: "뭐가 필요해?" });
  assert.equal(r.data.answer, "임대차계약서가 필요해요.");
});

test("Gemini가 실패하면 200 + 빈 결과로 대체 모드를 알린다", async () => {
  globalThis.fetch = async () => { throw new Error("network down"); };
  const r = await call("POST", { mode: "ask", user: USER, policyId: "p1", question: "언제까지?" });
  assert.equal(r.status, 200);
  assert.equal(r.data.answer, null);
});

test("같은 IP가 1분에 30번을 넘기면 막는다", () => {
  const now = Date.now();
  for (let i = 0; i < 30; i++) assert.equal(rateLimited("1.2.3.4", now + i), false);
  assert.equal(rateLimited("1.2.3.4", now + 31), true);
  assert.equal(rateLimited("1.2.3.4", now + 61_000 + 31), false);
});
