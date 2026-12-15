// 온통청년 청년정책 전체를 받아 tmp/youth-all.json 에 저장 (키는 .env에서 읽고, 출력·저장하지 않음)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

// 키: GitHub Actions에서는 환경변수(Secrets), PC에서는 .env 파일
let env = {};
try {
  env = Object.fromEntries(
    readFileSync(new URL("../.env", import.meta.url), "utf8").split(/\r?\n/)
      .filter((l) => l.includes("=") && !l.startsWith("#"))
      .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
  );
} catch { /* .env 없음 */ }
const key = process.env.YOUTH_API_KEY || env.YOUTH_API_KEY;
if (!key) { console.log("❌ YOUTH_API_KEY가 없어요 (.env 또는 환경변수 확인)"); process.exit(1); }

const PAGE_SIZE = 100;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getPage(pageNum) {
  const url = new URL("https://www.youthcenter.go.kr/go/ythip/getPlcy");
  url.search = new URLSearchParams({ apiKeyNm: key, pageNum: String(pageNum), pageSize: String(PAGE_SIZE), rtnType: "json" });
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      const data = await res.json();
      if (data.resultCode !== 200) throw new Error(`resultCode ${data.resultCode}: ${data.resultMessage}`);
      return data.result;
    } catch (err) {
      console.log(`  ${pageNum}페이지 ${attempt}번째 실패: ${err.message}`);
      await sleep(1500 * attempt);
    }
  }
  throw new Error(`${pageNum}페이지를 받지 못했어요`);
}

const first = await getPage(1);
const total = first.pagging.totCount;
const pages = Math.ceil(total / PAGE_SIZE);
const all = [...first.youthPolicyList];
console.log(`전체 ${total}건, ${pages}페이지`);
for (let p = 2; p <= pages; p++) {
  const r = await getPage(p);
  all.push(...r.youthPolicyList);
  process.stdout.write(`\r  ${p}/${pages}페이지 받음 (${all.length}건)`);
  await sleep(200);
}
console.log();
mkdirSync(new URL("../tmp/", import.meta.url), { recursive: true });
writeFileSync(new URL("../tmp/youth-all.json", import.meta.url), JSON.stringify({ fetchedAt: new Date().toISOString(), total, policies: all }));
console.log(`✅ ${all.length}건을 tmp/youth-all.json 에 저장했어요`);
