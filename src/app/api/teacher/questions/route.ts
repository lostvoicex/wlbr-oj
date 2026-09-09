import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../classes/route";

export async function GET(request: NextRequest) {
  const au = await requireTeacher(request);
  if (!au)
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const store = getStore();
  const all = await store.listQuestions({}, au.id);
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
      submit_count: q.submit_count,
      correct_count: q.correct_count,
      accuracy: acc,
      created_at: q.created_at,
    };
  });
  return NextResponse.json({ ok: true, questions });
}