import { NextRequest, NextResponse } from "next/server";
import { getStore, verifyPassword } from "@/lib/db";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const studentId = Number(body.studentId);
  const password = String(body.password ?? "");
  if (!studentId || !password) {
    return NextResponse.json({ ok: false, error: "请选择名字并输入密码" });
  }
  const store = getStore();
  const student = await store.getStudent(studentId);
  if (!student) {
    return NextResponse.json({ ok: false, error: "没有找到这个同学" });
  }
  const ok = verifyPassword(password, student.password);
  if (!ok) {
    return NextResponse.json({ ok: false, error: "密码不对，再想想～" });
  }
  const className = await store.getClassName(student.class_id);
  return NextResponse.json({
    ok: true,
    student: {
      id: student.id,
      name: student.name,
      classId: student.class_id,
      className: className ?? "",
    },
  });
}