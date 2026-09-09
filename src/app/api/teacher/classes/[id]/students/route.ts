import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../../route";

const DEFAULT_PW = "123456";
/** 单次批量导入上限 */
const MAX_IMPORT = 200;

export async function POST(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const teacher = await requireTeacher(_request);
  if (!teacher)
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const { id } = await ctx.params;
  const store = getStore();
  const cid = Number(id);
  if (!cid || !(await store.classBelongsToTeacher(cid, teacher.id)))
    return NextResponse.json({ ok: false, error: "无权操作该班级" }, { status: 403 });

  const body = await _request.json().catch(() => ({}));
  // 支持两种入参：names = "姓名,密码" 每行一条（行/逗号/分号分隔）；
  // rows = [{name,password}] 结构化数组（CSV 由前端读为文本后拆行）。
  let rawNames: string[] = [];
  let rows: { name: string; password?: string }[] = [];
  if (Array.isArray(body.rows)) {
    rows = body.rows
      .filter((r: any) => r && typeof r === "object")
      .map((r: any) => ({
        name: String(r.name || "").trim(),
        password: r.password != null ? String(r.password).trim() : "",
      }))
      .filter((r: { name: string }) => r.name);
  } else if (typeof body.names === "string") {
    rawNames = body.names.split(/[\n,，;；]+/);
  } else if (Array.isArray(body.names)) {
    rawNames = body.names.map(String);
  }
  for (const n of rawNames) {
    const s = String(n).trim();
    if (!s) continue;
    // 支持 "姓名,密码" 可选格式
    const comma = s.search(/[,，]/);
    if (comma > 0) {
      rows.push({
        name: s.slice(0, comma).trim(),
        password: s.slice(comma + 1).trim(),
      });
    } else {
      rows.push({ name: s });
    }
  }
  // 去掉空名
  rows = rows.filter((r) => r.name);

  if (rows.length === 0)
    return NextResponse.json({ ok: false, error: "没有可导入的学生名单" });
  if (rows.length > MAX_IMPORT)
    return NextResponse.json({
      ok: false,
      error: `单次最多导入 ${MAX_IMPORT} 人，当前 ${rows.length} 人，请分批导入`,
    });

  const { inserted, skipped } = await store.addStudentsBulk(cid, rows);
  const cls = await store.getClass(cid);
  return NextResponse.json({
    ok: true,
    inserted,
    skipped,
    count: inserted.length,
    skipCount: skipped.length,
    password: DEFAULT_PW,
    classId: cid,
    classCode: cls?.code || null,
  });
}