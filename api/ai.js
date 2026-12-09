// Vercel 서버리스 함수: POST /api/ai (AI 기능), GET /api/ai (AI 연결 여부)
import { handleAi } from "../lib/ai-core.js";

export default async function handler(req, res) {
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket?.remoteAddress;
  const { status, data } = await handleAi({ method: req.method, body, ip });
  res.setHeader("Cache-Control", "no-store");
  res.status(status).json(data);
}
