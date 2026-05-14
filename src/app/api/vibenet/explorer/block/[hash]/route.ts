import { NextResponse } from "next/server";
import { createPublicClient, defineChain, http } from "viem";

const rpcUrl = process.env.VIBESCAN_RPC_HTTP_URL ?? "http://localhost:8545";
const chainId = Number(process.env.VIBESCAN_CHAIN_ID ?? "84538453");

function getClient() {
  return createPublicClient({
    chain: defineChain({
      id: chainId,
      name: "vibenet",
      nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
      rpcUrls: { default: { http: [rpcUrl] } },
    }),
    transport: http(rpcUrl),
  });
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ hash: string }> },
) {
  const { hash } = await params;
  try {
    const client = getClient();
    // Accepts block hash or block number
    const block =
      hash.startsWith("0x") && hash.length === 66
        ? await client.getBlock({
            blockHash: hash as `0x${string}`,
            includeTransactions: false,
          })
        : await client.getBlock({
            blockNumber: BigInt(hash),
            includeTransactions: false,
          });

    if (!block) {
      return NextResponse.json({ error: "Block not found" }, { status: 404 });
    }
    // Serialize bigints as hex strings (matching go-ethereum RPC format)
    return NextResponse.json({
      number: `0x${block.number?.toString(16)}`,
      hash: block.hash,
      parentHash: block.parentHash,
      timestamp: `0x${block.timestamp.toString(16)}`,
      miner: block.miner,
      gasUsed: `0x${block.gasUsed.toString(16)}`,
      gasLimit: `0x${block.gasLimit.toString(16)}`,
      baseFeePerGas: block.baseFeePerGas
        ? `0x${block.baseFeePerGas.toString(16)}`
        : null,
      transactions: block.transactions,
    });
  } catch (e) {
    const msg = String(e);
    if (msg.includes("not found") || msg.includes("null")) {
      return NextResponse.json({ error: "Block not found" }, { status: 404 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
