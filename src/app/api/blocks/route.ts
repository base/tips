import { type NextRequest, NextResponse } from "next/server";
import {
  BlockListUnavailableError,
  InvalidBlockListQueryError,
  listBlocks,
  parseBlockListQuery,
} from "@/lib/block-list";

export type {
  BlockSummary,
  BlocksPage,
  BlocksResponse,
} from "@/lib/block-list";

export async function GET(request: NextRequest) {
  try {
    const query = parseBlockListQuery(request.nextUrl.searchParams);
    return NextResponse.json(await listBlocks(query));
  } catch (error) {
    if (error instanceof InvalidBlockListQueryError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error fetching block list:", error);
    return NextResponse.json(
      {
        error:
          error instanceof BlockListUnavailableError
            ? "Block list unavailable"
            : "Internal server error",
      },
      { status: error instanceof BlockListUnavailableError ? 503 : 500 },
    );
  }
}
