import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";

export async function GET() {
  const store = getStore();
  const classes = store.listClasses().map((c) => ({
    id: c.id,
    name: c.name,
    students: store.studentsByClass(c.id).map((s) => ({
      id: s.id,
      name: s.name,
    })),
  }));
  return NextResponse.json({ classes });
}

export const dynamic = "force-dynamic";