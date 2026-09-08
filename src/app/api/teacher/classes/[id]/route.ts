import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../route";

export async function DELETE(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  if (!requireTeacher(_request))
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const { id } = await ctx.params;
  getStore().deleteClass(Number(id));
  return NextResponse.json({ ok: true });
}