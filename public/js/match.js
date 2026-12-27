// 사용자 조건과 정책 자격을 비교하는 규칙 (브라우저와 테스트가 함께 씁니다)
// 온통청년 자격 코드: 청년정책 통합검색 화면의 취업상태·학력·특화분야·혼인 항목과 같은 순서예요.
(function () {
  // 2026년 기준 중위소득 (원/월, 가구원 수별, 보건복지부 고시)
  const MEDIAN_2026 = [0, 2564238, 4199292, 5359036, 6494738, 7556719, 8555952];

  const JOBS = {
    "재직": { codes: ["0013001"], label: "재직자", legacy: "재직" },
    "자영업": { codes: ["0013002"], label: "자영업자", legacy: "재직" },
    "프리랜서": { codes: ["0013004"], label: "프리랜서", legacy: "재직" },
    "일용·단기": { codes: ["0013005", "0013007"], label: "일용·단기 근로자", legacy: "재직" },
    "구직": { codes: ["0013003"], label: "미취업 청년", legacy: "구직" },
    "창업준비": { codes: ["0013006"], label: "(예비)창업자", legacy: "구직" },
    "학생": { codes: ["0013003"], label: "미취업 청년", legacy: "학생" },
    "농업": { codes: ["0013008"], label: "영농 종사자", legacy: "재직" }
  };
  const SCHOOLS = {
    "고졸 미만": ["0049001"], "고등학생": ["0049002"], "고졸 예정": ["0049003"], "고졸": ["0049004"],
    "대학 재학": ["0049005"], "대학 졸업예정": ["0049006"], "대학 졸업": ["0049007"], "대학원": ["0049008"]
  };
  const TAGS = {
    "중소기업": ["0014001", "중소기업 재직자"], "여성": ["0014002", "여성"], "기초수급": ["0014003", "기초생활수급자"],
    "한부모": ["0014004", "한부모가정"], "장애인": ["0014005", "장애인"], "농업인": ["0014006", "농업인"],
    "군인": ["0014007", "군 복무 중인 청년"], "지역인재": ["0014008", "지역인재"]
  };
  // 정책 이름으로 드러나는 대상 집단 → 사용자가 고르는 '해당 사항'
  const TARGETS = {
    "자녀": { ok: (u) => (u.tags || []).includes("자녀"), label: "자녀가 있거나 임신 중인 청년" },
    "예술인": { ok: (u) => (u.tags || []).includes("예술인"), label: "예술 활동 청년" },
    "가족돌봄": { ok: (u) => (u.tags || []).includes("가족돌봄"), label: "가족을 돌보는 청년" },
    "자립준비": { ok: (u) => (u.tags || []).includes("자립준비"), label: "자립준비청년" },
    "농어업": { ok: (u) => (u.tags || []).includes("농업인") || ["농업", "창업준비"].includes(u.job), label: "농어업 종사·준비 청년" },
    "사업자": { ok: (u) => ["자영업", "창업준비"].includes(u.job), label: "사업자·창업 청년" },
    // 정책 설명 문장에서 읽은 대상
    "주거취약": { ok: (u) => (u.tags || []).includes("주거취약"), label: "고시원·쪽방 등 주거취약 청년" },
    "고립은둔": { ok: (u) => (u.tags || []).includes("고립은둔"), label: "고립·은둔 청년" }
  };
  const SCHOOL_LABEL = { "0049001": "고졸 미만", "0049002": "고등학생", "0049003": "고졸 예정자", "0049004": "고졸자", "0049005": "대학생", "0049006": "대학 졸업예정자", "0049007": "대학 졸업자", "0049008": "대학원생" };

  let REGIONS = { sigungu: {}, oldCodes: {}, wholeSido: {} };
  function setRegions(r) { if (r && r.sigungu) REGIONS = r; }
  function sigunguName(code) {
    for (const list of Object.values(REGIONS.sigungu)) { const hit = list.find(([c]) => c === code); if (hit) return hit[1]; }
    return "";
  }
  // 사용자가 사는 곳으로 인정되는 코드: 고른 시군구 + 개편 전 코드 + 시도 전체 코드
  function homeCodes(user) {
    const set = new Set();
    if (user.sigungu) { set.add(user.sigungu); (REGIONS.oldCodes[user.sigungu] || []).forEach((c) => set.add(c)); }
    Object.entries(REGIONS.wholeSido).forEach(([c, s]) => { if (s === user.sido) set.add(c); });
    return set;
  }

  const JOB_LABEL = {};
  Object.values(JOBS).forEach((j) => j.codes.forEach((c) => { if (!JOB_LABEL[c]) JOB_LABEL[c] = j.label; }));
  const TAG_BY_CODE = {};
  Object.values(TAGS).forEach(([code, label]) => { TAG_BY_CODE[code] = label; });

  // 모든 조건을 끝까지 비교해서, 안 맞는 조건(fails)을 실제 값과 함께 모아요
  // 결과: { fails, reasons(맞는 조건), warns(직접 확인할 것), score(나에게 얼마나 딱 맞는지), hidden(참여형이라 숨김) }
  function evaluate(user, p) {
    const reasons = [], warns = [], fails = [];
    let score = 0;
    const fail = (m) => { fails.push(m); };

    // 관심 분야 (고르지 않으면 전체)
    if (p.interest && (user.interests || []).length && !user.interests.includes(p.interest)) fail({ key: "interest", need: p.interest });

    // 나이
    // 출생연도로 정한 나이("2009년생 이후")는 이유도 출생연도로 써요
    const birth = p.birthNote ? `${p.birthNote}${/(년생|까지)$/.test(p.birthNote) ? "" : " 출생자"} 대상` : "";
    if (user.age < p.minAge || user.age > p.maxAge) fail({ key: "age", min: p.minAge, max: p.maxAge, age: user.age, young: user.age < p.minAge, ...(birth ? { birth } : {}) });
    else if (birth) reasons.push(birth);
    // 온통청년 나이 코드가 원문과 어긋나는 정책은 나이를 이유로 들지 않아요
    else if (p.ageMismatch) warns.push("나이 기준은 공고에서 확인 필요");
    else if (p.maxAge < 99) reasons.push(`만 ${p.minAge}~${p.maxAge}세 대상`);
    else if (p.minAge > 0) reasons.push(`만 ${p.minAge}세 이상 대상`);

    // 지역
    if (p.source && !p.nationwide) {
      const home = homeCodes(user);
      const whole = (p.wholeSido || []).includes(user.sido);
      if (user.sigungu && (p.zips || []).some((z) => home.has(z))) {
        if (whole) { reasons.push(`${user.sido} 거주 청년 대상`); score += 1; }
        else { reasons.push(`${sigunguName(user.sigungu) || "우리 동네"} 거주 청년 대상`); score += 3; }
      } else if (!user.sigungu && (p.regions || []).includes(user.sido)) {
        if (whole) { reasons.push(`${user.sido} 거주 청년 대상`); score += 1; }
        else { warns.push(`${user.sido} 일부 시·군·구만 대상이라 거주지 확인 필요`); score -= 1; }
      } else fail({ key: "region" });
    } else if (!p.source) {
      if (!(p.regions || []).includes("전국") && !(p.regions || []).includes(user.sido)) fail({ key: "region" });
    }

    // 소득
    // 연소득을 비워 두면(null) 빼지 않고 '확인 필요'로 남겨요
    const knowIncome = user.income !== null && user.income !== undefined;
    if (p.maxIncome !== null && p.maxIncome !== undefined) {
      if (!knowIncome) warns.push(`연소득 ${p.maxIncome.toLocaleString()}만 원 이하인지 확인 필요`);
      else if (user.income > p.maxIncome) fail({ key: "income", max: p.maxIncome, income: user.income });
      else { reasons.push(`연소득 ${p.maxIncome.toLocaleString()}만 원 이하 대상`); score += 1; }
    }
    if (p.medianPct) {
      const hh = Math.min(Math.max(user.hhSize || 1, 1), 6);
      const yearly = user.hhIncome !== null && user.hhIncome !== undefined ? user.hhIncome : hh === 1 ? user.income : null;
      const limit = MEDIAN_2026[hh] * p.medianPct / 100;
      if (yearly === null) warns.push(`가구 소득이 중위소득 ${p.medianPct}%(${hh}인 가구 월 ${Math.round(limit / 10000).toLocaleString()}만 원) 이하인지 확인 필요`);
      else if (yearly * 10000 / 12 > limit) fail({ key: "median", pct: p.medianPct, hh, limit: Math.round(limit), monthly: Math.round(yearly * 10000 / 12) });
      else { reasons.push(`${hh}인 가구 중위소득 ${p.medianPct}%(월 ${Math.round(limit / 10000).toLocaleString()}만 원) 이하`); score += 1; }
    } else if (p.incomeNote && (p.maxIncome === null || p.maxIncome === undefined)) {
      warns.push("소득 기준은 공고에서 확인 필요");
    }

    // 취업 상태
    const job = JOBS[user.job] || JOBS["재직"];
    if (p.source) {
      if (p.jobs) {
        if (!p.jobs.some((c) => job.codes.includes(c))) fail({ key: "job", need: [...new Set(p.jobs.map((c) => JOB_LABEL[c]).filter(Boolean))] });
        else { reasons.push(`${job.label} 대상`); score += 2; }
      }
    } else if (!(p.employment || []).includes(job.legacy)) fail({ key: "job", need: p.employment || [] });

    // 학력
    if (p.schools) {
      const mine = SCHOOLS[user.school] || [];
      if (!p.schools.some((c) => mine.includes(c))) fail({ key: "school", need: p.schools.map((c) => SCHOOL_LABEL[c]).filter(Boolean), school: user.school || "" });
      else { reasons.push(`${SCHOOL_LABEL[mine[0]] || user.school} 대상`); score += 2; }
    }

    // 혼인
    if (p.marriage) {
      if (user.marriage !== p.marriage) fail({ key: "marriage", need: p.marriage, marriage: user.marriage || "" });
      else { reasons.push(p.marriage === "기혼" ? "신혼부부·기혼 청년 대상" : "미혼 청년 대상"); score += 1; }
    }

    // 특화 대상 (중소기업 재직, 기초생활수급자, 장애인 등)
    if (p.sbiz) {
      const hit = (user.tags || []).map((t) => TAGS[t]).filter(Boolean).find(([code]) => p.sbiz.includes(code));
      if (!hit) fail({ key: "tag", need: p.sbiz.map((c) => TAG_BY_CODE[c]).filter(Boolean) });
      else { reasons.push(`${hit[1]} 대상`); score += 2; }
    }

    if (p.targets) {
      const hit = p.targets.find((k) => TARGETS[k] && TARGETS[k].ok(user));
      if (!hit) fail({ key: "target", need: p.targets.map((k) => TARGETS[k] && TARGETS[k].label).filter(Boolean) });
      else { reasons.push(`${TARGETS[hit].label} 대상`); score += 2; }
    }

    // 주거 (사는 집을 고르지 않았으면 거르지 않고 '확인 필요'로 남겨요)
    const house = user.housing || "";
    if (p.source) {
      if (p.rent) {
        if (!house) warns.push(`${p.rent.join("·")} 거주 청년 대상이라 확인 필요`);
        else if (!p.rent.includes(house)) fail({ key: "rent", need: p.rent });
        else { reasons.push(`${house} 거주 청년 대상`); score += 1; }
      }
      if (p.needsNoHouse) {
        if (!house) warns.push("무주택 청년 대상이라 확인 필요");
        else if (house === "자가") fail({ key: "noHouse" });
        else reasons.push("무주택 청년 대상");
      }
      if (p.needsLiveApart) {
        if (!house) warns.push("부모와 따로 사는 청년 대상이라 확인 필요");
        else if (house === "부모님집") fail({ key: "liveApart" });
        else reasons.push("부모와 따로 사는 청년 대상");
      }
    } else if (house && !(p.housing || []).includes(house)) fail({ key: "rent", need: p.housing || [] });

    // 1인 가구 대상 (원문 대상 문장에서 읽어요)
    if (p.singleOnly) {
      if ((user.hhSize || 1) !== 1) fail({ key: "hh1" });
      else { reasons.push("1인 가구 대상"); score += 1; }
    }

    // 재학생 참여 제한 (졸업예정자는 괜찮아요)
    if (p.noStudents && isStudent(user)) fail({ key: "student" });

    // 행사·위원 모집·정보 제공처럼 직접 받는 혜택이 아닌 정책
    const hidden = Boolean(p.source && p.personal === false && !user.showAll);
    return { fails, reasons, warns, score, hidden };
  }

  const isStudent = (u) => ["고등학생", "대학 재학", "대학원"].includes(u.school) || (u.job === "학생" && !["대학 졸업예정", "고졸 예정"].includes(u.school));

  // 결과: { ok, level, reasons(맞는 조건), warns(직접 확인할 것), score(나에게 얼마나 딱 맞는지), onlyHidden }
  // level: "ok" 맞음 / "check" 확인 필요(원문 대상이 입력한 조건으로 확인되지 않음, checkTarget) / "no" 안 맞음·숨김
  function check(user, p) {
    const e = evaluate(user, p);
    if (e.fails.length) return { ok: false, level: "no", reasons: e.reasons, warns: e.warns, score: e.score };
    if (e.hidden) return { ok: false, level: "no", onlyHidden: true, reasons: e.reasons, warns: e.warns, score: e.score };
    return { ok: true, level: p.checkTarget ? "check" : "ok", reasons: e.reasons, warns: e.warns, score: e.score };
  }
  // 확인이 필요한 혜택 카드의 한 줄
  function checkText(target) { return `대상: ${target} — 해당하면 신청할 수 있어요`; }

  // 빠진 조건 목록: 이 정책에서 안 맞는 조건을 모두 돌려줘요 (맞으면 빈 목록)
  function missedConditions(user, p) { return evaluate(user, p).fails; }

  // ---------- 아깝게 빠진 혜택 ----------
  // 조건 하나만 안 맞는 정책. 바꿀 수 없는 지역과 나이 초과는 빼고, 차이가 큰 소득·나이도 '아깝다'고 하지 않아요.
  // 취업 상태·사는 집·특화 대상처럼 '내가 누구인지'로 갈리는 조건도 빼요 (재직자에게 "미취업 청년 대상"은 아까운 게 아니라서).
  // 학력·혼인은 칸을 비워 둬서 빠졌을 때만 넣어요 (고르면 확인할 수 있어서).
  const NEAR = { incomeGap: 0.3, ageYears: 3, maxInterest: 3 };
  function closeness(m) {
    switch (m.key) {
      case "income": return (m.income - m.max) / m.max;
      case "median": return (m.monthly - m.limit) / m.limit;
      case "age": return (m.min - m.age) * 0.1;
      case "interest": return 0.6;
      default: return 0.4;
    }
  }
  function nearEnough(m) {
    if (m.key === "region") return false;
    if (m.key === "age") return m.young && m.min - m.age <= NEAR.ageYears;
    if (m.key === "income" || m.key === "median") return closeness(m) <= NEAR.incomeGap;
    if (m.key === "interest") return true;
    if (m.key === "school") return !m.school;
    if (m.key === "marriage") return !m.marriage;
    return false;
  }
  function findNearMisses(user, policies, limit = 6) {
    const out = [];
    for (const p of policies) {
      const e = evaluate(user, p);
      if (e.fails.length !== 1 || e.hidden || !nearEnough(e.fails[0])) continue;
      out.push({ p, miss: e.fails[0], d: closeness(e.fails[0]), score: e.score });
    }
    const date = (p) => (/^\d{4}-\d{2}-\d{2}$/.test(p.deadline || "") ? p.deadline : "9999");
    out.sort((a, b) => a.d - b.d || b.score - a.score || date(a.p).localeCompare(date(b.p)));
    // 관심 분야만 다른 정책이 목록을 채우지 않게 최대 3개까지
    let interest = 0;
    return out.filter((x) => x.miss.key !== "interest" || ++interest <= NEAR.maxInterest).slice(0, limit).map(({ p, miss }) => ({ p, miss }));
  }

  // 받침이 있으면 '을', 없으면 '를'
  function objJosa(word) {
    const c = String(word).charCodeAt(String(word).length - 1);
    return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? "을" : "를";
  }
  const won = (n) => Math.round(n).toLocaleString();
  // 빠진 이유 한 줄 (names: 관심 분야 화면 이름)
  function missText(m, names = {}) {
    switch (m.key) {
      case "income": return `연소득 기준(${won(m.max)}만 원)보다 ${won(m.income - m.max)}만 원 많아요`;
      case "median": return `가구 소득이 중위소득 ${m.pct}%(${m.hh}인 가구 월 ${won(m.limit / 10000)}만 원)보다 월 ${won((m.monthly - m.limit) / 10000)}만 원 많아요`;
      case "age": if (m.birth) return `${m.birth}이에요`;
        return m.young ? `만 ${m.min}세부터예요. ${m.min - m.age === 1 ? "내년에" : `${m.min - m.age}년 뒤에`} 해당돼요` : `만 ${m.max}세까지예요`;
      case "interest": { const n = names[m.need] || m.need; return `관심 분야에 '${n}'${objJosa(n)} 넣으면 보여요`; }
      case "job": return `${m.need.join("·")} 대상이에요`;
      case "school": return `${m.need.join("·")} 대상이에요${m.school ? "" : " (학력을 고르면 확인할 수 있어요)"}`;
      case "marriage": return `${m.need === "기혼" ? "신혼부부·기혼" : "미혼"} 청년 대상이에요${m.marriage ? "" : " (혼인 칸을 고르면 확인할 수 있어요)"}`;
      case "tag": return `'${m.need[0] || "특화 대상"}'에 해당하면 받을 수 있어요`;
      case "target": return `'${m.need[0] || "특정 청년"}'에 해당하면 받을 수 있어요`;
      case "rent": return `${m.need.join("·")} 거주 청년 대상이에요`;
      case "noHouse": return "무주택 청년 대상이에요";
      case "liveApart": return "부모와 따로 사는 청년 대상이에요";
      case "student": return "재학생은 참여할 수 없어요";
      case "hh1": return "1인 가구 대상이에요";
      default: return "다른 지역 정책이에요";
    }
  }

  function rankKey(p, r) {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(p.deadline || "") ? p.deadline : "9999";
    return [-r.score, date];
  }
  function sortResults(list) {
    return list.sort((a, b) => {
      const x = rankKey(a.p, a.r), y = rankKey(b.p, b.r);
      return x[0] - y[0] || x[1].localeCompare(y[1]);
    });
  }
  // 조건에 맞는 정책을 '나에게 딱 맞는 순서'로 돌려줘요
  // list: 맞음, toCheck: 확인 필요 (제목 숫자는 맞음만 세요)
  function findMatches(user, policies) {
    const hits = [], toCheck = [];
    let hidden = 0;
    for (const p of policies) {
      const r = check(user, p);
      if (r.level === "ok") hits.push({ p, r });
      else if (r.level === "check") toCheck.push({ p, r });
      else if (r.onlyHidden) hidden++;
    }
    return { list: sortResults(hits), toCheck: sortResults(toCheck), hidden };
  }

  // 마감 빠른 순: 날짜가 있는 정책을 가까운 순으로, 상시·공고 확인은 뒤로. 같은 날짜는 원래(잘 맞는) 순서를 지켜요
  function sortByDeadline(list) {
    const key = (p) => (/^\d{4}-\d{2}-\d{2}$/.test(p.deadline || "") ? p.deadline : "9999");
    return list.map((p, i) => [p, i]).sort((x, y) => key(x[0]).localeCompare(key(y[0])) || x[1] - y[1]).map(([p]) => p);
  }

  globalThis.YbfMatch = { MEDIAN_2026, JOBS, SCHOOLS, TAGS, setRegions, sigunguName, check, checkText, findMatches, sortByDeadline, missedConditions, findNearMisses, missText };
})();
