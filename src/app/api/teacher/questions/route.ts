import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../classes/route";

export async function GET(request: NextRequest) {
  const au = await requireTeacher(request);
  if (!au)
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });

  const sp = request.nextUrl.searchParams;
  const filter = {
    type: sp.get("type") || undefined,
    difficulty: sp.get("difficulty") ? Number(sp.get("difficulty")) : undefined,
    language: sp.get("language") || undefined,
    knowledgePoint: sp.get("knowledge_point") || sp.get("kp") || undefined,
    examRef: sp.get("examRef") || undefined,
    keyword: sp.get("q") || undefined,
    onlyNew: sp.get("onlyNew") === "1",
    jobId: sp.get("jobId") ? Number(sp.get("jobId")) : undefined,
  };
  const store = getStore();
  const all = await store.listTeacherQuestions(filter, au.id);
  const questions = all.map((q) => {
    const acc = q.submit_count
      ? Math.round((q.correct_count / q.submit_count) * 100)
      : null;
    return {
      id: q.id,
      type: q.type,
      language: q.language,
      knowledge_point: q.knowledge_point,
      difficulty: q.difficulty,
      title: q.title,
      exam_ref: q.exam_ref || "",
      exam_sys: q.exam_sys || "",
      exam_level: q.exam_level != null ? q.exam_level : null,
      visibility: q.visibility === "public" ? "public" : "private",
      submit_count: q.submit_count,
      correct_count: q.correct_count,
      accuracy: acc,
      created_at: q.created_at,
      submitCount: q.submit_count,
      correctCount: q.correct_count,
      overallAccuracy: acc ?? 0,
      createdAt: q.created_at,
    };
  });
  return NextResponse.json({ ok: true, questions });
}