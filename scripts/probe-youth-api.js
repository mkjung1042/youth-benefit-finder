// 온통청년 청년정책API 응답 구조 확인용 (키는 .env에서 읽고, 출력·저장하지 않음)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
);
const key = env.YOUTH_API_KEY;
if (!key) { console.log("❌ .env에 YOUTH_API_KEY가 없어요"); process.exit(1); }

const url = new URL("https://www.youthcenter.go.kr/go/ythip/getPlcy");
url.search = new URLSearchParams({ apiKeyNm: key, pageNum: "1", pageSize: "5", rtnType: "json" });

const res = await fetch(url);
const text = await res.text();
console.log("HTTP", res.status, "| 응답 길이", text.length);
let data;
try { data = JSON.parse(text); } catch { console.log("JSON 아님. 앞부분:", text.slice(0, 200)); process.exit(1); }
console.log("resultCode:", data.resultCode, "| message:", data.resultMessage ?? "");
mkdirSync(new URL("../tmp/", import.meta.url), { recursive: true });
writeFileSync(new URL("../tmp/youth-sample.json", import.meta.url), JSON.stringify(data, null, 2));
const list = data?.result?.youthPolicyList ?? [];
console.log("전체 건수:", data?.result?.pagging?.totCount ?? "?", "| 받은 건수:", list.length);
console.log("✅ tmp/youth-sample.json 에 저장했어요 (키는 들어있지 않아요)");
