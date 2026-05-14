import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const CONTRACTS_PATH =
  process.env.VIBENET_CONTRACTS_PATH ?? "/shared/contracts.json";

export async function GET() {
  try {
    const raw = await readFile(CONTRACTS_PATH, "utf8");
    return new NextResponse(raw, {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    // contracts.json is written by vibenet-setup after chain is ready;
    // return empty object during the boot window
    return NextResponse.json({}, { headers: { "Cache-Control": "no-store" } });
  }
}
