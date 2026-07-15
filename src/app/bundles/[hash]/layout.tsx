import type { Metadata } from "next";

interface BundleLayoutProps {
  children: React.ReactNode;
  params: Promise<{ hash: string }>;
}

function shortHash(hash: string): string {
  return `${hash.slice(0, 10)}...${hash.slice(-8)}`;
}

export async function generateMetadata({
  params,
}: BundleLayoutProps): Promise<Metadata> {
  const { hash } = await params;
  const label = shortHash(hash);

  return {
    title: `Bundle ${label}`,
    description: `Inspect bundle history and simulation data for Base bundle ${hash}.`,
  };
}

export default function BundleLayout({ children }: BundleLayoutProps) {
  return children;
}
