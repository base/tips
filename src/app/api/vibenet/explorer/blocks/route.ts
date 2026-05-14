import { NextResponse } from "next/server";
import { getRecentBlocks, getRecentTxs } from "@/lib/vibenet/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({
      blocks: getRecentBlocks(20),
      txs: getRecentTxs(20),
    });
  } catch {
    return NextResponse.json({ blocks: [], txs: [] });
  }
}
