import { NextRequest, NextResponse } from "next/server";
import { getStore, kpNormJs } from "@/lib/db";
import { requireTeacher } from "../classes/route";

/**
 * 一键布置针对性练习：根据薄弱知识点，自动从本教师题库挑题生成作业布置给该班。
 * body: { classId, knowledgePoint, title? }
 */
export async function POST(request: NextRequest) {
  const au = await requireTeacher(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const classId = Number(body.classId) || 0;
  const kpRaw = String(body.knowledgePoint ?? "").trim();
  if (!classId) return NextResponse.json({ ok: false, error: "缺少班级" });
  if (!kpRaw) return NextResponse.json({ ok: false, error: "缺少知识点" });

  const kp = kpNormJs(kpRaw);
  const store = getStore();
  try {
    if (!(await store.classBelongsToTeacher(classId, au.id)))
      return NextResponse.json({ ok: false, error: "无权对该班级布置任务" }, { status: 403 });

    // 从本教师题库挑该知识点的题（难度升序，最多3道）
    const qs = await store.recommendQuestionsByKp(au.id, kp, 3);
    if (qs.length === 0)
      return NextResponse.json(
        { ok: false, error: `你的题库中暂无「${kpRaw}」知识点的题目，请先用 AI 出题` },
        { status: 400 },
      );

    const title = String(body.title ?? "").trim() || `针对性练习 · ${kpRaw}`;
    const questionIds = qs.map((q) => Number(q.id));
    const id = await store.createAssignment(au.id, classId, title, null, questionIds);
    return NextResponse.json({ ok: true, id, title, count: questionIds.length });
  } catch (e) {
    console.error("[assign-weakness] 失败 classId=%s kp=%s", classId, kp);
    console.error((e as Error)?.stack || String(e));
    return NextResponse.json({ ok: false, error: "布置失败，请稍后再试" }, { status: 500 });
  }
}
