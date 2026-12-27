// 로컬 개발 서버 (설치할 패키지 없음, Node.js 18 이상)
//   실행: node server.js   → http://localhost:3000
//   AI를 켜려면 같은 폴더의 .env 파일에 GEMINI_API_KEY=... 를 넣으세요. (.env 는 Git에 올라가지 않아요)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { handleAi } from "./lib/ai-core.js";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PUBLIC = join(ROOT, "public");

// .env 읽기 (간단한 KEY=VALUE 형식)
const envFile = join(ROOT, ".env");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon" };

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 64 * 1024) throw new Error("too large");
    chunks.push(c);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "null"); } catch { return null; }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/ai") {
    let body = null;
    try { if (req.method === "POST") body = await readBody(req); } catch { res.writeHead(413).end(); return; }
    const { status, data } = await handleAi({ method: req.method, body, ip: req.socket.remoteAddress });
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify(data));
    return;
  }
  const rel = normalize(decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)).replace(/^([/\\])+/, "");
  const file = join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC + sep) && file !== PUBLIC) { res.writeHead(403).end(); return; }
  try {
    const data = await readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
  }
});

const PORT = Number(process.env.PORT) || 3000;
server.listen(PORT, () => {
  console.log(`청년혜택 찾기: http://localhost:${PORT}`);
  console.log(process.env.GEMINI_API_KEY ? "AI: Gemini 연결됨 (서버 환경변수)" : "AI: 꺼짐 (규칙 기반). .env 에 GEMINI_API_KEY 를 넣으면 켜져요.");
});
