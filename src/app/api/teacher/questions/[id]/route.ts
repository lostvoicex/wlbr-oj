import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../../classes/route";

/** 教师查看自己题库中某题的只读详情（题面/选项/样例/测试用例数/参考代码） */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const au = await requireTeacher(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const id = Number((await params).id);
  if (!id) return NextResponse.json({ ok: false, error: "题目不存在" }, { status: 404 });

  const store = getStore();
  const q = await store.getQuestion(id);
  if (!q) return NextResponse.json({ ok: false, error: "题目不存在" }, { status: 404 });
  // 属主校验：教师只能看自己私有题库的题
  const owns = await store.questionBelongsToTeacher(id, au.id);
  if (!owns) return NextResponse.json({ ok: false, error: "无权查看该题目" }, { status: 403 });

  return NextResponse.json({
    ok: true,
    question: {
      id: q.id,
      type: q.type,
      language: q.language,
      knowledge_point: q.knowledge_point,
      difficulty: q.difficulty,
      title: q.title,
      stem: q.stem,
      options: q.type === "choice" || q.type === "multi" ? q.options : [],
      answer: q.type !== "program" ? q.answer : "",
      analysis: q.analysis || "",
      exam_ref: q.exam_ref || "",
      exam_sys: q.exam_sys || "",
      exam_level: q.exam_level != null ? q.exam_level : null,
      visibility: q.visibility === "public" ? "public" : "private",
      reference_code: q.type === "program" ? q.reference_code || "" : "",
      test_cases: q.type === "program" ? q.test_cases || [] : [],
      sample_count: q.type === "program" ? (q.test_cases ? q.test_cases.length : 0) : 0,
      time_limit_ms: q.time_limit_ms,
      created_at: q.created_at,
    },
  });
}

/** 教师删除自己题库中的题（软删除，属主校验） */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const au = await requireTeacher(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const id = Number((await params).id);
  if (!id) return NextResponse.json({ ok: false, error: "题目不存在" }, { status: 404 });

  const store = getStore();
  const owns = await store.questionBelongsToTeacher(id, au.id);
  if (!owns) return NextResponse.json({ ok: false, error: "无权删除该题目" }, { status: 403 });
  await store.deleteQuestion(id);
  return NextResponse.json({ ok: true });
}
