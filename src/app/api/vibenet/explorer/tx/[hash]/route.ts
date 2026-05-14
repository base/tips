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
    const [tx, receipt] = await Promise.all([
      client.getTransaction({ hash: hash as `0x${string}` }),
      client
        .getTransactionReceipt({ hash: hash as `0x${string}` })
        .catch(() => null),
    ]);

    if (!tx) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      hash: tx.hash,
      blockHash: tx.blockHash,
      blockNumber: tx.blockNumber ? `0x${tx.blockNumber.toString(16)}` : null,
      from: tx.from,
      to: tx.to,
      value: `0x${tx.value.toString(16)}`,
      gas: `0x${tx.gas.toString(16)}`,
      gasPrice: tx.gasPrice ? `0x${tx.gasPrice.toString(16)}` : "0x0",
      nonce: `0x${tx.nonce.toString(16)}`,
      input: tx.input,
      transactionIndex:
        tx.transactionIndex !== null
          ? `0x${tx.transactionIndex.toString(16)}`
          : null,
      status:
        receipt?.status === "success"
          ? 1
          : receipt?.status === "reverted"
            ? 0
            : undefined,
    });
  } catch (e) {
    const msg = String(e);
    if (msg.includes("not found") || msg.includes("null")) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 },
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
