import { NextResponse } from "next/server";
import { encodeFunctionData, isAddress, parseAbi } from "viem";
import {
  checkCooldown,
  clientIp,
  getAddrCooldownSecs,
  getContractAddress,
  getIpCooldownSecs,
  getPublicClient,
  getUsdvDripUnits,
  getWalletClient,
  recordDrip,
} from "@/lib/vibenet/faucet";

export const dynamic = "force-dynamic";

const MINT_ABI = parseAbi([
  "function mint(address to, uint256 amount) external",
]);

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { address } = body as { address?: string };

  if (!address || !isAddress(address)) {
    return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  }

  const usdvAddress = await getContractAddress("usdv");
  if (!usdvAddress) {
    return NextResponse.json(
      { error: "USDV contract not yet deployed. Try again shortly." },
      { status: 503 },
    );
  }

  const ip = clientIp(req);
  const cooldownErr = checkCooldown(
    "usdv",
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
      args: [address, getUsdvDripUnits()],
    });
    const hash = await wallet.sendTransaction({ to: usdvAddress, data });
    await publicClient.waitForTransactionReceipt({ hash });
    recordDrip("usdv", ip, address);
    return NextResponse.json({
      tx_hash: hash,
      to: address,
      usdv_address: usdvAddress,
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
