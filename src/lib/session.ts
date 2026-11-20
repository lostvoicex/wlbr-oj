"use client";

export interface StudentSession {
  id: number;
  name: string;
  classId: number;
  className: string;
  /** 学生 HMAC token（登录时签发），用于接口鉴权防越权 */
  token?: string;
}

const KEY = "oj_student";

export function saveStudent(s: StudentSession) {
  localStorage.setItem(KEY, JSON.stringify(s));
}
export function loadStudent(): StudentSession | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as StudentSession) : null;
  } catch {
    return null;
  }
}
export function clearStudent() {
  localStorage.removeItem(KEY);
}

/** 读取当前学生 token（无则空串）。 */
export function studentToken(): string {
  try {
    return loadStudent()?.token || "";
  } catch {
    return "";
  }
}
/** 学生接口请求头（携带 HMAC token）。 */
export function studentHeaders(): Record<string, string> {
  const t = studentToken();
  return t ? { "x-student-token": t } : {};
}

const TKEY = "oj_teacher_token";
export function saveTeacherToken(t: string) {
  localStorage.setItem(TKEY, t);
}
export function loadTeacherToken(): string | null {
  return localStorage.getItem(TKEY);
}
export function clearTeacherToken() {
  localStorage.removeItem(TKEY);
}
export function teacherHeaders(): Record<string, string> {
  return { "x-teacher-token": loadTeacherToken() || "" };
}