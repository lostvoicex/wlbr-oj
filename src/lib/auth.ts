/**
 * 三角色鉴权：admin / teacher / student。
 * 基于服务端密钥 + HMAC 的 token。服务端密钥持久化在 settings，避免重启后失效。
 * 学生端走会话（localStorage），不签发角色 token。
 */
import crypto from "crypto";
import { getStore } from "./db";
import type { NextRequest } from "next/server";

export async function getTeacherSecret(): Promise<string> {
  const store = getStore();
  let secret = await store.getSetting("teacher_secret");
  if (!secret) {
    secret = crypto.randomBytes(32).toString("hex");
    await store.setSetting("teacher_secret", secret);
  }
  return secret;
}

/** 通用 HMAC 签名：payload 中自动注入 exp。 */
export async function signToken(
  payload: Record<string, unknown>,
  expSec = 24 * 3600,
): Promise<string> {
  const secret = await getTeacherSecret();
  const body = JSON.stringify({ ...payload, exp: Date.now() + expSec * 1000 });
  const p = Buffer.from(body).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(p).digest("base64url");
  return `${p}.${sig}`;
}

export async function signTeacherToken(teacherId: number): Promise<string> {
  const payload = { role: "teacher", tid: teacherId };
  return signToken(payload);
}

export async function signAdminToken(adminId: number): Promise<string> {
  return signToken({ role: "admin", uid: adminId });
}

/** 学生 token：登录成功后签发，有效期 7 天，绑定 studentId+classId，防止越权。 */
export async function signStudentToken(
  studentId: number,
  classId: number,
): Promise<string> {
  return signToken({ role: "student", sid: studentId, cid: classId }, 7 * 24 * 3600);
}

export type TokenPayload = {
  role?: string;
  tid?: number;
  uid?: number;
  sid?: number;
  cid?: number;
  exp?: number;
};

/** 校验 token 角色与有效期，成功返回 payload，否则 null。 */
export async function verifyToken(
  token: string | null | undefined,
  role: "teacher" | "admin" | "student",
): Promise<TokenPayload | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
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
  if (!eq) return null;
  try {
    const data = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as TokenPayload;
    if (data.role !== role) return null;
    if (!data.exp || data.exp <= Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

/** 从请求提取角色 token（兼容 query token / authorization / x-teacher-token）。 */
export function extractToken(request: NextRequest | Request): string {
  const headers = (request as NextRequest).headers;
  const query = (request as NextRequest).nextUrl?.searchParams;
  const headerToken =
    (query?.get("token") as string) ||
    headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    headers.get("x-teacher-token") ||
    headers.get("x-admin-token") ||
    headers.get("x-student-token") ||
    "";
  if (headerToken) return headerToken;

  // 兼容教师端旧页面：fetch(..., { credentials: "include" }) 未显式携带 token。
  const cookie = headers.get("cookie") || "";
  const match = cookie.match(/(?:^|;\s*)oj_token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

export type TeacherAuth = { id: number; username: string; name: string };

/** 校验教师 token 且教师存在且启用，返回教师信息或 null。 */
export async function authTeacher(
  request: NextRequest | Request,
): Promise<TeacherAuth | null> {
  const payload = await verifyToken(extractToken(request), "teacher");
  if (!payload?.tid) return null;
  const teacher = await getStore().getTeacher(payload.tid);
  if (!teacher) return null;
  if (teacher.active === false) return null;
  return { id: Number(teacher.id), username: String(teacher.username), name: String(teacher.name) };
}

export type AdminAuth = { id: number; username: string };

/** 校验管理员 token，返回管理员信息或 null。 */
export async function authAdmin(
  request: NextRequest | Request,
): Promise<AdminAuth | null> {
  const payload = await verifyToken(extractToken(request), "admin");
  if (!payload?.uid) return null;
  const admin = await getStore().getAdminById(payload.uid);
  if (!admin) return null;
  return { id: Number(admin.id), username: String(admin.username) };
}

/** 兼容旧接口：仅返回是否通过教师校验。 */
export async function requireTeacher(
  request: NextRequest,
): Promise<boolean> {
  return !!(await authTeacher(request));
}

export type StudentAuth = { id: number; classId: number };

/**
 * 校验学生身份（会话 studentId），若学生或所在班级已被删除/停用则返回 null（调用方应回 401）。
 * 学生端走会话，不是 HMAC token，但同样需要在账号被删后阻止放行并引导重新登录。
 */
export async function requireStudent(
  request: NextRequest,
): Promise<StudentAuth | null> {
  const raw = request.nextUrl.searchParams.get("studentId");
  const id = Number(raw || "0");
  if (!id) return null;
  const store = getStore();
  const student = await store.getStudent(id);
  // 学生已删除 → 拒绝
  if (!student) return null;
  // 所在班级已删除 → 拒绝
  const cls = await store.getClass(student.class_id);
  if (!cls) return null;
  return { id, classId: Number(student.class_id) };
}

export async function requireStudentById(
  studentId: number,
): Promise<StudentAuth | null> {
  const store = getStore();
  const student = await store.getStudent(studentId);
  if (!student) return null;
  const cls = await store.getClass(student.class_id);
  if (!cls) return null;
  return { id: studentId, classId: Number(student.class_id) };
}

/**
 * 学生端安全鉴权：校验 HMAC 学生 token 且 token 绑定的 studentId 与请求一致。
 * 防止"改 studentId 越权查看/代替他人操作"。
 * expectedSid 为请求中声称的学生 id（query 或 body 解析而来）。
 * 通过返回 {id, classId}，否则返回 null（调用方回 401）。
 */
export async function requireStudentAuth(
  request: NextRequest | Request,
  expectedSid: number,
): Promise<StudentAuth | null> {
  if (!expectedSid) return null;
  const payload = await verifyToken(extractToken(request), "student");
  if (!payload?.sid) return null;
  // token 里的学生必须等于请求声称的学生，杜绝越权
  if (Number(payload.sid) !== Number(expectedSid)) return null;
  const store = getStore();
  const student = await store.getStudent(expectedSid);
  if (!student) return null;
  const cls = await store.getClass(student.class_id);
  if (!cls) return null;
  return { id: expectedSid, classId: Number(student.class_id) };
}