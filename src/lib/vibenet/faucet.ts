import { readFile } from "node:fs/promises";
import {
  type Address,
  createPublicClient,
  createWalletClient,
  defineChain,
  type Hex,
  http,
  parseEther,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

// Rate limiting: last drip timestamp per IP / per address, per asset.
// Module-level state — resets on container restart (intentional for devnet).
const ipCooldowns = new Map<string, Map<string, number>>(); // asset → ip → ts
const addrCooldowns = new Map<string, Map<string, number>>(); // asset → addr → ts

function cooldownMap(store: Map<string, Map<string, number>>, asset: string) {
  let m = store.get(asset);
  if (!m) {
    m = new Map();
    store.set(asset, m);
  }
  return m;
}

export function checkCooldown(
  asset: string,
  ip: string,
  address: string,
  ipSecs: number,
  addrSecs: number,
): string | null {
  const now = Date.now() / 1000;
  const ipMap = cooldownMap(ipCooldowns, asset);
  const addrMap = cooldownMap(addrCooldowns, asset);

  const lastIp = ipMap.get(ip) ?? 0;
  const lastAddr = addrMap.get(address.toLowerCase()) ?? 0;

  if (now - lastIp < ipSecs) {
    const wait = Math.ceil(ipSecs - (now - lastIp));
    return `IP rate limited. Try again in ${wait}s.`;
  }
  if (now - lastAddr < addrSecs) {
    const wait = Math.ceil(addrSecs - (now - lastAddr));
    return `Address rate limited. Try again in ${wait}s.`;
  }
  return null;
}

export function recordDrip(asset: string, ip: string, address: string) {
  const now = Date.now() / 1000;
  cooldownMap(ipCooldowns, asset).set(ip, now);
  cooldownMap(addrCooldowns, asset).set(address.toLowerCase(), now);
}

function getChain() {
  const chainId = Number(process.env.VIBENET_FAUCET_CHAIN_ID ?? "84538453");
  const rpcUrl = process.env.VIBENET_FAUCET_RPC_URL ?? "http://localhost:8545";
  return defineChain({
    id: chainId,
    name: "vibenet",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
  });
}

function getAccount() {
  const pk = process.env.VIBENET_FAUCET_PRIVATE_KEY;
  if (!pk) throw new Error("VIBENET_FAUCET_PRIVATE_KEY is not set");
  return privateKeyToAccount(pk as Hex);
}

export function getPublicClient() {
  const chain = getChain();
  return createPublicClient({ chain, transport: http() });
}

export function getWalletClient() {
  const chain = getChain();
  return createWalletClient({
    account: getAccount(),
    chain,
    transport: http(),
  });
}

export function getFaucetAddress(): Address {
  return getAccount().address;
}

export function getDripWei(): bigint {
  return BigInt(
    process.env.VIBENET_FAUCET_DRIP_WEI ?? String(parseEther("0.1")),
  );
}

export function getUsdvDripUnits(): bigint {
  return BigInt(process.env.VIBENET_FAUCET_USDV_DRIP_UNITS ?? "1000000000");
}

export function getIpCooldownSecs(): number {
  return Number(process.env.VIBENET_FAUCET_IP_COOLDOWN_SECS ?? "3600");
}

export function getAddrCooldownSecs(): number {
  return Number(process.env.VIBENET_FAUCET_ADDR_COOLDOWN_SECS ?? "3600");
}

export async function getContractAddress(
  name: string,
): Promise<Address | null> {
  const path =
    process.env.VIBENET_FAUCET_CONTRACTS_PATH ?? "/shared/contracts.json";
  try {
    const raw = await readFile(path, "utf8");
    const contracts = JSON.parse(raw) as Record<string, string>;
    const addr = contracts[name];
    return addr ? (addr as Address) : null;
  } catch {
    return null;
  }
}

export function clientIp(req: Request): string {
  return (
    req.headers.get("x-real-ip") ??
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}
