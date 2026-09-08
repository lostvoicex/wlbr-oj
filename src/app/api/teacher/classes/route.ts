import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { verifyTeacherToken } from "@/lib/auth";

export function requireTeacher(request: NextRequest): boolean {
  const token =
    request.headers.get("x-teacher-token") ||
    request.nextUrl.searchParams.get("token");
  return verifyTeacherToken(token);
}

export async function GET(request: NextRequest) {
  if (!requireTeacher(request))
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const store = getStore();
  const classes = store.listClasses().map((c) => ({
    id: c.id,
    name: c.name,
    studentCount: store.studentsByClass(c.id).length,
    students: store.studentsByClass(c.id).map((s) => ({
      id: s.id,
      name: s.name,
    })),
  }));
  return NextResponse.json({ ok: true, classes });
}

export async function POST(request: NextRequest) {
  if (!requireTeacher(request))
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const { name } = await request.json();
  if (!name || !String(name).trim())
    return NextResponse.json({ ok: false, error: "班级名不能为空" });
  const store = getStore();
  store.createClass(String(name).trim());
  return NextResponse.json({ ok: true });
}