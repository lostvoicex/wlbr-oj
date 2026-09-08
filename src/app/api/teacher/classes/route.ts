import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { verifyTeacherToken } from "@/lib/auth";

export async function requireTeacher(request: NextRequest): Promise<boolean> {
  const token =
    request.nextUrl.searchParams.get("token") ||
    request.headers.get("authorization")?.replace("Bearer ", "") ||
    request.headers.get("x-teacher-token") ||
    "";
  return verifyTeacherToken(token);
}

export async function GET(request: NextRequest) {
  if (!(await requireTeacher(request))) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }
  const store = getStore();
  const classes = [];
  const list = await store.listClasses();
  for (const c of list) {
    const students = await store.studentsByClass(c.id);
    classes.push({
      id: c.id,
      name: c.name,
      studentCount: students.length,
      students: students.map((s) => ({ id: s.id, name: s.name })),
    });
  }
  return NextResponse.json({ ok: true, classes });
}

export async function POST(request: NextRequest) {
  if (!(await requireTeacher(request))) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }
  const body = await request.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  if (!name) return NextResponse.json({ ok: false, error: "班级名不能为空" });
  const store = getStore();
  try {
    const id = await store.createClass(name);
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    const msg = String((e as Error).message || e);
    if (msg.includes("unique")) {
      return NextResponse.json({ ok: false, error: "已有同名班级" });
    }
    return NextResponse.json({ ok: false, error: "创建失败" }, { status: 500 });
  }
}