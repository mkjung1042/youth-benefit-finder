// 매칭 정확도 채점: docs/accuracy/sample.csv의 "사람 판단"을 읽어 docs/accuracy/result.md를 써요.
// - 사람 판단에는 맞음 / 안 맞음 (O / X도 돼요)을 적어요. "모름"은 판단 보류로 따로 세요.
// - 빈칸이 하나라도 있으면 결과를 쓰지 않고 몇 개 남았는지만 알려 줘요.
// 사용: node scripts/accuracy-score.js
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const DIR = new URL("../docs/accuracy/", import.meta.url);
const SRC = new URL("sample.csv", DIR);
if (!existsSync(SRC)) { console.log("❌ docs/accuracy/sample.csv가 없어요. node scripts/accuracy-sample.js 로 먼저 만들어 주세요"); process.exit(1); }

// 엑셀에서 저장하면 UTF-8 대신 EUC-KR(CP949)로 바뀔 수 있어서 둘 다 읽어요
function decode(buf) {
  const utf8 = new TextDecoder("utf-8").decode(buf);
  if (!utf8.includes("\uFFFD")) return utf8;
  try { return new TextDecoder("euc-kr").decode(buf); } catch { return utf8; }
}

// 따옴표 안의 쉼표·줄바꿈을 지키는 CSV 읽기
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const [head, ...body] = parseCsv(decode(readFileSync(SRC)).replace(/^\uFEFF/, ""));
const col = (name) => {
  const i = head.findIndex((h) => h.trim() === name);
  if (i < 0) { console.log(`❌ sample.csv에 "${name}" 열이 없어요`); process.exit(1); }
  return i;
};
const C = { no: col("번호"), person: col("인물"), name: col("정책 이름"), prog: col("프로그램 판단"), why: col("프로그램이 든 이유"), human: col("사람 판단"), memo: col("메모"), url: col("온통청년 상세 주소") };

function normalize(v) {
  const s = String(v || "").replace(/\s+/g, "").toLowerCase();
  if (!s) return "";
  if (["맞음", "o", "○", "예", "yes", "y"].includes(s)) return "맞음";
  if (["안맞음", "x", "×", "아니오", "아니요", "no", "n"].includes(s)) return "안 맞음";
  if (["모름", "?", "보류"].includes(s)) return "모름";
  return null; // 알아볼 수 없는 값
}

const rows = body.map((r) => ({
  no: r[C.no], person: (r[C.person] || "").split(" · ")[0], name: r[C.name], prog: normalize(r[C.prog]),
  why: r[C.why], human: normalize(r[C.human]), raw: (r[C.human] || "").trim(), memo: (r[C.memo] || "").trim(), url: r[C.url]
}));

const blank = rows.filter((r) => r.human === "");
const unknown = rows.filter((r) => r.human === null);
if (unknown.length) {
  console.log(`❌ 사람 판단을 알아볼 수 없는 줄이 ${unknown.length}개 있어요 (맞음 / 안 맞음 / 모름 중 하나로 적어 주세요)`);
  unknown.forEach((r) => console.log(`   ${r.no}번: "${r.raw}"`));
  process.exit(1);
}
if (blank.length) {
  console.log(`사람 판단 빈칸이 ${blank.length}개 남았어요 (전체 ${rows.length}개 중 ${rows.length - blank.length}개 적음)`);
  process.exit(0);
}

// ---------- 채점 ----------
const judged = rows.filter((r) => r.human !== "모름");
const held = rows.filter((r) => r.human === "모름");
const agree = judged.filter((r) => r.prog === r.human);
const wrongShown = judged.filter((r) => r.prog === "맞음" && r.human === "안 맞음"); // 잘못 보여 준 것
const missed = judged.filter((r) => r.prog === "안 맞음" && r.human === "맞음");     // 놓친 것
const progYes = judged.filter((r) => r.prog === "맞음"), progNo = judged.filter((r) => r.prog === "안 맞음");
const pct = (a, b) => (b ? `${(a / b * 100).toFixed(1)}%` : "-");

const md = [];
md.push("# 매칭 정확도 결과", "");
md.push(`표본 ${rows.length}쌍(프로그램 판단 맞음 ${rows.filter((r) => r.prog === "맞음").length} · 안 맞음 ${rows.filter((r) => r.prog === "안 맞음").length})을 사람이 원문 자격과 비교해 판단했어요.`);
md.push(`판단 보류(모름) ${held.length}쌍은 계산에서 뺐어요.`, "");
md.push("| 항목 | 값 |", "|---|---|");
md.push(`| 정확도 (프로그램과 사람 판단이 같음) | ${agree.length} / ${judged.length} (${pct(agree.length, judged.length)}) |`);
md.push(`| 잘못 보여 준 수 (프로그램 맞음 → 사람 안 맞음) | ${wrongShown.length} / ${progYes.length} (${pct(wrongShown.length, progYes.length)}) |`);
md.push(`| 놓친 수 (프로그램 안 맞음 → 사람 맞음) | ${missed.length} / ${progNo.length} (${pct(missed.length, progNo.length)}) |`);
md.push(`| 판단 보류 | ${held.length} |`, "");
md.push("> 표본은 맞음·안 맞음을 20쌍씩 같은 수로 뽑았어요. 그래서 정확도는 전체 매칭 결과의 비율이 아니라, 두 판단 각각이 얼마나 믿을 만한지를 보는 숫자예요.", "");

const table = (title, list) => {
  md.push(`## ${title} (${list.length})`, "");
  if (!list.length) { md.push("없음", ""); return; }
  md.push("| 번호 | 인물 | 정책 이름 | 프로그램이 든 이유 | 메모 |", "|---|---|---|---|---|");
  const esc = (s) => String(s || "").replace(/\|/g, "\\|").replace(/\s+/g, " ");
  list.forEach((r) => md.push(`| ${r.no} | ${esc(r.person)} | [${esc(r.name)}](${r.url}) | ${esc(r.why)} | ${esc(r.memo)} |`));
  md.push("");
};
table("잘못 보여 준 정책", wrongShown);
table("놓친 정책", missed);
if (held.length) table("판단 보류", held);

writeFileSync(new URL("result.md", DIR), md.join("\n"));
console.log(`✅ docs/accuracy/result.md: 정확도 ${pct(agree.length, judged.length)}, 잘못 보여 준 수 ${wrongShown.length}, 놓친 수 ${missed.length}, 보류 ${held.length}`);
