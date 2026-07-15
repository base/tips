import type { Metadata } from "next";
import { createPublicClient, type Hash, http } from "viem";
import { mainnet } from "viem/chains";

interface BlockLayoutProps {
  children: React.ReactNode;
  params: Promise<{ hash: string }>;
}

const RPC_URL = process.env.TIPS_UI_RPC_URL || "http://localhost:8545";

const client = createPublicClient({
  chain: mainnet,
  transport: http(RPC_URL),
});

function blockLabel(value: string): string {
  if (/^0x[0-9a-f]+$/i.test(value) && value.length < 66) {
    try {
      return `#${BigInt(value).toLocaleString()}`;
    } catch {
      return value;
    }
  }

  if (/^[0-9]+$/.test(value)) {
    return `#${Number(value).toLocaleString()}`;
  }

  return `${value.slice(0, 10)}...${value.slice(-8)}`;
}

async function blockNumberLabel(value: string): Promise<string> {
  try {
    const block = /^0x[0-9a-f]{64}$/i.test(value)
      ? await client.getBlock({ blockHash: value as Hash })
      : await client.getBlock({ blockNumber: BigInt(value) });
    return `#${block.number.toLocaleString()}`;
  } catch {
    return blockLabel(value);
  }
}

export async function generateMetadata({
  params,
}: BlockLayoutProps): Promise<Metadata> {
  const { hash } = await params;
  const label = await blockNumberLabel(hash);

  return {
    title: `Block ${label}`,
    description: `Inspect transactions, execution data, and event history for Base block ${label}.`,
  };
}

export default function BlockLayout({ children }: BlockLayoutProps) {
  return children;
}
