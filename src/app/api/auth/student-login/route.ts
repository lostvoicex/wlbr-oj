import { NextResponse } from "next/server";
import { getStore, verifyPassword } from "@/lib/db";
import { signStudentToken } from "@/lib/auth";
import { rateLimit, clientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const rl = rateLimit(`login:student:${clientIp(request)}`, 10, 60_000);
    if (!rl.ok) {
      return NextResponse.json({ ok: false, error: `尝试太频繁啦，请 ${rl.retryAfterSec} 秒后再试` }, { status: 429 });
    }
    const body = await request.json().catch(() => ({}));
    const classId = Number(body.classId);
    const studentId = Number(body.studentId);
    const password = String(body.password || "");

    if (!classId || !studentId || !password) {
      return NextResponse.json({ ok: false, error: "请选择合适的班级与姓名，并输入密码" }, { status: 200 });
    }

    const store = getStore();
    const cls = await store.getClass(classId);
    if (!cls) return NextResponse.json({ ok: false, error: "班级不存在，请重新输入班级码" }, { status: 200 });

    const student = await store.getStudent(studentId);
    if (!student || student.class_id !== classId) {
      return NextResponse.json({ ok: false, error: "该学生不在此班级，请重新选择" }, { status: 200 });
    }

    const ok = await verifyPassword(password, student.password);
    if (!ok) return NextResponse.json({ ok: false, error: "密码不对哦，再试试" }, { status: 200 });

    const token = await signStudentToken(Number(student.id), Number(student.class_id));

    const response = NextResponse.json({
      ok: true,
      token,
      student: {
        id: student.id,
        name: student.name,
        classId: cls.id,
        className: cls.name,
        teacherId: cls.teacher_id,
      },
    });
    response.cookies.set("oj_token", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return response;
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || "登录失败，请稍后重试" }, { status: 500 });
  }
}