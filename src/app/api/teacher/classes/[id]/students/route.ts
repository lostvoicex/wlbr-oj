import { NextRequest, NextResponse } from "next/server";
import { getStore, hashPassword } from "@/lib/db";
import { requireTeacher } from "../../route";

const DEFAULT_PW = "123456";

export async function POST(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  if (!(await requireTeacher(_request)))
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const { id } = await ctx.params;
  const store = getStore();
  const body = await _request.json().catch(() => ({}));
  const names = (body.names || "")
    .split(/[\n,，;；]+/)
    .map((s: string) => s.trim())
    .filter(Boolean);
  const inserted: string[] = [];
  for (const n of names) {
    if (await store.getStudentByName(Number(id), n)) continue; // 去重
    await store.addStudent(Number(id), n, hashPassword(String(body.password || DEFAULT_PW)));
    inserted.push(n);
  }
  return NextResponse.json({
    ok: true,
    inserted,
    count: inserted.length,
    password: String(body.password || DEFAULT_PW),
  });
}