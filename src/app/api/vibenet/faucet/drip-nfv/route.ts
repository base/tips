import { NextResponse } from "next/server";
import { encodeFunctionData, isAddress, parseAbi } from "viem";
import {
  checkCooldown,
  clientIp,
  getAddrCooldownSecs,
  getContractAddress,
  getIpCooldownSecs,
  getPublicClient,
  getWalletClient,
  recordDrip,
} from "@/lib/vibenet/faucet";

export const dynamic = "force-dynamic";

const MINT_ABI = parseAbi([
  "function mint(address to) external returns (uint256)",
]);

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { address } = body as { address?: string };

  if (!address || !isAddress(address)) {
    return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  }

  const nfvAddress = await getContractAddress("nfv");
  if (!nfvAddress) {
    return NextResponse.json(
      { error: "NFV contract not yet deployed. Try again shortly." },
      { status: 503 },
    );
  }

  const ip = clientIp(req);
  const cooldownErr = checkCooldown(
    "nfv",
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
    const data = encodeFunctionData({
      abi: MINT_ABI,
      functionName: "mint",
      args: [address],
    });
    const hash = await wallet.sendTransaction({ to: nfvAddress, data });
    await publicClient.waitForTransactionReceipt({ hash });
    recordDrip("nfv", ip, address);
    return NextResponse.json({
      tx_hash: hash,
      to: address,
      nfv_address: nfvAddress,
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
