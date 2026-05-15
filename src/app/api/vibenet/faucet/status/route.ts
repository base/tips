import { NextResponse } from "next/server";
import {
  getAddrCooldownSecs,
  getContractAddress,
  getDripWei,
  getFaucetAddress,
  getIpCooldownSecs,
  getPublicClient,
  getUsdvDripUnits,
} from "@/lib/vibenet/faucet";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const address = getFaucetAddress();
    const client = getPublicClient();
    const balance = await client.getBalance({ address });
    const [usdvAddress, nfvAddress] = await Promise.all([
      getContractAddress("usdv"),
      getContractAddress("nfv"),
    ]);

    return NextResponse.json({
      address,
      chain_id: client.chain.id,
      drip_wei: getDripWei().toString(),
      balance_wei: balance.toString(),
      ip_cooldown_secs: getIpCooldownSecs(),
      addr_cooldown_secs: getAddrCooldownSecs(),
      ...(usdvAddress && {
        usdv_address: usdvAddress,
        usdv_drip_units: getUsdvDripUnits().toString(),
      }),
      ...(nfvAddress && { nfv_address: nfvAddress }),
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
