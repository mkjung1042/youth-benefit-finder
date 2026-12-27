// 한 문장에서 연소득(단위: 만 원/연)을 읽어요 (브라우저와 테스트가 함께 씁니다)
// 원칙: 소득이라고 읽을 근거가 없으면 null (지어내지 않아요)
//   - "연봉/소득/수입" 또는 "월급/월 소득/월 N" 뒤에 오는 금액만 소득으로 읽어요
//   - 월세·보증금·전세처럼 내는 돈, "3월 15일" 같은 날짜, "월 2회" 같은 횟수는 소득이 아니에요
(function () {
  const NUM = "(\\d+(?:\\.\\d+)?)";
  // 바로 앞에 이 말이 있으면 내는 돈·모은 돈이라 소득이 아니에요
  const NOT_INCOME = /월세|보증금|전세|관리비|대출|빚|적금|저축|용돈/;
  // 금액 하나를 읽어요. s는 숫자로 시작해야 해요. → { man, unit, len } 또는 null
  function readMoney(s) {
    let m = s.match(new RegExp(`^${NUM}\\s*억(?:\\s*${NUM}\\s*(천|백)?\\s*만?)?`));
    if (m) {
      let man = parseFloat(m[1]) * 10000;
      if (m[2]) man += parseFloat(m[2]) * (m[3] === "천" ? 1000 : m[3] === "백" ? 100 : 1);
      return { man, unit: true, len: m[0].length };
    }
    m = s.match(new RegExp(`^${NUM}\\s*(천|백)\\s*만?`));
    if (m) return { man: parseFloat(m[1]) * (m[2] === "천" ? 1000 : 100), unit: true, len: m[0].length };
    m = s.match(new RegExp(`^${NUM}\\s*만`));
    if (m) return { man: parseFloat(m[1]), unit: true, len: m[0].length };
    // 단위 없는 숫자: 횟수·날짜·나이·기간이 붙으면 금액이 아니에요
    m = s.match(new RegExp(`^${NUM}(?![\\d.])(?!\\s*(?:회|번|차|일|시|분|개월|달|주|년|살|세|명|평|%|위))`));
    if (m) return { man: parseFloat(m[1]), unit: false, len: m[0].length };
    return null;
  }
  // 키워드 바로 뒤의 금액 (조사·'약' 같은 말은 건너뛰어요)
  const GAP = /^\s*(?:은|는|이|가|:|=)?\s*(?:약|대략|한|세전|세후)?\s*/;
  function moneyAfter(t, end) {
    const rest = t.slice(end);
    const gap = rest.match(GAP)[0].length;
    if (!/^\d/.test(rest.slice(gap))) return null;
    return readMoney(rest.slice(gap));
  }
  // 단위 없이 너무 큰 숫자는 원 단위로 쓴 것으로 봐요 (예: 연봉 30000000 → 3000)
  const toMan = (r, wonLimit) => (!r.unit && r.man >= wonLimit ? Math.round(r.man / 10000) : r.man);

  function parseIncome(text) {
    // 숫자 속 쉼표(3,000)와 여러 칸 띄어쓰기를 정리해요
    const t = String(text ?? "").replace(/(\d),(?=\d{3})/g, "$1").replace(/\s+/g, " ");
    if (/소득\s*(?:이|은)?\s*없|수입\s*(?:이|은)?\s*없|무직|백수/.test(t)) return 0;

    // 1) 월 소득 → ×12. '월'만 쓴 경우는 바로 뒤에 숫자가 올 때만 (월세·월요일 제외), 앞이 숫자면 날짜(3월)라서 제외
    for (const m of t.matchAll(/월급|월\s*(?:소득|수입)|월(?=\s*\d)/g)) {
      if (m.index > 0 && /\d/.test(t[m.index - 1])) continue;
      if (NOT_INCOME.test(t.slice(Math.max(0, m.index - 6), m.index))) continue; // 적금 월 50만, 용돈 월 30만

      const r = moneyAfter(t, m.index + m[0].length);
      if (r) return Math.round(toMan(r, 10000) * 12);
    }
    // 2) 연 소득
    for (const m of t.matchAll(/연봉|연\s*(?:소득|수입)|연간\s*소득|소득|수입/g)) {
      const r = moneyAfter(t, m.index + m[0].length);
      if (r) return Math.round(toMan(r, 100000));
    }
    // 3) 키워드가 없으면 '번다·받는다'가 바로 뒤에 붙은 금액만 (예: "3천 벌어요"). "1000만원 모았어"는 소득이 아니에요
    for (const m of t.matchAll(/\d+(?:\.\d+)?\s*(?:억|천|만)/g)) {
      if (m.index > 0 && /[\d.]/.test(t[m.index - 1])) continue;
      if (NOT_INCOME.test(t.slice(Math.max(0, m.index - 6), m.index))) continue;
      const r = readMoney(t.slice(m.index));
      if (!r) continue;
      const after = t.slice(m.index + r.len);
      if (r.man >= 100 && /^\s*원?\s*(?:정도|쯤|가량|씩)?\s*(?:을|를)?\s*(?:벌|받)/.test(after)) return Math.round(r.man);
    }
    return null;
  }

  // 소득·가구소득 칸(만 원): 100,000 이상이면 원 단위로 쓴 것으로 보고 만 원 값을 제안해요
  function suggestIncomeFix(value) {
    const v = Number(value);
    if (!Number.isFinite(v) || v < 100000) return null;
    return Math.round(v / 10000);
  }
  // 연봉 계산기 월급(원): 10,000 미만이면 만 원으로 쓴 것으로 보고 원 값을 제안해요
  function suggestMonthlyWon(value) {
    const v = Number(value);
    if (!Number.isFinite(v) || v <= 0 || v >= 10000) return null;
    return Math.round(v * 10000);
  }

  // 만 원 값을 읽기 쉬운 말로: 30000000 → "3,000억 원", 123456 → "12억 3,456만 원", 3000 → "3,000만 원"
  function formatMan(value) {
    const v = Math.round(Number(value));
    const eok = Math.floor(v / 10000), rest = v % 10000;
    if (!eok) return `${rest.toLocaleString()}만 원`;
    return `${eok.toLocaleString()}억${rest ? " " + rest.toLocaleString() + "만" : ""} 원`;
  }

  globalThis.YbfIncome = { parseIncome, suggestIncomeFix, suggestMonthlyWon, formatMan };
})();
