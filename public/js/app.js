  // ===== AI 연결 =====
  // AI 요청은 같은 사이트의 서버 함수(/api/ai)로 보내요. Gemini API 키는 서버 환경변수에만 있어요.
  // 서버가 없거나(정적 호스팅) 키가 없으면, 모든 기능이 규칙 기반으로 동작해요.
  const API_PATH = "api/ai";
  const CLIENT_TIMEOUT = { status: 3000, parse: 6000, explain: 11000, ask: 11000 };
  const SAVED_KEY = "ybf-saved-policies";

  // 페르소나는 personas.json에서 불러와요. 파일이 없거나 실패하면 아래 기본값을 써요.
  let PERSONAS = [
    { name: "민지", desc: "마포구 월세 사는 직장인", age: 27, region: "서울", sigungu: "11440", income: 3000, employment: "재직", housing: "월세", hhSize: 1, school: "대학 졸업", marriage: "미혼", interests: ["주거", "금융"], tags: ["중소기업", "여성"] }
  ];
  const EXAMPLE_QUESTIONS = ["신청하려면 뭐가 필요해?", "언제까지 신청해?"];
  const DEFAULT_REASON = "나이·지역·소득 조건이 일치합니다.";

  let policies = [];
  let currentUser = null;
  let currentMatches = [];
  let matchInfo = new Map(); // 정책 id → { reasons, warns, score }
  let hiddenCount = 0;
  let lastCountKey = ""; // 같은 조건으로 다시 검색하면 숫자를 다시 움직이지 않아요
  let dataLabel = ""; // 결과 위에 보여줄 데이터 출처·기준일
  let browseField = null; // 분야 타일로 둘러보는 중이면 그 분야 (조건 없이 그 분야 정책 전체)
  const FIELD_NAMES = { "주거": "주거비", "취업": "취업·일자리", "창업": "창업", "교육": "교육·자기계발", "금융": "금융·생활비", "건강": "건강·마음", "문화": "문화·여가" };

  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // 화면에 보여줄 정책 원문: 맨 앞 기호·머리말과 짝 안 맞는 따옴표만 정리해요 (amount.js)
  const shown = (text) => (window.YbfAmount ? window.YbfAmount.cleanText(text) : String(text ?? ""));
  // 화면에 보여줄 정책 이름: 맨 앞 [남구] 같은 꼬리표만 떼요 (원본 데이터는 그대로)
  const nameOf = (p) => (window.YbfAmount ? window.YbfAmount.cleanName(p.name) : String(p.name ?? ""));

  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 2000);
  }

  function deadlineBadge(deadline) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(deadline || "")) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const days = Math.round((new Date(deadline + "T00:00:00") - today) / 86400000);
      if (days < 0) return '<span class="badge text">마감</span>';
      // 한 달 넘게 남은 정책은 D-day 대신 마감 날짜를 차분하게 보여줘요
      if (days > 30) return `<span class="badge text">${deadline.replace(/-/g, ".")} 마감</span>`;
      const label = days === 0 ? "D-DAY" : "D-" + days;
      return `<span class="badge${days <= 7 ? " soon" : ""}">${label}</span>`;
    }
    return `<span class="badge text">${esc(deadline || "공고 확인")}</span>`;
  }

  // 정책 이름·혜택으로 분류를 정해요 (지원금 → 자산형성 → 취업·교육 → 주택 순서로 확인)
  const CATEGORIES = [
    { name: "지원금", cls: "cat-money", re: /수당|기본소득|지원금|장려금/ },
    { name: "자산형성", cls: "cat-asset", re: /계좌|노동자 통장|적금/ },
    { name: "취업·교육", cls: "cat-job", re: /취업|배움|사관학교|도전|훈련|일자리/ },
    { name: "주택", cls: "cat-house", re: /월세|전세|주택|임대|청약|보증금|주거/ }
  ];
  // 온통청년 데이터는 정책 분류(category)가 들어 있어요
  const LIVE_CATS = { "일자리": "cat-job", "주거": "cat-house", "교육": "cat-asset", "복지·문화": "cat-money", "참여": "cat-etc", "기타": "cat-etc" };
  function categoryOf(p) {
    if (p.category) return { name: p.category, cls: LIVE_CATS[p.category] || "cat-etc" };
    const text = (p.name || "") + " " + (p.benefit || "");
    return CATEGORIES.find((c) => c.re.test(p.name || "")) || CATEGORIES.find((c) => c.re.test(text)) || { name: "기타", cls: "cat-etc" };
  }

  let aiOn = false;
  function aiEnabled() { return aiOn; }

  async function fetchWithTimeout(url, options, ms) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try { return await fetch(url, Object.assign({}, options, { signal: ctrl.signal })); }
    finally { clearTimeout(timer); }
  }

  // 서버에 AI 키가 설정돼 있는지 확인해요. (/api/ai 가 없으면 규칙 기반)
  async function checkAi() {
    try {
      const res = await fetchWithTimeout(API_PATH, {}, CLIENT_TIMEOUT.status);
      const data = res.ok ? await res.json() : null;
      aiOn = Boolean(data && data.ai);
    } catch (err) {
      aiOn = false;
    }
    refreshAiStatus();
  }

  async function postApi(body) {
    const res = await fetchWithTimeout(API_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }, CLIENT_TIMEOUT[body.mode] || 10000);
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  }

  function renderPersonas() {
    $("personas").innerHTML = PERSONAS.map((p, i) =>
      `<button type="button" class="persona-btn" data-i="${i}">${esc(p.name)}<span>${esc(p.desc)}</span></button>`
    ).join("");
  }
  $("personas").addEventListener("click", (e) => {
    const btn = e.target.closest(".persona-btn");
    if (!btn) return;
    const p = PERSONAS[btn.dataset.i];
    writeForm({ hhSize: 1, hhIncome: null, school: "", marriage: "", housing: "", interests: [], tags: [], showAll: false, sigungu: "", ...p });
    document.querySelectorAll(".persona-btn").forEach((b) => b.classList.toggle("active", b === btn));
    search();
  });

  // ===== 조건 입력 폼 =====
  let REGIONS = null;
  function fillSigungu(sido, selected) {
    const list = (REGIONS && REGIONS.sigungu[sido]) || [];
    $("sigungu").innerHTML = `<option value="">${sido ? esc(sido) + " 전체" : "시·도 먼저 선택"}</option>` +
      list.map(([code, name]) => `<option value="${esc(code)}">${esc(name)}</option>`).join("");
    $("sigungu").value = list.some(([c]) => c === selected) ? selected : "";
    $("sigungu").disabled = !sido;
  }
  $("region").addEventListener("change", () => fillSigungu($("region").value, ""));
  function picked(groupId) { return [...$(groupId).querySelectorAll(".pick.on")].map((b) => b.dataset.v); }
  function setPicked(groupId, values) {
    $(groupId).querySelectorAll(".pick").forEach((b) => {
      const on = (values || []).includes(b.dataset.v);
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
    });
  }
  ["interests", "tags"].forEach((id) => $(id).addEventListener("click", (e) => {
    const b = e.target.closest(".pick");
    if (!b) return;
    b.classList.toggle("on"); b.setAttribute("aria-pressed", b.classList.contains("on"));
    document.querySelectorAll(".persona-btn").forEach((x) => x.classList.remove("active"));
  }));
  function readForm() {
    const num = (id) => { const v = $(id).value.trim(); return v === "" ? null : parseInt(v, 10); };
    return {
      age: num("age"), income: num("income"),
      region: $("region").value, sido: $("region").value, sigungu: $("sigungu").value,
      employment: $("employment").value, job: $("employment").value,
      housing: $("housing").value,
      hhSize: parseInt($("hh-size").value, 10) || 1, hhIncome: num("hh-income"),
      school: $("school").value, marriage: $("marriage").value,
      interests: picked("interests"), tags: picked("tags"),
      showAll: $("show-all").checked
    };
  }
  function writeForm(u) {
    if (u.age !== undefined && u.age !== null) $("age").value = u.age;
    if (u.income !== undefined && u.income !== null) $("income").value = u.income;
    if (u.region) { $("region").value = u.region; fillSigungu(u.region, u.sigungu || ""); }
    if (u.employment) $("employment").value = u.employment;
    if ("housing" in u) $("housing").value = u.housing || "";
    if (u.hhSize) $("hh-size").value = String(Math.min(u.hhSize, 6));
    if ("hhIncome" in u) $("hh-income").value = u.hhIncome ?? "";
    if ("school" in u) $("school").value = u.school || "";
    if ("marriage" in u) $("marriage").value = u.marriage || "";
    if (u.interests) setPicked("interests", u.interests);
    if (u.tags) setPicked("tags", u.tags);
    if ("showAll" in u) $("show-all").checked = Boolean(u.showAll);
    checkIncomeUnit("income");
    checkIncomeUnit("hh-income");
    if (typeof renderMoreNow === "function") renderMoreNow();
  }

  const PAGE_SIZE = 24;
  let shownCount = PAGE_SIZE;
  const reasonCache = new Map();

  function regionLabel(p) {
    if (!p.source) return (p.regions || []).join("·");
    if (p.nationwide) return "전국";
    const names = (p.zips || []).map((z) => window.YbfMatch.sigunguName(z)).filter(Boolean);
    const whole = p.wholeSido || [];
    if (whole.length) return whole.join("·") + (whole.length < (p.regions || []).length ? " 등" : " 전체");
    if (names.length === 1) return `${(p.regions || [])[0] || ""} ${names[0]}`.trim();
    return `${(p.regions || []).join("·")} ${names.slice(0, 2).join("·")}${names.length > 2 ? ` 외 ${names.length - 2}곳` : ""}`.trim();
  }
  function cardHtml(p) {
    const info = matchInfo.get(p.id) || { reasons: [], warns: [] };
    const meta = [p.org, regionLabel(p)].filter(Boolean).join(" · ");
    // 원문에서 그대로 잘라 온 금액 구절. 못 찾으면 줄을 만들지 않아요.
    const amount = window.YbfAmount ? window.YbfAmount.extractAmount(p) : null;
    // 설명 줄: 금액 줄과 겹치는 앞부분은 빼고, 남는 게 없으면 줄을 숨겨요
    const rest = window.YbfAmount ? window.YbfAmount.benefitRest(p.benefit, amount) : shown(p.benefit);
    // AI가 꺼져 있으면 설명을 기다릴 필요가 없어서, 로딩 없이 바로 보여줘요
    if (!browseField && !aiEnabled() && !reasonCache.has(p.id)) reasonCache.set(p.id, fallbackReason(p));
    const reason = reasonCache.get(p.id);
    const fit = info.reasons.slice(0, 4).map((r) => `<li>${esc(r)}</li>`).join("");
    const warn = info.warns.slice(0, 2).map((w) => `<li>${esc(w)}</li>`).join("");
    return `
      <article class="card" data-id="${esc(p.id)}">
        <div class="card-top">
          <div class="badges"><span class="cat ${categoryOf(p).cls}">${categoryOf(p).name}</span>${deadlineBadge(p.deadline)}</div>
          <h3>${esc(nameOf(p))}</h3>
          ${meta ? `<p class="card-meta">${esc(meta)}</p>` : ""}
        </div>
        ${amount ? `<p class="amount">${esc(amount)}</p>` : ""}
        ${rest ? `<p class="benefit">${esc(rest)}</p>` : ""}
        ${browseField ? "" : `<div class="why">
          <div class="why-title">왜 나에게 맞을까요?</div>
          ${fit ? `<ul class="fit">${fit}</ul>` : ""}
          ${reason === "" ? "" : `<div class="why-text${reason ? "" : " loading"}">${reason ? esc(reason) : "AI가 분석 중..."}</div>`}
          ${warn ? `<ul class="warn">${warn}</ul>` : ""}
        </div>`}
        <div class="actions">
          <a class="link-btn" href="${esc(p.url)}" target="_blank" rel="noopener">신청 페이지</a>
          ${saveButton(p.id)}
        </div>
        <div class="card-foot">
          ${p.detailUrl && p.detailUrl !== p.url ? `<a class="detail-link" href="${esc(p.detailUrl)}" target="_blank" rel="noopener">온통청년 상세 →</a>` : "<span></span>"}
          <button type="button" class="ask-open">💬 ${aiEnabled() ? "AI에게 " : ""}물어보기</button>
        </div>
      </article>`;
  }
  function filteredMatches() {
    return currentFilter === "전체" ? currentMatches : currentMatches.filter((p) => categoryOf(p).name === currentFilter);
  }
  // ---------- 결과 요약: "도윤님에게 맞는 혜택 39개" (직접 입력이면 "나에게") ----------
  const reduceMotion = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function summaryHtml(n) {
    const active = document.querySelector(".persona-btn.active");
    const persona = active ? PERSONAS[active.dataset.i] : null;
    const who = persona ? `${esc(persona.name)}님에게` : "나에게";
    return `<div class="summary-row"><div>
        <p class="summary-title">${who} <span class="nobr">맞는 혜택 <span class="count-num" aria-hidden="true">${n.toLocaleString()}</span><span class="sr-only">${n.toLocaleString()}</span>개</span></p>
        <p class="summary-sub">전체 ${policies.length.toLocaleString()}개 중 자격이 맞는 정책만 보여줘요${hiddenCount ? ` · <span class="nobr">참여형 정책 ${hiddenCount.toLocaleString()}개는 숨김 <button type="button" class="text-btn" id="show-hidden">보기</button></span>` : ""}</p>
        <p class="summary-source">${dataLabel ? esc(dataLabel) + " · " : ""}자격은 참고용이에요. 세부 요건은 신청 페이지에서 꼭 확인해 주세요.</p></div>
      <button type="button" class="share-btn" id="share-btn">🔗 결과 공유</button></div>`;
  }
  // 숫자: 처음 뜰 때 한 번만 전체 수 → 결과 수로 0.6초 줄어들고, 끝나면 라임 형광펜
  function startCount(n) {
    const el = document.querySelector("#summary .count-num");
    if (!el) return;
    const key = shareUrl() + "|" + n;
    const done = () => { el.textContent = n.toLocaleString(); el.classList.add("lime-hl"); };
    if (key === lastCountKey || reduceMotion() || !("IntersectionObserver" in window)) { lastCountKey = key; done(); return; }
    lastCountKey = key;
    const from = policies.length;
    el.textContent = from.toLocaleString();
    const run = () => {
      const t0 = performance.now(), dur = 600;
      const step = (now) => {
        if (!el.isConnected) return;
        const t = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - t, 3); // ease-out
        el.textContent = Math.round(from + (n - from) * e).toLocaleString();
        if (t < 1) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    };
    // 화면에 보일 때 시작해요 (결과로 스크롤되는 동안 끝나버리지 않게)
    // 2.5초 안에 보이지 않으면 움직이지 않고 바로 결과 수를 보여줘요
    const fallback = setTimeout(() => { io.disconnect(); done(); }, 2500);
    const io = new IntersectionObserver((entries) => {
      if (entries.some((x) => x.isIntersecting)) { io.disconnect(); clearTimeout(fallback); run(); }
    }, { threshold: 1 });
    io.observe(el);
  }
  function browseSummaryHtml(n) {
    return `<div class="summary-row"><div>
        <p class="summary-title">${esc(FIELD_NAMES[browseField] || browseField)} 정책 <span class="nobr"><span class="count-num lime-hl">${n.toLocaleString()}</span>개</span></p>
        <p class="summary-sub">지금 신청할 수 있는 정책을 마감일이 가까운 순서로 모았어요. <span class="nobr">나이·동네를 넣으면 <button type="button" class="text-btn" id="browse-to-find">나에게 맞는 것만</button> 골라드려요</span></p>
        <p class="summary-source">${dataLabel ? esc(dataLabel) + " · " : ""}자격은 참고용이에요. 세부 요건은 신청 페이지에서 꼭 확인해 주세요.</p></div></div>`;
  }
  function renderResults() {
    const list = currentMatches;
    currentFilter = "전체";
    shownCount = PAGE_SIZE;
    $("result-area").hidden = false;
    if (browseField) {
      $("summary").innerHTML = browseSummaryHtml(list.length);
      renderFilters();
      renderCards();
      return;
    }
    $("summary").innerHTML = list.length
      ? summaryHtml(list.length)
      : `조건에 맞는 혜택을 찾지 못했어요<br><span class="empty">필요한 분야를 더 고르거나, 학력·혼인 같은 조건을 확인해 주세요.${hiddenCount ? ` 참여형 정책 ${hiddenCount}개는 숨겨져 있어요. <button type="button" class="text-btn" id="show-hidden">보기</button>` : ""}</span>`;
    if (list.length) startCount(list.length);
    renderFilters();
    renderCards();
  }
  function renderCards() {
    const all = filteredMatches();
    const list = all.slice(0, shownCount);
    $("results").innerHTML = list.map(cardHtml).join("");
    const rest = all.length - list.length;
    $("more").hidden = rest <= 0;
    $("more").textContent = `더 보기 (${rest.toLocaleString()}개 남음)`;
    loadReasons(list);
  }
  $("more").addEventListener("click", () => { shownCount += PAGE_SIZE; renderCards(); });

  function setReason(id, text) {
    reasonCache.set(id, text);
    const card = document.querySelector(`.card[data-id="${CSS.escape(id)}"]`);
    if (!card) return;
    const el = card.querySelector(".why-text");
    if (!el) return;
    if (!text) { el.remove(); return; }
    el.textContent = text;
    el.classList.remove("loading");
  }

  // AI 설명을 못 받았을 때: 입력값으로 맞는 조건을 문장으로 만들어요 (어떤 페르소나든 정확하게 나와요)
  function fallbackReason(p) {
    const info = matchInfo.get(p.id);
    if (!currentUser || !info) return DEFAULT_REASON;
    if (!info.reasons.length) return "나이·지역 제한이 없는 정책이라 누구나 신청을 검토할 수 있어요.";
    // 맞는 조건은 위 체크 목록이 이미 보여줘요. 같은 문장을 카드마다 반복하지 않아요.
    return "";
  }

  async function loadReasons(list) {
    if (browseField) return;
    const todo = list.filter((p) => !reasonCache.has(p.id)).slice(0, 20);
    const fallback = () => todo.forEach((p) => setReason(p.id, fallbackReason(p)));
    if (!todo.length) return;
    if (!aiEnabled()) return fallback();
    try {
      const data = await postApi({ mode: "explain", user: currentUser, policyIds: todo.map((p) => p.id) });
      const byId = {};
      (data.results || []).forEach((r) => { byId[r.id] = r.reason; });
      todo.forEach((p) => setReason(p.id, byId[p.id] || fallbackReason(p)));
    } catch (err) {
      console.error(err);
      fallback();
    }
  }

  // AI 없이 답할 때: 정책 정보에서 질문과 관련된 문장을 골라 답해요.
  function localAnswer(policy, question) {
    const sentences = String(policy.detail || "").split(/(?<=[.!?다요])\s+/).map((x) => x.trim()).filter(Boolean);
    const pick = (re) => sentences.filter((x) => re.test(x));
    const tail = " 정확한 내용은 신청 페이지에서 확인해 주세요.";
    // 온통청년 데이터는 서류·기간이 항목으로 따로 있어요
    if (policy.source && /언제|마감|기간|기한|시기|까지/.test(question)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(policy.deadline || "")) return `신청 기간은 ${policy.applyStart ? policy.applyStart + " ~ " : ""}${policy.deadline}이에요.` + tail;
      if (policy.deadline === "상시") return "상시로 신청할 수 있는 정책이에요. 다만 예산이 소진되면 일찍 끝날 수 있어요." + tail;
    }
    if (policy.source && /필요|서류|준비|제출|증빙|뭐가/.test(question)) {
      return policy.docs
        ? `준비할 서류는 ${policy.docs}예요.` + tail
        : "온통청년에 등록된 제출 서류 정보가 없어요. 신청 페이지나 '온통청년에서 자세히 보기'에서 확인해 주세요.";
    }
    if (/언제|마감|기간|기한|시기|까지/.test(question)) {
      const when = /^\d{4}-\d{2}-\d{2}$/.test(policy.deadline || "") ? `신청 마감일은 ${policy.deadline}이에요.` : `신청 시기는 '${policy.deadline || "공고 확인"}'이에요.`;
      const extra = (pick(/시기|기간|매년|분기|상시|마감/)[0] || pick(/모집|공고/)[0] || "");
      return [when, extra].filter(Boolean).join(" ") + tail;
    }
    if (/필요|서류|준비|제출|증빙|뭐가/.test(question)) {
      const docs = pick(/서류|증빙|계약서|제출|등본|확인서|신분증|준비/);
      if (docs.length) return docs.slice(0, 2).join(" ") + tail;
    }
    if (/어디|방법|어떻게|신청/.test(question)) {
      const how = pick(/신청|접수|온라인|방문|포털|사이트|앱/);
      if (how.length) return how.slice(0, 2).join(" ") + tail;
    }
    if (/얼마|금액|혜택|지원/.test(question)) return `${shown(policy.benefit)}.` + tail;
    return (sentences.slice(0, 2).join(" ") || shown(policy.benefit)) + tail;
  }

  // ===== AI 대화창 (모달) =====
  const chatLogs = new Map(); // 정책별 대화 기록
  let chatPolicyId = null;
  function chatLog(id) {
    if (!chatLogs.has(id)) { const d = document.createElement("div"); d.className = "bubbles"; chatLogs.set(id, d); }
    return chatLogs.get(id);
  }
  function openChat(id) {
    const policy = currentMatches.find((p) => p.id === id);
    if (!policy) return;
    chatPolicyId = id;
    $("chat-kicker").textContent = aiEnabled() ? "AI에게 더 물어보기" : "이 정책 더 물어보기";
    $("chat-title").textContent = nameOf(policy);
    $("chat-benefit").textContent = shown(policy.benefit);
    const log = chatLog(id);
    if (!log.children.length) log.innerHTML = `<div class="a">안녕하세요! '${esc(nameOf(policy))}'에 대해 궁금한 걸 물어보세요.</div>`;
    $("chat-body").replaceChildren(log);
    $("chat-modal").hidden = false;
    document.body.style.overflow = "hidden";
    setTimeout(() => $("chat-input").focus(), 50);
  }
  function closeChat() {
    $("chat-modal").hidden = true;
    document.body.style.overflow = "";
    chatPolicyId = null;
  }
  function sendChat(text) {
    if (!chatPolicyId) return;
    ask(chatPolicyId, text);
    $("chat-input").value = "";
  }

  async function ask(policyId, question) {
    question = question.trim();
    if (!question) return;
    const policy = currentMatches.find((p) => p.id === policyId);
    const bubbles = chatLog(policyId);
    bubbles.insertAdjacentHTML("beforeend", `<div class="q">${esc(question)}</div>`);
    const answer = document.createElement("div");
    answer.className = "a";
    answer.classList.add("typing");
    answer.innerHTML = `<span></span><span></span><span></span><em>${aiEnabled() ? "AI가 답변 작성 중" : "정책 정보 찾는 중"}</em>`;
    const done = (text) => { answer.classList.remove("typing"); answer.textContent = text; $("chat-body").scrollTop = $("chat-body").scrollHeight; };
    bubbles.appendChild(answer);
    const scrollDown = () => { $("chat-body").scrollTop = $("chat-body").scrollHeight; };
    scrollDown();

    if (!aiEnabled() || !currentUser) {
      done(localAnswer(policy, question));
      return;
    }
    try {
      const data = await postApi({ mode: "ask", user: currentUser, policyId, question });
      done(data.answer || localAnswer(policy, question));
    } catch (err) {
      console.error(err);
      done(localAnswer(policy, question));
    }
  }

  // ===== 분류 필터 =====
  let currentFilter = "전체";
  function renderFilters() {
    const counts = {};
    currentMatches.forEach((p) => { const c = categoryOf(p).name; counts[c] = (counts[c] || 0) + 1; });
    const order = currentMatches.some((p) => p.category) ? Object.keys(LIVE_CATS) : [...CATEGORIES.map((c) => c.name), "기타"];
    const names = ["전체", ...order].filter((n) => n === "전체" || counts[n]);
    $("filters").innerHTML = currentMatches.length > 1
      ? names.map((n) => `<button type="button" class="filter-chip${n === currentFilter ? " on" : ""}" data-cat="${esc(n)}" aria-pressed="${n === currentFilter}">${esc(n)} <b>${n === "전체" ? currentMatches.length : counts[n]}</b></button>`).join("")
      : "";
  }
  function applyFilter(name) {
    currentFilter = name;
    shownCount = PAGE_SIZE;
    renderFilters();
    renderCards();
  }
  $("filters").addEventListener("click", (e) => {
    const chip = e.target.closest(".filter-chip");
    if (chip) applyFilter(chip.dataset.cat);
  });

  // ===== 관심 정책 저장 (이 브라우저에 저장) =====
  function loadSaved() {
    try { const v = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function storeSaved(ids) {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(ids)); return true; } catch (e) { return false; }
  }
  function saveButton(id) {
    const on = loadSaved().includes(id);
    return `<button type="button" class="save-btn${on ? " on" : ""}" aria-pressed="${on}">${on ? "★ 관심 정책" : "☆ 관심 저장"}</button>`;
  }
  function renderSavedCount() {
    $("saved-count").textContent = loadSaved().filter((id) => policies.some((p) => p.id === id) || !policies.length).length;
  }
  function toggleSaved(id) {
    const ids = loadSaved();
    const on = ids.includes(id);
    const next = on ? ids.filter((x) => x !== id) : [...ids, id];
    if (!storeSaved(next)) { toast("이 브라우저에서는 저장할 수 없어요"); return; }
    document.querySelectorAll(`.card[data-id="${CSS.escape(id)}"] .save-btn`).forEach((b) => { b.outerHTML = saveButton(id); });
    renderSavedCount();
    if (!$("saved-modal").hidden) renderSavedList();
    toast(on ? "관심 정책에서 뺐어요" : "관심 정책에 저장했어요");
  }
  function renderSavedList() {
    const list = loadSaved().map((id) => policies.find((p) => p.id === id)).filter(Boolean);
    $("saved-list").innerHTML = list.length
      ? list.map((p) => `<li class="saved-item" data-id="${esc(p.id)}">
          <div><span class="cat ${categoryOf(p).cls}">${categoryOf(p).name}</span><b>${esc(nameOf(p))}</b><p>${esc(shown(p.benefit))}</p></div>
          <div class="saved-actions"><a class="link-btn" href="${esc(p.url)}" target="_blank" rel="noopener">신청 페이지</a>
          <button type="button" class="saved-remove">삭제</button></div></li>`).join("")
      : `<li class="saved-empty">아직 저장한 정책이 없어요. 결과 카드의 ☆ 관심 저장을 눌러 보세요.</li>`;
  }
  function openSaved() {
    renderSavedList();
    $("saved-modal").hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeSaved() {
    $("saved-modal").hidden = true;
    document.body.style.overflow = "";
  }
  $("saved-open").addEventListener("click", openSaved);
  $("saved-modal").addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) closeSaved();
    const rm = e.target.closest(".saved-remove");
    if (rm) toggleSaved(rm.closest(".saved-item").dataset.id);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("saved-modal").hidden) closeSaved(); });

  // ===== 결과 공유 링크 (조건만 주소에 담아요) =====
  // 조건을 주소에 담아요 (짧은 이름 → 폼 값)
  const SHARE = { age: "age", region: "region", gu: "sigungu", income: "income", job: "employment", house: "housing", hh: "hhSize", hhi: "hhIncome", school: "school", mar: "marriage", need: "interests", tag: "tags", all: "showAll" };
  function shareUrl() {
    const url = new URL(location.href);
    const q = new URLSearchParams();
    Object.entries(SHARE).forEach(([k, f]) => {
      const v = currentUser[f];
      if (v === null || v === undefined || v === "" || v === false || (Array.isArray(v) && !v.length)) return;
      q.set(k, Array.isArray(v) ? v.join(",") : v === true ? "1" : String(v));
    });
    url.search = q.toString();
    url.hash = "";
    return url.toString();
  }
  async function copyShareLink() {
    const link = shareUrl();
    history.replaceState(null, "", link);
    try {
      await navigator.clipboard.writeText(link);
      toast("결과 링크를 복사했어요");
    } catch (e) {
      toast("주소창의 링크를 복사해서 공유하세요");
    }
  }
  $("summary").addEventListener("click", (e) => { if (e.target.closest("#share-btn")) copyShareLink(); });
  function applyUrlConditions() {
    const q = new URLSearchParams(location.search);
    if (!q.has("age") || !q.has("region")) return false;
    const age = parseInt(q.get("age"), 10), income = q.has("income") ? parseInt(q.get("income"), 10) : null;
    if (!Number.isInteger(age) || (income !== null && (!Number.isInteger(income) || income < 0))) return false;
    const inSelect = (id, v) => [...$(id).options].some((o) => o.value === v);
    const u = { age, income, region: q.get("region"), sigungu: q.get("gu") || "", employment: q.get("job") || "", housing: q.get("house") || "",
      hhSize: parseInt(q.get("hh"), 10) || 1, hhIncome: q.has("hhi") ? parseInt(q.get("hhi"), 10) : null,
      school: q.get("school") || "", marriage: q.get("mar") || "",
      interests: (q.get("need") || "").split(",").filter(Boolean), tags: (q.get("tag") || "").split(",").filter(Boolean), showAll: q.get("all") === "1" };
    if (!inSelect("region", u.region) || !inSelect("employment", u.employment) || !inSelect("housing", u.housing)) return false;
    writeForm(u);
    search();
    return true;
  }

  // 데이터 갱신이 하루 이틀 늦어져도, 오늘(한국 시간) 기준으로 마감이 지난 정책은 빼요
  const isDated = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");
  function openPolicies() {
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    return policies.filter((p) => !isDated(p.deadline) || p.deadline >= today);
  }
  // ===== 필수 칸: 비어 있으면 그 칸 바로 아래에 안내를 띄우고 그 칸으로 이동해요 =====
  const REQUIRED = [
    ["age", "나이를 입력해 주세요", (u) => u.age === null || Number.isNaN(u.age)],
    ["region", "시·도를 골라 주세요", (u) => !u.region],
    ["employment", "하는 일을 골라 주세요", (u) => !u.employment]
  ];
  function setFieldError(id, msg) {
    const field = $(id);
    let err = $(id + "-error");
    if (!msg) {
      field.removeAttribute("aria-invalid");
      field.removeAttribute("aria-describedby");
      if (err) err.remove();
      return;
    }
    if (!err) {
      err = document.createElement("p");
      err.className = "field-error";
      err.id = id + "-error";
      field.insertAdjacentElement("afterend", err);
    }
    err.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-alert"/></svg>${esc(msg)}`;
    field.setAttribute("aria-invalid", "true");
    field.setAttribute("aria-describedby", err.id);
  }
  REQUIRED.forEach(([id]) => ["input", "change"].forEach((ev) => $(id).addEventListener(ev, () => {
    if ($(id).value.trim() !== "") setFieldError(id, "");
  })));
  function checkRequired(u) {
    const bad = REQUIRED.filter(([id, msg, isBad]) => { const b = isBad(u); setFieldError(id, b ? msg : ""); return b; });
    if (!bad.length) return true;
    showTab("pick");
    const first = $(bad[0][0]);
    first.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "center" });
    first.focus({ preventScroll: true });
    return false;
  }
  function search() {
    const u = readForm();
    if (!checkRequired(u)) return false;
    if (Number.isNaN(u.income)) u.income = null;
    if (Number.isNaN(u.hhIncome)) u.hhIncome = null;
    browseField = null;
    currentUser = u;
    const { list, hidden } = window.YbfMatch.findMatches(u, openPolicies());
    currentMatches = list.map((x) => x.p);
    matchInfo = new Map(list.map((x) => [x.p.id, x.r]));
    hiddenCount = hidden;
    reasonCache.clear();
    try { history.replaceState(null, "", shareUrl()); } catch (e) { /* file:// 등에서는 무시 */ }
    renderResults();
    $("result-area").scrollIntoView({ behavior: "smooth", block: "start" });
    return true;
  }
  $("summary").addEventListener("click", (e) => {
    if (e.target.closest("#show-hidden")) { $("show-all").checked = true; search(); }
    if (e.target.closest("#browse-to-find")) goFind();
  });

  // ===== 분야 타일: 나이를 넣었으면 그 분야로 맞춤 검색, 아니면 그 분야 정책을 모아 보여줘요 =====
  function browse(field) {
    if ($("age").value.trim() !== "") {
      setPicked("interests", [field]);
      document.querySelectorAll(".persona-btn").forEach((b) => b.classList.remove("active"));
      if (search()) toast(`관심 분야를 '${FIELD_NAMES[field]}' 하나로 바꿔서 찾았어요`);
      return;
    }
    browseField = field;
    currentUser = null;
    const list = openPolicies().filter((p) => p.interest === field && p.personal !== false);
    list.sort((a, b) => (isDated(a.deadline) ? a.deadline : "9999").localeCompare(isDated(b.deadline) ? b.deadline : "9999"));
    currentMatches = list;
    matchInfo = new Map();
    hiddenCount = 0;
    reasonCache.clear();
    try { history.replaceState(null, "", location.pathname); } catch (e) { /* file:// 등 */ }
    renderResults();
    $("result-area").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  $("field-tiles").addEventListener("click", (e) => {
    const t = e.target.closest(".tile[data-field]");
    if (t) browse(t.dataset.field);
  });
  function renderFieldCounts() {
    const counts = {};
    openPolicies().forEach((p) => { if (p.personal !== false) counts[p.interest] = (counts[p.interest] || 0) + 1; });
    document.querySelectorAll("[data-count]").forEach((el) => { el.textContent = `정책 ${(counts[el.dataset.count] || 0).toLocaleString()}개`; });
  }

  // ===== 마감 임박 혜택: 실제 마감일이 가까운 순서로 4개 =====
  function renderSoon() {
    const list = openPolicies().filter((p) => p.personal !== false && isDated(p.deadline))
      .sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 4);
    $("soon").hidden = !list.length;
    $("soon-list").innerHTML = list.map((p) => {
      const meta = [p.org, regionLabel(p)].filter(Boolean).join(" · ");
      const field = FIELD_NAMES[p.interest] || categoryOf(p).name;
      return `<a class="soon-card" href="${esc(p.url)}" target="_blank" rel="noopener">
          <span class="soon-top">${deadlineBadge(p.deadline)}<span class="cat">${esc(field)}</span></span>
          <b class="soon-name">${esc(nameOf(p))}</b>
          ${meta ? `<span class="soon-meta">${esc(meta)}</span>` : ""}
          <span class="soon-foot"><span><svg class="ic" aria-hidden="true"><use href="#i-clock"/></svg>${p.deadline.replace(/-/g, ".")} 마감</span><span class="soon-go">신청 페이지<svg class="ic" aria-hidden="true"><use href="#i-arrow"/></svg></span></span>
        </a>`;
    }).join("");
  }

  // ===== 조건 카드: 탭 [조건 고르기 | 한 문장으로] =====
  const TABS = { pick: ["tab-pick", "panel-pick"], smart: ["tab-smart", "panel-smart"] };
  function showTab(name, focus) {
    Object.entries(TABS).forEach(([k, [tab, panel]]) => {
      const on = k === name;
      $(tab).setAttribute("aria-selected", on);
      $(tab).tabIndex = on ? 0 : -1;
      $(panel).hidden = !on;
    });
    if (focus) $(TABS[name][0]).focus();
  }
  $("tab-pick").addEventListener("click", () => showTab("pick"));
  $("tab-smart").addEventListener("click", () => { showTab("smart"); $("smart-input").focus(); });
  document.querySelector(".tabs").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    showTab($("tab-pick").getAttribute("aria-selected") === "true" ? "smart" : "pick", true);
  });
  function goFind() {
    showTab("pick");
    $("find").scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
    $("age").focus({ preventScroll: true });
  }
  // 빠른 칩: 누르면 관심 분야에 그 분야를 넣어요
  document.querySelector(".quick").addEventListener("click", (e) => {
    const c = e.target.closest(".quick-chip");
    if (!c) return;
    const v = c.dataset.interest;
    const now = picked("interests");
    if (!now.includes(v)) setPicked("interests", [...now, v]);
    document.querySelectorAll(".persona-btn").forEach((b) => b.classList.remove("active"));
    showTab("pick");
    toast(`관심 분야에 '${FIELD_NAMES[v]}' 분야를 넣었어요`);
  });
  // 메뉴·띠 배너: 연봉 계산기는 '조건 더 넣기' 안에 있어요
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-nav]");
    if (!a) return;
    e.preventDefault();
    if (a.dataset.nav === "find") { goFind(); return; }
    showTab("pick");
    $("more-cond").open = true;
    $("calc").scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "center" });
    $("calc-amount").focus({ preventScroll: true });
  });
  // '조건 더 넣기'가 접혀 있어도 지금 어떤 값으로 찾는지 보여줘요
  function renderMoreNow() {
    const hs = $("housing").selectedOptions[0];
    const parts = [hs && hs.value ? hs.textContent : "사는 집 선택 안 함", $("hh-size").value === "1" ? "혼자 살아요" : `가구 ${$("hh-size").selectedOptions[0].textContent}`,
      $("income").value.trim() === "" ? "연소득 미입력" : `연소득 ${Number($("income").value).toLocaleString()}만 원`];
    const extra = picked("tags").length + ["school", "marriage"].filter((id) => $(id).value).length + ($("hh-income").value.trim() ? 1 : 0);
    $("more-now").textContent = parts.filter(Boolean).join(" · ") + (extra ? ` · 외 ${extra}개` : "");
  }
  ["input", "change"].forEach((ev) => $("form").addEventListener(ev, renderMoreNow));
  $("tags").addEventListener("click", () => setTimeout(renderMoreNow));

  $("form").addEventListener("submit", (e) => { e.preventDefault(); search(); });
  $("form").addEventListener("change", () => {
    document.querySelectorAll(".persona-btn").forEach((b) => b.classList.remove("active"));
  });

  // ===== 한 문장으로 검색 =====
  // AI가 실패하거나 연결되지 않았으면 간단한 규칙으로 뽑아요.
  function localParse(text) {
    const t = text.replace(/\s+/g, " ");
    const user = { age: null, region: null, income: null, employment: null, housing: null };

    const age = t.match(/(\d{2})\s*(살|세)/);
    if (age) user.age = parseInt(age[1], 10);

    if (/서울/.test(t)) user.region = "서울";
    else if (/경기|수원|성남|용인|고양|부천|안양|화성|분당|일산/.test(t)) user.region = "경기";
    else if (/인천/.test(t)) user.region = "인천";
    else if (/부산/.test(t)) user.region = "부산";
    else {
      const r = ["대구", "광주", "대전", "울산", "세종", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"].find((n) => t.includes(n));
      if (r) user.region = r;
      else if (/지방/.test(t)) user.region = "기타";
    }

    // 연소득(만 원/연) 해석은 income.js에서 해요
    user.income = window.YbfIncome.parseIncome(t);

    if (/창업/.test(t)) user.employment = "창업준비";
    else if (/프리랜서/.test(t)) user.employment = "프리랜서";
    else if (/자영업|가게\s*(를|을)?\s*(운영|하)|사장/.test(t)) user.employment = "자영업";
    else if (/취준|취업\s*준비|구직|백수|무직|일\s*(?:을|자리)?\s*(?:구하|찾)/.test(t)) user.employment = "구직";
    else if (/대학|학생|휴학|대학원/.test(t)) user.employment = "학생";
    else if (/직장|회사|재직|근무|일하|알바|사회\s*초년|사원|다니/.test(t)) user.employment = "재직";

    if (/월세/.test(t)) user.housing = "월세";
    else if (/전세/.test(t)) user.housing = "전세";
    else if (/부모|본가|엄마|아빠/.test(t)) user.housing = "부모님집";
    else if (/자가|내\s*집|집\s*(?:이|을)?\s*(?:있|샀)/.test(t)) user.housing = "자가";

    if (user.income === null && user.employment && user.employment !== "재직") user.income = 0;
    // 시·군·구 이름이 있으면 찾아요 (예: 마포구, 수원시 영통구)
    if (REGIONS) {
      for (const [sido, list] of Object.entries(REGIONS.sigungu)) {
        if (user.region && user.region !== sido) continue;
        const hit = list.find(([, n]) => { const last = n.split(" ").pop(); return last.length >= 2 && t.includes(last) && !/^(중구|동구|서구|남구|북구)$/.test(last) || t.includes(n); });
        if (hit) { user.region = sido; user.sigungu = hit[0]; break; }
      }
    }
    if (/대학원/.test(t)) user.school = "대학원";
    else if (/대학생|대학\s*(다니|재학)|휴학/.test(t)) user.school = "대학 재학";
    else if (/고등학생|고3/.test(t)) user.school = "고등학생";
    if (/기혼|결혼했|신혼|남편|아내|와이프/.test(t)) user.marriage = "기혼";
    else if (/미혼|싱글|솔로/.test(t)) user.marriage = "미혼";
    return user;
  }

  const FIELD_LABELS = { age: "나이", region: "지역", income: "연소득", employment: "취업 상태", housing: "주거 형태" };

  async function smartSearch() {
    const text = $("smart-input").value.trim();
    if (!text) { toast("상황을 한 문장으로 입력해 주세요"); return; }
    const btn = $("smart-btn");
    btn.disabled = true;
    btn.classList.add("busy");
    btn.textContent = aiEnabled() ? "AI 분석 중" : "분석 중";
    $("smart-result").textContent = "";

    let parsed = null;
    let byAI = false;
    if (aiEnabled()) {
      try {
        const data = await postApi({ mode: "parse", text });
        if (data && data.user && typeof data.user === "object" && Object.values(data.user).some((v) => v !== null)) {
          const u = data.user;
          const opts = (id) => [...$(id).options].map((o) => o.value).filter(Boolean);
          const ok = { region: opts("region"), employment: opts("employment"), housing: opts("housing") };
          parsed = {
            age: Number.isInteger(u.age) && u.age > 0 ? u.age : null,
            income: typeof u.income === "number" && u.income >= 0 ? Math.round(u.income) : null,
            region: ok.region.includes(u.region) ? u.region : null,
            employment: ok.employment.includes(u.employment) ? u.employment : null,
            housing: ok.housing.includes(u.housing) ? u.housing : null
          };
          byAI = true;
        }
      } catch (err) { console.error(err); }
    }
    const local = localParse(text);
    if (!parsed) parsed = local;
    else Object.keys(local).forEach((k) => { if (parsed[k] === null || parsed[k] === undefined) parsed[k] = local[k]; });

    btn.disabled = false;
    btn.classList.remove("busy");
    btn.textContent = "찾기";
    document.querySelectorAll(".persona-btn").forEach((b) => b.classList.remove("active"));

    if (parsed.age !== null) $("age").value = parsed.age;
    if (parsed.region && [...$("region").options].some((o) => o.value === parsed.region)) { $("region").value = parsed.region; fillSigungu(parsed.region, local.sigungu || ""); }
    if (local.school) $("school").value = local.school;
    if (local.marriage) $("marriage").value = local.marriage;
    if (parsed.income !== null) $("income").value = parsed.income;
    if (parsed.employment !== null) $("employment").value = parsed.employment;
    if (parsed.housing !== null) $("housing").value = parsed.housing;

    const missing = Object.keys(FIELD_LABELS).filter((k) => parsed[k] === null || parsed[k] === undefined);
    const known = [
      parsed.age !== null ? parsed.age + "세" : null,
      parsed.region ? parsed.region + (local.sigungu ? " " + window.YbfMatch.sigunguName(local.sigungu) : "") : null,
      parsed.income !== null ? "연 " + Number(parsed.income).toLocaleString() + "만 원" : null,
      parsed.employment,
      parsed.housing
    ].filter((v) => v !== null && v !== undefined);
    $("smart-result").textContent = (byAI ? "AI가 이렇게 이해했어요: " : "이렇게 이해했어요: ") + (known.join(" · ") || "조건을 찾지 못했어요");

    renderMoreNow();
    REQUIRED.forEach(([id]) => { if ($(id).value.trim() !== "") setFieldError(id, ""); });
    // 나이·시·도·하는 일 중 문장에서 못 찾은 칸은 조건 고르기에서 그 칸 아래에 안내해요
    if (!search()) toast("문장에서 찾지 못한 조건이 있어요. 표시된 칸을 채워 주세요");
  }

  // ===== 연봉 계산기 =====
  const WEEKS_PER_YEAR = 52;
  $("calc-type").addEventListener("change", () => {
    $("calc-work").hidden = $("calc-type").value !== "hour";
    $("calc-amount").placeholder = { hour: "시급 (원) 예: 10320", month: "월급 (원) 예: 2500000", year: "연봉 (원) 예: 30000000" }[$("calc-type").value];
  });
  $("calc-type").dispatchEvent(new Event("change"));
  // 소득·가구소득 칸: 100,000 이상이면 원 단위로 쓴 것 같아서 만 원으로 바꿀지 물어봐요
  function checkIncomeUnit(id) {
    const hint = $(id + "-hint");
    const key = String($(id).value);
    const fix = window.YbfIncome.suggestIncomeFix(key);
    // 값이 없거나 정상이면, 또는 이 값을 '그대로 두기'로 했으면 숨겨요
    if (fix === null || hint.dataset.keep === key) { hint.hidden = true; hint.innerHTML = ""; delete hint.dataset.for; return; }
    // 같은 값이면 다시 그리지 않아요 (칸을 벗어나며 '바꾸기'를 누르는 순간 버튼이 바뀌어 클릭이 사라지지 않게)
    if (hint.dataset.for === key && !hint.hidden) return;
    hint.dataset.for = key;
    const fmt = window.YbfIncome.formatMan;
    hint.innerHTML = `${fmt(Number(key))}으로 읽혀요. 원 단위로 쓰셨다면 <b>${fmt(fix)}</b>으로 바꿀까요? <button type="button" class="unit-fix" data-target="${id}" data-value="${fix}">바꾸기</button> <button type="button" class="text-btn unit-keep" data-target="${id}">그대로 두기</button>`;
    hint.hidden = false;
  }
  ["income", "hh-income"].forEach((id) => {
    $(id).addEventListener("input", () => checkIncomeUnit(id));
    $(id).addEventListener("change", () => checkIncomeUnit(id));
  });
  document.addEventListener("click", (e) => {
    const keep = e.target.closest(".unit-keep[data-target]");
    if (keep) {
      const hint = $(keep.dataset.target + "-hint");
      hint.dataset.keep = String($(keep.dataset.target).value);
      checkIncomeUnit(keep.dataset.target);
      $(keep.dataset.target).focus();
      return;
    }
    const btn = e.target.closest(".unit-fix[data-target]");
    if (!btn) return;
    const input = $(btn.dataset.target);
    input.value = btn.dataset.value;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.focus();
  });

  function calcIncome(confirmed) {
    const won = Number($("calc-amount").value);
    if (!won || won < 0) { toast("금액을 원 단위로 입력해 주세요"); $("calc-amount").focus(); return; }
    const type = $("calc-type").value;
    // 월급이 10,000원 미만이면 만 원으로 쓴 것 같아서, 넣기 전에 원으로 바꿀지 물어봐요
    const monthWon = type === "month" && confirmed !== true ? window.YbfIncome.suggestMonthlyWon(won) : null;
    if (monthWon !== null) {
      $("calc-result").innerHTML = `<span class="unit-ask" role="status">월급 ${won.toLocaleString()}원은 너무 적어요. 만 원으로 쓰셨다면 <b>${monthWon.toLocaleString()}원</b>(${won.toLocaleString()}만 원)으로 바꿀까요? <button type="button" class="unit-fix calc-fix" data-value="${monthWon}">바꾸기</button> <button type="button" class="text-btn calc-keep">${won.toLocaleString()}원 그대로</button></span>`;
      return;
    }
    let days = 0, hours = 0;
    if (type === "hour") {
      days = Number($("calc-days").value);
      hours = Number($("calc-hours").value);
      if (!days || days < 1 || days > 7) { toast("주 근무 일수를 1~7일로 입력해 주세요"); $("calc-days").focus(); return; }
      if (!hours || hours <= 0 || hours > 24) { toast("하루 근무 시간을 입력해 주세요"); $("calc-hours").focus(); return; }
    }
    const yearWon = type === "hour" ? won * hours * days * WEEKS_PER_YEAR : type === "month" ? won * 12 : won;
    const man = Math.round(yearWon / 10000);
    $("income").value = man;
    checkIncomeUnit("income");
    document.querySelectorAll(".persona-btn").forEach((b) => b.classList.remove("active"));
    const how = type === "hour" ? `시급 ${won.toLocaleString()}원 × 하루 ${hours}시간 × 주 ${days}일 × 52주` : type === "month" ? `월급 ${won.toLocaleString()}원 × 12개월` : `연봉 ${won.toLocaleString()}원`;
    $("calc-result").textContent = `연 ${man.toLocaleString()}만 원 (${how}) → 연소득 칸에 넣었어요`;
    renderMoreNow();
    toast("연소득에 입력했어요. 나머지 조건을 확인하고 검색하세요");
  }
  $("calc-btn").addEventListener("click", () => calcIncome());
  $("calc-result").addEventListener("click", (e) => {
    const fix = e.target.closest(".calc-fix");
    if (fix) { e.stopPropagation(); $("calc-amount").value = fix.dataset.value; calcIncome(true); return; }
    if (e.target.closest(".calc-keep")) calcIncome(true);
  });
  ["calc-amount", "calc-days", "calc-hours"].forEach((id) =>
    $(id).addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); calcIncome(); } }));

  $("smart-btn").addEventListener("click", smartSearch);
  $("smart-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); smartSearch(); }
  });

  $("results").addEventListener("click", (e) => {
    const card = e.target.closest(".card");
    if (!card) return;
    if (e.target.closest(".save-btn")) toggleSaved(card.dataset.id);
    if (e.target.closest(".ask-open")) openChat(card.dataset.id);
  });

  $("chat-chips").innerHTML = EXAMPLE_QUESTIONS.map((q) => `<button type="button" class="chip">${esc(q)}</button>`).join("");
  $("chat-chips").addEventListener("click", (e) => { if (e.target.classList.contains("chip")) sendChat(e.target.textContent); });
  $("chat-send").addEventListener("click", () => sendChat($("chat-input").value));
  $("chat-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); sendChat($("chat-input").value); }
  });
  $("chat-modal").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeChat(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("chat-modal").hidden) closeChat(); });

  function refreshAiStatus() {
    console.info("[청년혜택 찾기] " + (aiOn ? "AI 연결됨 (서버)" : "규칙 기반 모드"));
    $("smart-title").innerHTML = aiOn ? '<span class="ai">AI</span>에게 한 문장으로 말해보세요' : "한 문장으로 말해보세요";
  }

  async function init() {
    refreshAiStatus();
    checkAi();
    renderSavedCount();
    try {
      const res = await fetch("data/personas.json");
      const data = await res.json();
      if (Array.isArray(data) && data.length) PERSONAS = data;
    } catch (err) {
      console.warn("personas.json을 불러오지 못해 기본 페르소나를 사용해요.", err);
    }
    renderPersonas();
    try {
      const r = await fetch("data/regions.json");
      if (r.ok) { REGIONS = await r.json(); window.YbfMatch.setRegions(REGIONS); }
    } catch (e) { /* 시·군·구 없이 동작 */ }
    fillSigungu($("region").value, "");
    renderMoreNow();
    try {
      // 온통청년 실제 데이터가 있으면 그걸 쓰고, 없으면 예시 데이터(15건)를 써요
      let live = null;
      try {
        const r = await fetch("data/policies-live.json");
        if (r.ok) live = await r.json();
      } catch (e) { /* 예시 데이터로 */ }
      if (live && Array.isArray(live.policies) && live.policies.length) {
        policies = live.policies;
        const date = String(live.fetchedAt || "").slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) dataLabel = `온통청년 공식 데이터 · ${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일 기준`;
        $("data-source").textContent = `정책 데이터: 온통청년 청년정책 Open API · ${date} 기준 · 신청이 끝난 정책은 빼고 보여줘요`;
      } else {
        const res = await fetch("data/policies.json");
        policies = await res.json();
        $("data-source").textContent = "정책 데이터: 팀이 직접 정리한 예시 정책 15건";
        dataLabel = "예시 정책 15건";
      }
      if (live && Array.isArray(live.policies) && live.policies.length) $("stat-policies").textContent = policies.length.toLocaleString();
      else $("data-chip-text").textContent = `예시 정책 ${policies.length.toLocaleString()}개`;
      renderFieldCounts();
      renderSoon();
      renderSavedCount();
      if (applyUrlConditions()) toast("공유받은 조건으로 찾았어요");
    } catch (err) {
      console.error(err);
      $("data-chip").hidden = true;
      $("result-area").hidden = false;
      $("summary").innerHTML = '<span class="empty">정책 데이터를 불러오지 못했어요. 로컬 서버(node server.js)로 열었는지 확인해 주세요.</span>';
    }
  }
  init();
