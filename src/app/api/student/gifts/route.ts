import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";

export async function GET() {
  const store = getStore();
  const gifts = await store.listGifts();
  return NextResponse.json({ ok: true, gifts });
}
