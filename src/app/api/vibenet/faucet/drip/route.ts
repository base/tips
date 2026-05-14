import { NextResponse } from "next/server";
import { isAddress } from "viem";
import {
  checkCooldown,
  clientIp,
  getAddrCooldownSecs,
  getDripWei,
  getIpCooldownSecs,
  getPublicClient,
  getWalletClient,
  recordDrip,
} from "@/lib/vibenet/faucet";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { address } = body as { address?: string };

  if (!address || !isAddress(address)) {
    return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  }

  const ip = clientIp(req);
  const cooldownErr = checkCooldown(
    "eth",
    ip,
    address,
    getIpCooldownSecs(),
    getAddrCooldownSecs(),
  );
  if (cooldownErr) {
    return NextResponse.json({ error: cooldownErr }, { status: 429 });
  }

  try {
    const wallet = getWalletClient();
    const publicClient = getPublicClient();
    const hash = await wallet.sendTransaction({
      to: address,
      value: getDripWei(),
    });
    await publicClient.waitForTransactionReceipt({ hash });
    recordDrip("eth", ip, address);
    return NextResponse.json({
      tx_hash: hash,
      amount_wei: getDripWei().toString(),
      to: address,
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
