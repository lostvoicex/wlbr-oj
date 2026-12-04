import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { authTeacher } from "@/lib/auth";

export type TeacherAuth = { id: number; username: string; name: string };

export async function requireTeacher(request: NextRequest): Promise<TeacherAuth | null> {
  return authTeacher(request);
}

export async function GET(request: NextRequest) {
  const auth = await requireTeacher(request);
  if (!auth) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }
  const store = getStore();
  const list = await store.listClassesByTeacher(auth.id);
  const classes = list.map((c) => ({
    id: c.id,
    name: c.name,
    code: c.code,
    studentCount: c.studentCount ?? c.student_count ?? 0,
    questionCount: c.questionCount ?? c.question_count ?? 0,
    assignmentCount: c.assignmentCount ?? c.assignment_count ?? 0,
    students: (c.students || []).map((s: any) => ({ id: s.id, name: s.name })),
  }));
  return NextResponse.json({ ok: true, classes });
}

export async function POST(request: NextRequest) {
  const auth = await requireTeacher(request);
  if (!auth) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }
  const body = await request.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  if (!name) return NextResponse.json({ ok: false, error: "班级名不能为空" });
  const store = getStore();
  try {
    const code = await store.genClassCode();
    const owned = await store.createClass(name, auth.id, code);
    return NextResponse.json({ ok: true, id: owned, code });
  } catch (e) {
    const msg = String((e as Error).message || e);
    if (msg.toLowerCase().includes("unique")) {
      return NextResponse.json({ ok: false, error: "已有同名班级" });
    }
    return NextResponse.json({ ok: false, error: "创建失败" }, { status: 500 });
  }
}