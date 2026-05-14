import { NextResponse } from "next/server";
import { getStats } from "@/lib/vibenet/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(getStats());
  } catch {
    return NextResponse.json({ blocks: 0, txs: 0, addresses: 0 });
  }
}
