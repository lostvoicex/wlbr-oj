import { NextResponse } from "next/server";
import { bookCategories, attentionTips, competitions } from "@/lib/book-data";

/** 编程书籍完整内容 + 注意力提升建议 + 竞赛信息 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    books: bookCategories,
    attention: attentionTips,
    competitions,
  });
}
