import { NextResponse } from "next/server";
import { createPublicClient, defineChain, http, isAddress } from "viem";
import { getAddressActivity } from "@/lib/vibenet/db";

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
  { params }: { params: Promise<{ addr: string }> },
) {
  const { addr } = await params;
  if (!isAddress(addr)) {
    return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  }

  try {
    const client = getClient();
    const [balance, code, nonce, activity] = await Promise.all([
      client.getBalance({ address: addr }),
      client.getCode({ address: addr }).catch(() => undefined),
      client.getTransactionCount({ address: addr }).catch(() => 0),
      Promise.resolve(getAddressActivity(addr)),
    ]);

    const codeBytes = code && code !== "0x" ? (code.length - 2) / 2 : 0;
    const isContract = codeBytes > 0;

    return NextResponse.json({
      address: addr,
      balance_wei: `0x${balance.toString(16)}`,
      nonce,
      is_contract: isContract,
      code_size: codeBytes,
      activity,
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
