// 매칭 정확도 채점: docs/accuracy/sample.csv의 "사람 판단"을 읽어 docs/accuracy/result-v1.md를 써요.
// --rematch: 같은 40쌍을 지금 규칙(scripts/policy-rules.js + public/js/match.js)으로 다시 판단해
//            사람 판단과 비교하고 docs/accuracy/result-v2.md를 써요 (v1 숫자와 나란히).
//            정책은 tmp/youth-all.json(온통청년 원본)에서 다시 만들어요. 없으면 node scripts/fetch-policies.js
// - 사람 판단에는 맞음 / 안 맞음 (O / X도 돼요)을 적어요. "모름"은 판단 보류로 따로 세요.
// - 빈칸이 하나라도 있으면 결과를 쓰지 않고 몇 개 남았는지만 알려 줘요.
// --rematch --in sample.csv,holdout.csv: 여러 표본을 3단계(맞음 / 확인 필요 / 안 맞음)로 다시 판단해 한 파일에 나란히 써요 (기본 result-v3.md).
//            '맞음'의 정확도(보여 준 것 중 진짜 해당), 진짜 해당인데 '안 맞음'으로 숨긴 수를 따로 세요.
//            '확인 필요'는 숨긴 게 아니라서 놓친 수에 넣지 않고, 몇 개가 갔는지만 세요.
// 사용: node scripts/accuracy-score.js [--rematch] [--in holdout.csv] [--out result-holdout.md]
//   --in: docs/accuracy/ 아래 표본 파일 (기본 sample.csv, 쉼표로 여러 개), --out: 결과 파일 이름 (기본 result-v1.md, --rematch면 result-v2.md, 여러 개면 result-v3.md)
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const REMATCH = process.argv.includes("--rematch");
const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
const INS = arg("--in", "sample.csv").split(",").map((x) => x.trim()).filter(Boolean);
const IN = INS[0];
const THREE = REMATCH && INS.length > 1;

const DIR = new URL("../docs/accuracy/", import.meta.url);
for (const f of INS) if (!existsSync(new URL(f, DIR))) { console.log(`❌ docs/accuracy/${f}가 없어요. node scripts/accuracy-sample.js 로 먼저 만들어 주세요`); process.exit(1); }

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

function loadRows(IN) {
const [head, ...body] = parseCsv(decode(readFileSync(new URL(IN, DIR))).replace(/^\uFEFF/, ""));
const col = (name) => {
  const i = head.findIndex((h) => h.trim() === name);
  if (i < 0) { console.log(`❌ ${IN}에 "${name}" 열이 없어요`); process.exit(1); }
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
  why: r[C.why], human: normalize(r[C.human]), id: (r[C.url] || "").split("/").pop(), raw: (r[C.human] || "").trim(), memo: (r[C.memo] || "").trim(), url: r[C.url]
}));

const blank = rows.filter((r) => r.human === "");
const unknown = rows.filter((r) => r.human === null);
if (unknown.length) {
  console.log(`❌ 사람 판단을 알아볼 수 없는 줄이 ${unknown.length}개 있어요 (맞음 / 안 맞음 / 모름 중 하나로 적어 주세요)`);
  unknown.forEach((r) => console.log(`   ${r.no}번: "${r.raw}"`));
  process.exit(1);
}
if (blank.length) {
  console.log(`${IN}: 사람 판단 빈칸이 ${blank.length}개 남았어요 (전체 ${rows.length}개 중 ${rows.length - blank.length}개 적음)`);
  process.exit(0);
}
return rows;
}
const rows = loadRows(IN);

// ---------- 채점 ----------
const pct = (a, b) => (b ? `${(a / b * 100).toFixed(1)}%` : "-");
function score(list) {
  const judged = list.filter((r) => r.human !== "모름");
  return {
    judged, held: list.filter((r) => r.human === "모름"),
    agree: judged.filter((r) => r.prog === r.human),
    wrongShown: judged.filter((r) => r.prog === "맞음" && r.human === "안 맞음"), // 잘못 보여 준 것
    missed: judged.filter((r) => r.prog === "안 맞음" && r.human === "맞음"),     // 놓친 것
    progYes: judged.filter((r) => r.prog === "맞음"), progNo: judged.filter((r) => r.prog === "안 맞음")
  };
}
const v1 = score(rows);

// ---------- --rematch: 지금 규칙으로 다시 판단 ----------
let v2 = null, v2rows = null, rematchInfo = "", rejudge = null;
if (REMATCH) {
  const RAW = new URL("../tmp/youth-all.json", import.meta.url);
  if (!existsSync(RAW)) { console.log("❌ tmp/youth-all.json이 없어요. node scripts/fetch-policies.js 로 먼저 받아 주세요"); process.exit(1); }
  const { buildPolicy } = await import("./policy-rules.js");
  await import("../public/js/match.js");
  const M = globalThis.YbfMatch;
  const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
  M.setRegions(read("../public/data/regions.json"));
  const personas = new Map(read("../public/data/personas.json").map((p) => [p.name, p]));
  const rawAll = JSON.parse(readFileSync(RAW, "utf8"));
  const raw = new Map(rawAll.policies.map((p) => [p.plcyNo, p]));
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, "");
  // accuracy-sample.js와 같은 사용자 값 (관심 분야는 빼고)
  const toUser = (p) => ({ hhSize: 1, hhIncome: null, school: "", marriage: "", housing: "", tags: [], showAll: false, sigungu: "", ...p, sido: p.region, job: p.employment, interests: [] });
  const lost = [];
  rejudge = (rows, three) => rows.map((r) => {
    const person = personas.get(r.person), src = raw.get(r.id);
    if (!person || !src) { lost.push(r.no); return { ...r, prog: r.prog, why: "(원본에 없어 v1 판단 유지)", changed: false }; }
    const p = buildPolicy(src, { today, keepClosed: true }).policy;
    const user = toUser(person);
    const c = M.check(user, p);
    let prog, why;
    if (c.ok && three && c.level === "check") { prog = "확인 필요"; why = M.checkText(p.checkTarget); }
    else if (c.ok) { prog = "맞음"; why = [...c.reasons, ...c.warns].join(" / ") || "제한 조건 없음"; }
    else if (c.onlyHidden) { prog = "안 맞음"; why = "개인이 신청하는 혜택이 아니라 숨김"; }
    else { prog = "안 맞음"; why = M.missedConditions(user, p).map((m) => M.missText(m)).join(" / "); }
    return { ...r, prog, why, before: r.prog, changed: prog !== r.prog };
  });
  v2rows = rejudge(rows, false);
  v2 = score(v2rows);
  rematchInfo = `정책 원본 ${String(rawAll.fetchedAt || "").slice(0, 10)}, 다시 판단한 날 ${today.slice(0, 4)}-${today.slice(4, 6)}-${today.slice(6)}${lost.length ? `, 원본에 없어 v1 판단을 그대로 둔 쌍: ${lost.join(", ")}번` : ""}`;
}

// ---------- 결과 쓰기 ----------
const esc = (s) => String(s || "").replace(/\|/g, "\\|").replace(/\s+/g, " ");
function table(md, title, list, cols = ["why"]) {
  md.push(`## ${title} (${list.length})`, "");
  if (!list.length) { md.push("없음", ""); return; }
  const head = { why: "프로그램이 든 이유", before: "v1 판단", memo: "메모" };
  md.push(`| 번호 | 인물 | 정책 이름 | ${cols.map((c) => head[c]).join(" | ")} |`, `|---|---|---|${cols.map(() => "---|").join("")}`);
  list.forEach((r) => md.push(`| ${r.no} | ${esc(r.person)} | [${esc(r.name)}](${r.url}) | ${cols.map((c) => esc(r[c])).join(" | ")} |`));
  md.push("");
}
const line = (label, a, b) => `| ${label} | ${a} |${b === undefined ? "" : ` ${b} |`}`;
const fmt = {
  acc: (s) => `${s.agree.length} / ${s.judged.length} (${pct(s.agree.length, s.judged.length)})`,
  wrong: (s) => `${s.wrongShown.length} / ${s.progYes.length} (${pct(s.wrongShown.length, s.progYes.length)})`,
  miss: (s) => `${s.missed.length} / ${s.progNo.length} (${pct(s.missed.length, s.progNo.length)})`
};
const yes = rows.filter((r) => r.prog === "맞음").length, no = rows.length - yes;
const NOTE = yes && no
  ? `> 표본은 맞음 ${yes}쌍·안 맞음 ${no}쌍을 따로 뽑았어요. 그래서 정확도는 전체 매칭 결과의 비율이 아니라, 두 판단 각각이 얼마나 믿을 만한지를 보는 숫자예요.`
  : `> 표본은 프로그램 판단이 '${yes ? "맞음" : "안 맞음"}'인 쌍만 뽑았어요 (${rows.length}쌍). ${yes ? "정확도는 '보여 준 정책 중 진짜 해당하는 비율'이에요." : ""}`;

const md = [];
if (THREE) {
  // ---------- v3: 여러 표본을 3단계로 ----------
  const sets = INS.map((f) => {
    const before = f === IN ? rows : loadRows(f);
    const after = rejudge(before, true);
    const ok = (l) => l.filter((r) => r.human !== "모름");
    const s = (l) => ({
      yes: ok(l).filter((r) => r.prog === "맞음"),
      yesTrue: ok(l).filter((r) => r.prog === "맞음" && r.human === "맞음"),
      hidTrue: ok(l).filter((r) => r.prog === "안 맞음" && r.human === "맞음"),
      check: l.filter((r) => r.prog === "확인 필요")
    });
    return { f, before, after, b: s(before), a: s(after), held: before.filter((r) => r.human === "모름").length };
  });
  const prec = (x) => x.yes.length ? `${x.yesTrue.length} / ${x.yes.length} (${pct(x.yesTrue.length, x.yes.length)})` : "-";
  const check = (x, all) => { const by = (h) => x.check.filter((r) => r.human === h).length; return x.check.length ? `${x.check.length} (사람: 맞음 ${by("맞음")} · 안 맞음 ${by("안 맞음")} · 모름 ${by("모름")})` : "0"; };
  md.push("# 매칭 정확도 결과 v3 (3단계: 맞음 / 확인 필요 / 안 맞음)", "");
  md.push(`사람 판단은 그대로이고, 프로그램 판단만 3단계 규칙으로 다시 했어요 (${rematchInfo}).`);
  md.push("'맞음'의 정확도는 '맞음'으로 보여 준 정책 중 사람도 맞음이라고 한 비율이에요. 사람이 '모름'이라고 한 쌍은 정확도 계산에서 뺐어요.");
  md.push("'확인 필요'는 숨긴 게 아니라 '확인이 필요한 혜택' 상자에 따로 보여 주는 것이라 놓친 수에 넣지 않고, 몇 쌍이 갔는지만 셌어요.", "");
  md.push(`| 항목 | ${sets.map((x) => `${x.f} 표본 만들 때`).join(" | ")} | ${sets.map((x) => `${x.f} 3단계`).join(" | ")} |`);
  md.push(`|---|${sets.map(() => "---|---|").join("")}`);
  md.push(`| 쌍 수 (사람 판단 모름) | ${sets.map((x) => `${x.before.length} (${x.held})`).join(" | ")} | ${sets.map((x) => `${x.before.length} (${x.held})`).join(" | ")} |`);
  md.push(`| '맞음'의 정확도 (보여 준 것 중 진짜 해당) | ${sets.map((x) => prec(x.b)).join(" | ")} | ${sets.map((x) => prec(x.a)).join(" | ")} |`);
  md.push(`| 진짜 해당인데 '안 맞음'으로 숨긴 수 | ${sets.map((x) => x.b.hidTrue.length).join(" | ")} | ${sets.map((x) => x.a.hidTrue.length).join(" | ")} |`);
  md.push(`| '확인 필요'로 간 수 | ${sets.map(() => "-").join(" | ")} | ${sets.map((x) => check(x.a)).join(" | ")} |`, "");
  md.push("> 'sample.csv 표본 만들 때'는 1차 측정(result-v1.md)의 프로그램 판단, 'holdout.csv 표본 만들 때'는 검증 표본 측정(result-holdout.md)의 판단이에요. sample.csv를 1차 규칙 수정 직후 다시 판단한 숫자는 result-v2.md에 있어요.");
  md.push("> 3단계 규칙은 두 표본을 보고 만들었어요. 그래서 여기 숫자는 '이 표본에서는 이렇게 됐다'는 뜻이고, 새 표본에서 같은 숫자가 나온다는 보장은 아니에요.", "");
  for (const x of sets) {
    md.push(`## ${x.f}`, "");
    md.push("| 번호 | 인물 | 정책 이름 | 사람 판단 | 전 | 3단계 | 프로그램이 든 이유 |", "|---|---|---|---|---|---|---|");
    x.after.forEach((r) => md.push(`| ${r.no} | ${esc(r.person)} | [${esc(r.name)}](${r.url}) | ${r.human} | ${r.before} | ${r.changed ? `**${r.prog}**` : r.prog} | ${esc(r.why)} |`));
    md.push("");
  }
} else if (!REMATCH) {
  md.push(IN === "sample.csv" ? "# 매칭 정확도 결과" : `# 매칭 정확도 결과 (${IN})`, "");
  md.push(`표본 ${rows.length}쌍(프로그램 판단 맞음 ${rows.filter((r) => r.prog === "맞음").length} · 안 맞음 ${rows.filter((r) => r.prog === "안 맞음").length})을 사람이 원문 자격과 비교해 판단했어요.`);
  md.push(`판단 보류(모름) ${v1.held.length}쌍은 계산에서 뺐어요.`, "");
  md.push("| 항목 | 값 |", "|---|---|");
  md.push(line("정확도 (프로그램과 사람 판단이 같음)", fmt.acc(v1)));
  md.push(line("잘못 보여 준 수 (프로그램 맞음 → 사람 안 맞음)", fmt.wrong(v1)));
  md.push(line("놓친 수 (프로그램 안 맞음 → 사람 맞음)", fmt.miss(v1)));
  md.push(line("판단 보류", v1.held.length), "", NOTE, "");
  table(md, "잘못 보여 준 정책", v1.wrongShown, ["why", "memo"]);
  table(md, "놓친 정책", v1.missed, ["why", "memo"]);
  if (v1.held.length) table(md, "판단 보류", v1.held, ["why", "memo"]);
} else {
  md.push("# 매칭 정확도 결과 v2 (같은 40쌍을 지금 규칙으로 다시 판단)", "");
  md.push(`사람 판단은 v1과 같고, 프로그램 판단만 지금 규칙으로 다시 했어요 (${rematchInfo}). 판단 보류(모름) ${v2.held.length}쌍은 계산에서 뺐어요.`, "");
  md.push("| 항목 | v1 | v2 |", "|---|---|---|");
  md.push(line("정확도 (프로그램과 사람 판단이 같음)", fmt.acc(v1), fmt.acc(v2)));
  md.push(line("잘못 보여 준 수 (프로그램 맞음 → 사람 안 맞음)", fmt.wrong(v1), fmt.wrong(v2)));
  md.push(line("놓친 수 (프로그램 안 맞음 → 사람 맞음)", fmt.miss(v1), fmt.miss(v2)));
  md.push(line("판단 보류", v1.held.length, v2.held.length), "", NOTE, "");
  table(md, "프로그램 판단이 바뀐 쌍", v2rows.filter((r) => r.changed), ["before", "why", "memo"]);
  table(md, "아직 잘못 보여 주는 정책", v2.wrongShown, ["why", "memo"]);
  table(md, "놓친 정책", v2.missed, ["why", "memo"]);
  if (v2.held.length) table(md, "판단 보류", v2.held, ["before", "why", "memo"]);
}
const OUT = arg("--out", THREE ? "result-v3.md" : REMATCH ? "result-v2.md" : "result-v1.md");
writeFileSync(new URL(OUT, DIR), md.join("\n"));
if (THREE) { console.log(`✅ docs/accuracy/${OUT}`); process.exit(0); }
const s = REMATCH ? v2 : v1;
console.log(`✅ docs/accuracy/${OUT}: 정확도 ${pct(s.agree.length, s.judged.length)}, 잘못 보여 준 수 ${s.wrongShown.length}, 놓친 수 ${s.missed.length}, 보류 ${s.held.length}`);
if (REMATCH) console.log(`   v1: 정확도 ${pct(v1.agree.length, v1.judged.length)}, 잘못 보여 준 수 ${v1.wrongShown.length}, 놓친 수 ${v1.missed.length}`);
