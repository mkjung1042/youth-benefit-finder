// tmp/youth-all.json(온통청년 원본) → public/data/policies-live.json(화면용) + public/data/regions.json
// 신청이 끝난 정책은 빼고, 온통청년이 주는 자격 항목(지역·나이·소득·취업·학력·혼인·특화 대상)을
// 화면에서 바로 비교할 수 있는 형태로 바꿉니다.
import { readFileSync, writeFileSync, existsSync, appendFileSync } from "node:fs";
import { SIGUNGU, OLD_CODES, WHOLE_SIDO } from "./regions.js";
import { buildPolicy } from "./policy-rules.js";

const SRC = new URL("../tmp/youth-all.json", import.meta.url);
const OUT = new URL("../public/data/policies-live.json", import.meta.url);
const OUT_REGIONS = new URL("../public/data/regions.json", import.meta.url);
const raw = JSON.parse(readFileSync(SRC, "utf8"));

const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ""); // 한국 날짜

const stats = { unknownCodes: new Set(), fixedByName: 0, fixedByText: 0 };
let dropped = { closed: 0, expired: 0, duplicate: 0 };
const out = [];
for (const p of raw.policies) {
  const r = buildPolicy(p, { today, stats });
  if (r.drop) { dropped[r.drop]++; continue; }
  out.push(r.policy);
}

// 같은 정책이 여러 번 등록된 경우(이름·지역이 같음) 하나만 남겨요
const seen = new Map();
for (const q of out) {
  const key = q.name.replace(/\s|\(.*?\)|20\d\d년?/g, "") + "|" + q.regions.join(",");
  const prev = seen.get(key);
  if (!prev) { seen.set(key, q); continue; }
  dropped.duplicate++;
  if ((q.deadline > prev.deadline && /^\d/.test(q.deadline)) || (!prev.docs && q.docs)) seen.set(key, q);
}
out.splice(0, out.length, ...seen.values());
// 이전 데이터와 비교: 늘어난·빠진 정책을 세고, 바뀐 게 없으면 파일을 그대로 둬요(불필요한 커밋 방지)
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
const prevIds = new Set((prev?.policies || []).map((q) => q.id));
const nowIds = new Set(out.map((q) => q.id));
const added = [...nowIds].filter((id) => !prevIds.has(id)).length;
const removed = [...prevIds].filter((id) => !nowIds.has(id)).length;
// 안전장치: API 장애로 일부만 받아진 경우, 기존 데이터를 덮어쓰지 않아요
if (prev && out.length < prev.policies.length * 0.5 && !process.argv.includes("--force")) {
  console.log(`❌ 정책 수가 ${prev.policies.length}건 → ${out.length}건으로 절반 넘게 줄었어요. API 이상일 수 있어 저장하지 않아요 (확실하면 --force).`);
  process.exit(1);
}
const changed = !prev || JSON.stringify(prev.policies) !== JSON.stringify(out);
if (changed) writeFileSync(OUT, JSON.stringify({ fetchedAt: raw.fetchedAt, builtAt: new Date().toISOString(), count: out.length, policies: out }));
writeFileSync(OUT_REGIONS, JSON.stringify({ sigungu: SIGUNGU, oldCodes: OLD_CODES, wholeSido: WHOLE_SIDO }));
const summary = changed
  ? `정책 ${out.length.toLocaleString()}건 (새로 추가 ${added}건, 빠짐 ${removed}건, 내용 변경 포함)`
  : `변경 없음 (정책 ${out.length.toLocaleString()}건)`;
console.log(`📋 ${summary}`);
// GitHub Actions 실행 화면에 요약을 남겨요
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### 온통청년 정책 동기화\n\n- ${summary}\n- 빠진 정책: 마감 ${dropped.closed}건, 기간 지남 ${dropped.expired}건, 중복 ${dropped.duplicate}건\n${stats.unknownCodes.size ? `- ⚠ 지역표에 없는 코드: ${[...stats.unknownCodes].join(", ")}\n` : ""}`);
}
const size = (JSON.stringify(out).length / 1024 / 1024).toFixed(2);
console.log(`✅ ${out.length}건 → public/data/policies-live.json (${size}MB), 지역표 → public/data/regions.json`);
console.log(`   빠진 정책: 마감 ${dropped.closed}건, 기간 지남 ${dropped.expired}건, 중복 ${dropped.duplicate}건`);
console.log(`   지역을 바로잡은 정책: 이름으로 ${stats.fixedByName}건, 본문으로 ${stats.fixedByText}건`);
if (stats.unknownCodes.size) console.log(`   ⚠ 지역표에 없는 코드: ${[...stats.unknownCodes].join(", ")} → scripts/regions.js 에 추가해 주세요`);
