// 마감일을 캘린더 파일(.ics, RFC 5545)로 만들어요. 서버 없이 브라우저에서 내려받아요 (브라우저와 테스트가 함께 씁니다)
// 마감일은 원문 그대로 한국 날짜(YYYY-MM-DD)라서, 시간대를 붙이지 않은 '하루 종일' 일정으로 넣어요.
// 그러면 어느 캘린더 앱에서 열어도 그 날짜에 그대로 보여요.
(function () {
  const CRLF = "\r\n";
  const DATED = /^(\d{4})-(\d{2})-(\d{2})$/;
  const HOST = "youth-benefit-finder.vercel.app";

  const canAdd = (p) => Boolean(p && DATED.test(p.deadline || ""));
  const icsDate = (d) => d.replace(/-/g, "");
  // 끝나는 날(DTEND)은 다음 날이에요 (하루 종일 일정 규칙). 달력 계산은 UTC로 해서 시간대에 흔들리지 않아요
  function nextDay(d) {
    const [, y, m, day] = DATED.exec(d);
    const t = new Date(Date.UTC(+y, +m - 1, +day + 1));
    return t.toISOString().slice(0, 10).replace(/-/g, "");
  }
  // 만든 시각(DTSTAMP)은 UTC로
  const stamp = (now) => now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

  // 글자 값 안의 \ ; , 줄바꿈은 이스케이프해요
  const escapeText = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

  // 한 줄이 75바이트(UTF-8)를 넘으면 접어요. 이어지는 줄은 공백 하나로 시작하고, 한글 한 글자를 반으로 쪼개지 않아요
  function foldLine(line) {
    const enc = (ch) => { const c = ch.codePointAt(0); return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; };
    const out = [];
    let cur = "", bytes = 0;
    for (const ch of line) {
      const b = enc(ch);
      if (bytes + b > 75) { out.push(cur); cur = " "; bytes = 1; }
      cur += ch; bytes += b;
    }
    out.push(cur);
    return out.join(CRLF);
  }

  function eventLines(p, now) {
    const url = p.url || "";
    return [
      "BEGIN:VEVENT",
      `UID:${escapeText(`${p.id}-${icsDate(p.deadline)}`)}@${HOST}`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${icsDate(p.deadline)}`,
      `DTEND;VALUE=DATE:${nextDay(p.deadline)}`,
      `SUMMARY:${escapeText(`[마감] ${p.name}`)}`,
      `DESCRIPTION:${escapeText(url ? `신청 페이지: ${url}` : "신청 페이지는 혜택zip에서 확인해 주세요")}`,
      ...(url ? [`URL:${url}`] : []),
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(`3일 뒤 마감: ${p.name}`)}`,
      "TRIGGER:-P3D",
      "END:VALARM",
      "END:VEVENT"
    ];
  }

  // 정책 목록 → .ics 글자. 마감일 있는 정책이 하나도 없으면 null
  function buildIcs(list, now = new Date()) {
    const dated = (list || []).filter(canAdd);
    if (!dated.length) return null;
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//hyetaek-zip//deadline//KO",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      ...dated.flatMap((p) => eventLines(p, now)),
      "END:VCALENDAR"
    ];
    return lines.map(foldLine).join(CRLF) + CRLF;
  }

  // 내려받을 파일 이름 (윈도우·맥에서 쓸 수 없는 글자는 빼요)
  function fileName(list) {
    const dated = (list || []).filter(canAdd);
    if (dated.length !== 1) return "혜택zip-관심정책-마감일.ics";
    const name = String(dated[0].name || "정책").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim().slice(0, 60) || "정책";
    return `마감-${name}.ics`;
  }

  // 브라우저에서 파일로 내려받기
  function download(list) {
    const text = buildIcs(list);
    if (!text) return false;
    const blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fileName(list);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return true;
  }

  globalThis.YbfIcs = { canAdd, icsDate, nextDay, stamp, escapeText, foldLine, buildIcs, fileName, download };
})();
