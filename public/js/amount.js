// 카드에 보여줄 '받는 금액' 구절을 정책 원문에서 그대로 잘라 와요 (브라우저와 테스트가 함께 씁니다)
// 원칙: 숫자를 계산하거나 바꿔 쓰지 않아요. 원문에 있는 구절만 쓰고, 못 찾으면 null을 돌려줘요.
(function () {
  const MONEY = /\d[\d,.]*\s*(?:억|천만|백만|만|천)?\s*원|\d[\d,.]*\s*%/g;
  // 항목 기호·문장 끝에서 구절을 나눠요
  const SPLIT = /(?:^|\s)[ㅇ○※▶■□•]\s*|(?:^|\s)[ㅁ□■](?=[가-힣]{1,10}\*?\s*[:：])|\s\*\s|\s-\s?|\s\d{1,2}\.\s|[①②③④⑤⑥⑦⑧⑨⑩]|\.\s|\n|\s(?=\(?\s*(?:신청\s*방법|지원\s*대상|지급\s*방법|제출\s*서류|선정\s*방법|채용기관|지원방법|지원\s*인원|지원\s*절차|추진\s*방법|사\s*업\s*량|추가\s*자격|수행\s*기관)\s*\)?\s*[:：/]?)|\s(?=\(\s*(?:주요|지\s*원|사업)?\s*(?:내\s*용|금\s*액|규\s*모)\s*\))|\s(?=[가-힣]{0,4}(?:내\s*용|금\s*액)\s*[:：])/;
  // 구절 중간의 (지원내용)·지원내용: 같은 머리말 앞에서도 나눠요 → 앞 문장 꼬리("…다를 수 있음")가 금액 줄에 붙지 않게
  const LABEL = /^\(?\s*(?:주요\s*내용|지원\s*내\s*용|지\s*원\s*금?\s*액|지원\s*규모)\s*\)?\s*[:：]?\s*/;
  const BENEFIT_WORD = /지원|지급|환급|적립|장려금|수당|응원금|한도|감면|할인|무료|이자/;
  // 이 말 바로 뒤에 붙은 금액은 자격 조건이에요 (예: 연소득 3천만원, 시급 12,110원, 보증금 3억원)
  const CONDITION_BEFORE = /(?:소득|시급|연봉|보증금|매출|자산|임금|월급|급여)[^\d]{0,4}$/;
  const THRESHOLD_AFTER = /^\s*(?:이하|미만|이상|초과)/;
  const MAX_LEN = 60;

  function cleanClause(s) {
    // 맨 앞의 주소 덩어리(신청(복지로(http://…)))는 빼요
    let out = s.replace(/^\S*https?:\/\/\S*\s+/, "");
    // 앞 구절에서 이어진 닫는 괄호가 먼저 나오면 그 뒤부터 써요
    const close = out.indexOf(")");
    if (close !== -1 && (out.indexOf("(") === -1 || out.indexOf("(") > close)) out = out.slice(close + 1);
    for (let i = 0; i < 3; i++) out = out.replace(/^[\s\-–·ㆍ*:：,]+/, "").replace(LABEL, "").replace(/^[을를이가은는의에와과]\s/, "");
    // 짝이 안 맞는 여는 괄호에서 끊어요
    const open = out.lastIndexOf("(");
    if (open !== -1 && out.indexOf(")", open) === -1) out = out.slice(0, open);
    // 끝에 붙은 각주(" *대출한…")는 떼요
    out = out.replace(/\s\*\S.*$/, "").replace(/\s*[/·,]\s*…$/, "");
    return out.replace(/[\s,·(]+$/, "").trim();
  }

  // labeled: 구절이 (지원내용)·지원금액: 같은 머리말로 시작했어요 → 머리말을 지워도 "주는 돈"이라는 단서로 쳐요
  function scoreClause(clause, labeled) {
    let best = null;
    for (const m of clause.matchAll(MONEY)) {
      const before = clause.slice(0, m.index);
      const after = clause.slice(m.index + m[0].length);
      if (CONDITION_BEFORE.test(before)) continue;
      if (THRESHOLD_AFTER.test(after) && !/한도|지원|지급/.test(clause)) continue;
      if (m[0].includes("%") && (!/지원|환급|감면|할인|금리|이자/.test(clause) || /→/.test(clause))) continue;
      let score = 0;
      if (BENEFIT_WORD.test(clause) || labeled) score += 2;
      if (/최대|월\s|연\s|연간|1인|1회/.test(clause)) score += 1;
      if (!m[0].includes("%")) score += 1;
      if (score >= 2 && (!best || score > best.score)) best = { score, index: m.index, end: m.index + m[0].length };
    }
    return best;
  }

  function trimAround(clause, hit) {
    // 금액 바로 앞에 "호당대출한도:" 같은 쌍점 머리말이 있으면 그 낱말부터 (문장 중간 "…금액으로 산정"에서 시작하지 않게)
    let label = null;
    for (const m of clause.slice(0, hit.index).matchAll(/(?:^|\s)([^\s:：]{0,10}(?:한도|금액|수준|지원금|보조금|장려금|부담금)\*?)[:：]\s*/g)) label = m;
    const labelAt = label && hit.index - (label.index + label[0].length) <= 20 ? label.index + (label[0].length - label[0].trimStart().length) : 0;
    if (labelAt > 0) { clause = clause.slice(labelAt); hit = { ...hit, index: hit.index - labelAt, end: hit.end - labelAt }; }
    if (clause.length <= MAX_LEN) return clause;
    let start = 0;
    if (hit.index > 30) { const sp = clause.lastIndexOf(" ", hit.index - 16); start = sp > 0 ? sp + 1 : 0; }
    let end = clause.length;
    const sp = clause.indexOf(" ", Math.max(hit.end + 10, start + 30));
    if (sp !== -1 && sp - start <= MAX_LEN + 10) end = sp;
    return clause.slice(start, end);
  }

  function fromText(text) {
    if (!text) return null;
    let best = null;
    for (const raw of String(text).split(SPLIT)) {
      if (!raw) continue;
      const clause = cleanClause(raw);
      const hit = scoreClause(clause, LABEL.test(raw.replace(/^[\s\-–·ㆍ*:：,]+/, "")) && LABEL.exec(raw.replace(/^[\s\-–·ㆍ*:：,]+/, ""))[0].trim().length > 0);
      if (hit && (!best || hit.score > best.hit.score)) best = { clause, hit };
    }
    if (!best) return null;
    const out = cleanClause(trimAround(best.clause, best.hit));
    return out.length >= 4 ? out : null;
  }

  // 개인이 아니라 기업·기관·법인이 받는 금액이에요. 이런 구절은 금액 줄로 쓰지 않아요. (사업장 임대료는 청년창업자 본인 혜택이라 보여줘요)
  const NOT_PERSONAL = /기업별|기관별|법인|기업당|업체당|개사/;

  function extractAmount(p) {
    if (!p) return null;
    const raw = fromText(p.benefit) || fromText(p.detail);
    if (!raw) return null;
    const out = cleanText(raw);
    if (out.length < 4 || NOT_PERSONAL.test(out)) return null;
    return out;
  }

  // ===== 원문 표시 정리 =====
  // 지우는 것: 맨 앞의 ㅇ ○ * - □ ■ ㅁ ◦ ▶ ※ 기호, (내용)·지원금액: 같은 머리말, 짝이 안 맞는 따옴표.
  // 가운데 나오는 머리 기호와 이어지는 번호(1. 2. / 1) 2) / ① ②)는 ' · '로 이어 줘요. 그 밖의 글자는 그대로 둬요.
  // ㅇ·ㅁ은 낱말(ㅁㅁ 아카데미)일 수 있어서, 뒤에 빈칸이나 ( 가 올 때만 기호로 봐요
  const LEAD_MARK = /^\s*(?:[○*\-□■◦▶※•▪]|[ㅇㅁ](?=[\s(])|ㅁ(?=[가-힣]{1,10}\*?\s*[:：]))\s*/;
  const MID_MARK = /\s+(?:(?:[○□■◦▶•▪]|[ㅇㅁ])(?=[\s(])|[ㅁ□■](?=[가-힣]{1,10}\*?\s*[:：]))\s*/g;
  const NUM_MARK = /(^|\s)(?:(\d{1,2})[.)](?=\s)|([\u2460-\u2473]))\s*/g;
  // 1부터 차례로 이어지는 번호가 둘 이상일 때만 번호를 ' · '로 바꿔요 (맨 앞이거나 쌍점·쉼표 바로 뒤면 번호만 지워요)
  function joinNumbered(s) {
    const hits = [];
    let expect = 1, m;
    NUM_MARK.lastIndex = 0;
    while ((m = NUM_MARK.exec(s))) {
      const n = m[2] ? Number(m[2]) : m[3].charCodeAt(0) - 0x2460 + 1;
      if (n === expect) { hits.push({ at: m.index, len: m[0].length }); expect++; }
    }
    if (hits.length < 2) return s;
    let out = "", last = 0;
    hits.forEach((h, i) => {
      const before = s.slice(0, h.at).trimEnd();
      out += s.slice(last, h.at) + (i === 0 && !before ? "" : /[:：,·]$/.test(before) ? (/\s$/.test(s.slice(0, h.at)) ? "" : " ") : " · ");
      last = h.at + h.len;
    });
    return out + s.slice(last);
  }
  const LEAD_HEAD_PAREN = /^\(\s*(?:(?:주요|지\s*원|사업)\s*)?(?:내\s*용|금\s*액|규\s*모|개\s*요)\s*\)\s*/;
  const LEAD_HEAD_COLON = /^(?:(?:주요|지\s*원|사업)\s*)?(?:내\s*용|금\s*액|액|규\s*모|개\s*요)\s*[:：]\s*/;

  // 곧은 따옴표: 개수가 홀수면 남는 하나를 지워요 (맨 앞에 있으면 그것, 아니면 마지막 것)
  function fixStraight(s, q) {
    const pos = [];
    for (let i = 0; i < s.length; i++) if (s[i] === q && !(q === "'" && /^\d{2}(?!\d)/.test(s.slice(i + 1, i + 4)))) pos.push(i);
    if (pos.length % 2 === 0) return s;
    const drop = pos[0] === 0 ? 0 : pos[pos.length - 1];
    return s.slice(0, drop) + s.slice(drop + 1);
  }
  // 둥근 따옴표: 거꾸로 쓴 짝(’…‘)은 바로 세우고, 짝이 없는 하나는 지워요. ’26년 같은 줄임표는 그대로 둬요.
  function fixCurly(s, open, close) {
    const chars = [...s];
    let openAt = -1;
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      if (c !== open && c !== close) continue;
      // ‘25, ’26년처럼 두 자리 숫자 앞의 따옴표는 연도 줄임표라서 그대로 둬요 (‘7979 러닝크루’는 진짜 따옴표)
      if (/^\d{2}(?!\d)/.test(chars.slice(i + 1, i + 4).join(""))) continue;
      if (openAt === -1) { chars[i] = open; openAt = i; }
      else { chars[i] = close; openAt = -1; }
    }
    if (openAt !== -1) chars.splice(openAt, 1);
    return chars.join("");
  }

  function cleanText(text) {
    let s = String(text ?? "");
    if (!s) return "";
    s = fixStraight(s, '"');
    s = fixStraight(s, "'");
    s = fixCurly(s, "“", "”");
    s = fixCurly(s, "‘", "’");
    for (let i = 0; i < 3; i++) {
      const before = s;
      s = s.replace(LEAD_MARK, "").replace(LEAD_HEAD_PAREN, "").replace(LEAD_HEAD_COLON, "");
      if (s === before) break;
    }
    const marked = s;
    s = joinNumbered(s).replace(MID_MARK, " · ");
    // 문장 중간의 ※: 괄호 바로 안이면 빈칸만 정리, 아니면 " · "로 이어요. 맨 끝에 혼자 남으면 지워요
    s = s.replace(/\(\s+※/g, "(※").replace(/\s*※\s*$/, "").replace(/([^(\s])\s*(?:·\s*)?※\s*/g, (m, prev) => prev + " · ");
    if (s !== marked) s = s.replace(/(?:\s*·\s*){2,}/g, " · ").replace(/\s*\n\s*/g, " ").trim();
    return s;
  }

  // 카드 설명 줄: 금액 줄과 같은 내용으로 시작하면 그 부분을 빼요 (띄어쓰기 차이는 무시). 남는 게 없으면 "".
  function benefitRest(benefit, amount) {
    const b = cleanText(benefit);
    if (!amount) return b;
    let i = 0, j = 0;
    const ws = /\s/;
    while (j < amount.length) {
      if (ws.test(amount[j])) { j++; continue; }
      while (i < b.length && ws.test(b[i])) i++;
      if (i >= b.length || b[i] !== amount[j]) return b; // 앞부분이 다르면 그대로
      i++; j++;
    }
    return b.slice(i).replace(/^[\s,·.\-–:：/]+/, "").trim();
  }

  // 정책 이름 맨 앞의 [남구]·【고용노동부】 같은 꼬리표는 화면에서만 떼요 (지역·기관은 카드 아래 줄에 따로 보여줘요)
  function cleanName(name) {
    const raw = String(name ?? "").trim();
    const out = raw.replace(/^(?:\s*(?:\[[^\]]{1,30}\]|【[^】]{1,30}】))+\s*/, "");
    return out || raw;
  }

  globalThis.YbfAmount = { extractAmount, cleanText, benefitRest, cleanName };
})();
