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
    "사업자": { ok: (u) => ["자영업", "창업준비"].includes(u.job), label: "사업자·창업 청년" }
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

  // 결과: { ok, reasons(맞는 조건), warns(직접 확인할 것), score(나에게 얼마나 딱 맞는지), onlyHidden }
  function check(user, p) {
    const reasons = [], warns = [];
    let score = 0;
    const fail = () => ({ ok: false, reasons, warns, score });

    // 관심 분야 (고르지 않으면 전체)
    if (p.interest && (user.interests || []).length && !user.interests.includes(p.interest)) return fail();

    // 나이
    if (user.age < p.minAge || user.age > p.maxAge) return fail();
    if (p.maxAge < 99) reasons.push(`만 ${p.minAge}~${p.maxAge}세 대상`);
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
      } else return fail();
    } else if (!p.source) {
      if (!(p.regions || []).includes("전국") && !(p.regions || []).includes(user.sido)) return fail();
    }

    // 소득
    // 연소득을 비워 두면(null) 빼지 않고 '확인 필요'로 남겨요
    const knowIncome = user.income !== null && user.income !== undefined;
    if (p.maxIncome !== null && p.maxIncome !== undefined) {
      if (!knowIncome) warns.push(`연소득 ${p.maxIncome.toLocaleString()}만 원 이하인지 확인 필요`);
      else if (user.income > p.maxIncome) return fail();
      else { reasons.push(`연소득 ${p.maxIncome.toLocaleString()}만 원 이하 대상`); score += 1; }
    }
    if (p.medianPct) {
      const hh = Math.min(Math.max(user.hhSize || 1, 1), 6);
      const yearly = user.hhIncome !== null && user.hhIncome !== undefined ? user.hhIncome : hh === 1 ? user.income : null;
      const limit = MEDIAN_2026[hh] * p.medianPct / 100;
      if (yearly === null) warns.push(`가구 소득이 중위소득 ${p.medianPct}%(${hh}인 가구 월 ${Math.round(limit / 10000).toLocaleString()}만 원) 이하인지 확인 필요`);
      else if (yearly * 10000 / 12 > limit) return fail();
      else { reasons.push(`${hh}인 가구 중위소득 ${p.medianPct}%(월 ${Math.round(limit / 10000).toLocaleString()}만 원) 이하`); score += 1; }
    } else if (p.incomeNote && (p.maxIncome === null || p.maxIncome === undefined)) {
      warns.push("소득 기준은 공고에서 확인 필요");
    }

    // 취업 상태
    const job = JOBS[user.job] || JOBS["재직"];
    if (p.source) {
      if (p.jobs) {
        if (!p.jobs.some((c) => job.codes.includes(c))) return fail();
        reasons.push(`${job.label} 대상`); score += 2;
      }
    } else if (!(p.employment || []).includes(job.legacy)) return fail();

    // 학력
    if (p.schools) {
      const mine = SCHOOLS[user.school] || [];
      if (!p.schools.some((c) => mine.includes(c))) return fail();
      reasons.push(`${SCHOOL_LABEL[mine[0]] || user.school} 대상`); score += 2;
    }

    // 혼인
    if (p.marriage) {
      if (user.marriage !== p.marriage) return fail();
      reasons.push(p.marriage === "기혼" ? "신혼부부·기혼 청년 대상" : "미혼 청년 대상"); score += 1;
    }

    // 특화 대상 (중소기업 재직, 기초생활수급자, 장애인 등)
    if (p.sbiz) {
      const hit = (user.tags || []).map((t) => TAGS[t]).filter(Boolean).find(([code]) => p.sbiz.includes(code));
      if (!hit) return fail();
      reasons.push(`${hit[1]} 대상`); score += 2;
    }

    if (p.targets) {
      const hit = p.targets.find((k) => TARGETS[k] && TARGETS[k].ok(user));
      if (!hit) return fail();
      reasons.push(`${TARGETS[hit].label} 대상`); score += 2;
    }

    // 주거 (사는 집을 고르지 않았으면 거르지 않고 '확인 필요'로 남겨요)
    const house = user.housing || "";
    if (p.source) {
      if (p.rent) {
        if (!house) warns.push(`${p.rent.join("·")} 거주 청년 대상이라 확인 필요`);
        else if (!p.rent.includes(house)) return fail();
        else { reasons.push(`${house} 거주 청년 대상`); score += 1; }
      }
      if (p.needsNoHouse) {
        if (!house) warns.push("무주택 청년 대상이라 확인 필요");
        else if (house === "자가") return fail();
        else reasons.push("무주택 청년 대상");
      }
      if (p.needsLiveApart) {
        if (!house) warns.push("부모와 따로 사는 청년 대상이라 확인 필요");
        else if (house === "부모님집") return fail();
        else reasons.push("부모와 따로 사는 청년 대상");
      }
    } else if (house && !(p.housing || []).includes(house)) return fail();

    // 행사·위원 모집·정보 제공처럼 직접 받는 혜택이 아닌 정책
    if (p.source && p.personal === false && !user.showAll) return { ok: false, onlyHidden: true, reasons, warns, score };
    return { ok: true, reasons, warns, score };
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
  function findMatches(user, policies) {
    const hits = [];
    let hidden = 0;
    for (const p of policies) {
      const r = check(user, p);
      if (r.ok) hits.push({ p, r });
      else if (r.onlyHidden) hidden++;
    }
    return { list: sortResults(hits), hidden };
  }

  // 마감 빠른 순: 날짜가 있는 정책을 가까운 순으로, 상시·공고 확인은 뒤로. 같은 날짜는 원래(잘 맞는) 순서를 지켜요
  function sortByDeadline(list) {
    const key = (p) => (/^\d{4}-\d{2}-\d{2}$/.test(p.deadline || "") ? p.deadline : "9999");
    return list.map((p, i) => [p, i]).sort((x, y) => key(x[0]).localeCompare(key(y[0])) || x[1] - y[1]).map(([p]) => p);
  }

  globalThis.YbfMatch = { MEDIAN_2026, JOBS, SCHOOLS, TAGS, setRegions, sigunguName, check, findMatches, sortByDeadline };
})();
