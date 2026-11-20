import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const studentId = Number(request.nextUrl.searchParams.get("studentId") || "0");
    const questionId = Number(request.nextUrl.searchParams.get("questionId") || "0");
    // 学生身份失效（被删除）→ 401 引导重新登录
    if (studentId && !(await requireStudentAuth(request, studentId))) {
      return NextResponse.json(
        { ok: false, code: "NO_ACCESS", reply: "登录已失效，请重新登录。", level: 0, stuck: 0, history: [] },
        { status: 401 },
      );
    }
    const store = getStore();
    const g = await store.getGuidance(studentId, questionId);
    if (!g) return NextResponse.json({ ok: true, level: 0, stuck: 0, history: [] });
    // g.history 在 db 层已解析为数组，避免二次 JSON.parse
    const history = Array.isArray(g.history)
      ? g.history
      : (() => {
          try {
            return JSON.parse(String(g.history || "[]"));
          } catch {
            return [];
          }
        })();
    return NextResponse.json({
      ok: true,
      level: g.level,
      stuck: g.stuck_rounds,
      history,
    });
  } catch (e) {
    console.error("[tutor-state] 读取引导状态失败:", e);
    return NextResponse.json({ ok: true, level: 0, stuck: 0, history: [] });
  }
}