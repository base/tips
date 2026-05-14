import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const CONFIG_PATH = process.env.VIBENET_CONFIG_PATH ?? "/config/config.json";

export async function GET() {
  try {
    const raw = await readFile(CONFIG_PATH, "utf8");
    return new NextResponse(raw, {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      {
        title: "base vibenet",
        subtitle: "An ephemeral Base devnet.",
        features: [],
        branch: "unknown",
        commit: "unknown",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
