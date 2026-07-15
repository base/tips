import type { Metadata } from "next";

interface TransactionLayoutProps {
  children: React.ReactNode;
  params: Promise<{ hash: string }>;
}

function shortHash(hash: string): string {
  return `${hash.slice(0, 10)}...${hash.slice(-8)}`;
}

export async function generateMetadata({
  params,
}: TransactionLayoutProps): Promise<Metadata> {
  const { hash } = await params;
  const label = shortHash(hash);

  return {
    title: `Transaction ${label}`,
    description: `Inspect audit events and on-chain status for Base transaction ${hash}.`,
  };
}

export default function TransactionLayout({
  children,
}: TransactionLayoutProps) {
  return children;
}
