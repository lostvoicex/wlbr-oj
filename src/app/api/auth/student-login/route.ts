import { NextRequest, NextResponse } from "next/server";
import { getStore, verifyPassword } from "@/lib/db";

export async function POST(request: NextRequest) {
  const { studentId, password } = await request.json();
  if (!studentId || !password) {
    return NextResponse.json({ ok: false, error: "缺少学号或密码" });
  }
  const store = getStore();
  const student = store.getStudent(Number(studentId));
  if (!student) {
    return NextResponse.json({ ok: false, error: "没有找到这个同学" });
  }
  if (!verifyPassword(String(password), student.password)) {
    return NextResponse.json({ ok: false, error: "密码不对哦，再试一次" });
  }
  const cls = store
    .raw()
    .prepare("SELECT id,name FROM classes WHERE id=?")
    .get(student.class_id) as { id: number; name: string };
  return NextResponse.json({
    ok: true,
    student: {
      id: student.id,
      name: student.name,
      classId: student.class_id,
      className: cls?.name ?? "",
    },
  });
}