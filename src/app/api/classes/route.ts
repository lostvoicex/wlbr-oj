import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";

// 学生登录按班级码查询：仅返回该班基本信息与在读学生名单（无跨班/教师私有信息）
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const code = (searchParams.get("code") || "").trim();
    if (!code) {
      // 不传班级码时不再返回全校班级列表（多教师隔离后杜绝信息泄露）
      return NextResponse.json({ ok: false, error: "请输入 6 位班级码" }, { status: 200 });
    }
    const cls = await getStore().classByCode(code);
    if (!cls) {
      return NextResponse.json({ ok: false, error: "班级码不存在，请向老师确认" }, { status: 200 });
    }
    const students = await getStore().studentsByClass(cls.id);
    return NextResponse.json({
      ok: true,
      class: { id: cls.id, name: cls.name },
      students: students.map((s: any) => ({ id: s.id, name: s.name })),
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || "查询失败，请稍后重试" }, { status: 500 });
  }
}