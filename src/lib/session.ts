"use client";

export interface StudentSession {
  id: number;
  name: string;
  classId: number;
  className: string;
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