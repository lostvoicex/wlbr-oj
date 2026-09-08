/**
 * 教师端鉴权：基于服务端密钥 + HMAC 的简单 token。
 * 服务端密钥持久化在 settings，避免重启后失效。
 */
import crypto from "crypto";
import { getStore } from "./db";

export function getTeacherSecret(): string {
  const store = getStore();
  let secret = store.getSetting("teacher_secret");
  if (!secret) {
    secret = crypto.randomBytes(32).toString("hex");
    store.setSetting("teacher_secret", secret);
  }
  return secret;
}

export function signTeacherToken(): string {
  const secret = getTeacherSecret();
  const payload = Buffer.from(
    JSON.stringify({ role: "teacher", exp: Date.now() + 24 * 3600 * 1000 }),
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyTeacherToken(token: string | null | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expect = crypto
    .createHmac("sha256", getTeacherSecret())
    .update(payload)
    .digest("base64url");
  let eq = false;
  try {
    eq = crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect));
  } catch {
    eq = false;
  }
  if (!eq) return false;
  try {
    const data = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { exp?: number };
    return !!data.exp && data.exp > Date.now();
  } catch {
    return false;
  }
}