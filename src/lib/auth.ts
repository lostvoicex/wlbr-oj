/**
 * 教师端鉴权：基于服务端密钥 + HMAC 的简单 token。
 * 服务端密钥持久化在 settings，避免重启后失效。
 */
import crypto from "crypto";
import { getStore } from "./db";

export async function getTeacherSecret(): Promise<string> {
  const store = getStore();
  let secret = await store.getSetting("teacher_secret");
  if (!secret) {
    secret = crypto.randomBytes(32).toString("hex");
    await store.setSetting("teacher_secret", secret);
  }
  return secret;
}

export async function signTeacherToken(): Promise<string> {
  const secret = await getTeacherSecret();
  const payload = Buffer.from(
    JSON.stringify({ role: "teacher", exp: Date.now() + 24 * 3600 * 1000 }),
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export async function verifyTeacherToken(
  token: string | null | undefined,
): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expect = crypto
    .createHmac("sha256", await getTeacherSecret())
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