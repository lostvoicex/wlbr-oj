import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { authTeacher } from "@/lib/auth";
import { isLLMConfigured, chat, LlmError } from "@/lib/llm";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await authTeacher(req);
  if (!teacher) return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 });
  const { id } = await params;
  const studentId = Number(id);
  if (!studentId) return NextResponse.json({ ok: false, error: "参数错误" }, { status: 400 });

  const store = getStore();
  // 验证学生属于该教师的班级
  const student = await store.getStudent(studentId);
  if (!student) return NextResponse.json({ ok: false, error: "学生不存在" }, { status: 404 });
  const cls = await store.getClass(student.class_id);
  if (!cls || cls.teacher_id !== teacher.id)
    return NextResponse.json({ ok: false, error: "无权查看" }, { status: 403 });

  // 收集学生数据
  const report = await store.parentReportByStudentId(studentId);
  const records = await store.recordsByStudent(studentId);

  if (!isLLMConfigured()) {
    return NextResponse.json({ ok: false, error: "AI 未配置，无法生成评估" }, { status: 503 });
  }

  const knowledgeSummary = report.knowledge.map((k: any) =>
    `${k.name}：${k.total}题，正确${k.correct}题，正确率${k.accuracy}%`
  ).join("\n");

  const recentResults = records.slice(0, 30).map((r: any) =>
    `${r.type}题(${r.result})`
  ).join("、");

  const prompt = `你是少儿编程教育专家，请根据以下学生数据生成能力评估报告。

学生姓名：${report.student.name}
班级：${report.student.className}
总做题数：${report.summary.total}
正确数：${report.summary.correct}
正确率：${report.summary.total ? Math.round(report.summary.correct / report.summary.total * 100) : 0}%

知识点掌握情况：
${knowledgeSummary || "暂无数据"}

最近30条记录：${recentResults || "暂无记录"}

请严格按以下JSON格式返回（不要用markdown代码块，直接返回纯JSON）：
{
  "level": "当前能力等级（入门/基础/进阶/提高/竞赛预备）",
  "strengths": ["优势1", "优势2"],
  "weaknesses": ["薄弱点1", "薄弱点2"],
  "competition": {
    "suitable": ["适合参加的竞赛/考级名称"],
    "reason": "推荐理由"
  },
  "plan": ["学习规划建议1", "学习规划建议2", "学习规划建议3"],
  "advice": "给家长的一段话（100字以内，温暖鼓励）"
}`;

  try {
    const reply = await chat({
      system: "你是少儿编程教育专家，擅长评估学生能力并给出竞赛规划建议。请返回纯JSON。",
      messages: [{ role: "user", content: prompt }],
    });
    const cleaned = reply.replace(/^```json?\s*/i, "").replace(/```\s*$/, "").trim();
    const assessment = JSON.parse(cleaned);
    return NextResponse.json({ ok: true, assessment, generatedAt: new Date().toISOString() });
  } catch (e: any) {
    if (e instanceof LlmError) {
      return NextResponse.json({ ok: false, error: e.kind === "billing" ? "AI 余额不足" : "AI 暂时不可用" }, { status: 503 });
    }
    return NextResponse.json({ ok: false, error: "评估生成失败，请稍后重试" }, { status: 500 });
  }
}
