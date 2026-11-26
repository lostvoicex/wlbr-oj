import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../classes/route";
import { parseScheduleCsv, parseScheduleDate, type ScheduleCsvRow } from "@/lib/schedule";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PreviewRow = {
  line: number;
  className: string;
  lessonContent: string;
  knowledgePoint: string;
  count: number;
  publishAt: string;
  deadline: string;
  title: string;
  classId: number;
  questionIds: number[];
  questions: Array<{ id: number; title: string; type: string; difficulty: number; knowledgePoint: string }>;
  errors: string[];
};

async function previewRows(rows: ScheduleCsvRow[], teacherId: number): Promise<PreviewRow[]> {
  const store = getStore();
  const classes = await store.listClassesByTeacher(teacherId);
  const result: PreviewRow[] = [];
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const errors: string[] = [];
    const className = String(row.className || "").trim();
    const lessonContent = String(row.lessonContent || "").trim();
    const knowledgePoint = String(row.knowledgePoint || "").trim();
    const cls = classes.find((item) => item.name === className || item.code === className);
    if (!cls) errors.push("找不到该班级，请填写自己的班级全称或班级码");
    if (!lessonContent) errors.push("请填写上课内容");
    if (!knowledgePoint) errors.push("请填写知识点");
    if (!Number.isInteger(row.count) || row.count < 1 || row.count > 30) errors.push("题量须为 1-30 的整数");
    const publishDate = parseScheduleDate(row.publishAt);
    const deadlineDate = String(row.deadline || "").trim() ? parseScheduleDate(row.deadline) : null;
    if (!publishDate) errors.push("发布时间格式不正确，示例：2026-07-01 18:00");
    if (String(row.deadline || "").trim() && !deadlineDate) errors.push("截止时间格式不正确");
    if (publishDate && deadlineDate && deadlineDate <= publishDate) errors.push("截止时间必须晚于发布时间");
    const title = `${lessonContent.slice(0, 36) || knowledgePoint} · 课后练习`;
    const questions = errors.length === 0
      ? await store.scheduleCandidates(teacherId, knowledgePoint, lessonContent, row.count)
      : [];
    if (errors.length === 0 && questions.length < row.count) {
      errors.push(`题库仅匹配到 ${questions.length} 道，需 ${row.count} 道；请先用 AI 补齐该知识点题目`);
    }
    result.push({
      line: index + 2,
      className,
      lessonContent,
      knowledgePoint,
      count: row.count,
      publishAt: publishDate ? publishDate.toISOString() : String(row.publishAt || ""),
      deadline: deadlineDate ? deadlineDate.toISOString() : "",
      title,
      classId: cls ? Number(cls.id) : 0,
      questionIds: questions.map((q) => Number(q.id)),
      questions,
      errors,
    });
  }
  return result;
}

export async function POST(request: NextRequest) {
  const teacher = await requireTeacher(request);
  if (!teacher) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const csv = String(body.csv || "");
  const confirm = body.confirm === true;
  if (!csv.trim()) return NextResponse.json({ ok: false, error: "请选择 CSV 课表文件" }, { status: 400 });
  if (csv.length > 200_000) return NextResponse.json({ ok: false, error: "CSV 文件不能超过 200KB" }, { status: 413 });

  let rows: ScheduleCsvRow[];
  try {
    rows = parseScheduleCsv(csv);
  } catch (error) {
    return NextResponse.json({ ok: false, error: (error as Error).message }, { status: 400 });
  }
  const preview = await previewRows(rows, teacher.id);
  const errorCount = preview.filter((row) => row.errors.length > 0).length;
  if (!confirm || errorCount > 0) {
    return NextResponse.json({
      ok: !confirm,
      preview,
      errorCount,
      error: confirm ? "仍有错误行，未创建任何任务；请修正后重新预览" : undefined,
    }, { status: confirm && errorCount > 0 ? 400 : 200 });
  }

  const store = getStore();
  const created: Array<{ id: number; line: number; title: string; publishAt: string }> = [];
  try {
    for (const row of preview) {
      const id = await store.createAssignment(
        teacher.id,
        row.classId,
        row.title,
        row.deadline || null,
        row.questionIds,
        row.publishAt,
      );
      created.push({ id, line: row.line, title: row.title, publishAt: row.publishAt });
    }
  } catch (error) {
    console.error("[schedule-import] 创建课表任务失败", (error as Error)?.message || error);
    return NextResponse.json({
      ok: false,
      error: created.length ? `已创建 ${created.length} 条，后续任务失败，请核对任务列表后重试` : "创建任务失败，请稍后再试",
      created,
    }, { status: 500 });
  }
  return NextResponse.json({ ok: true, created, createdCount: created.length, errorCount: 0 });
}
