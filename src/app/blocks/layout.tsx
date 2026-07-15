import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Blocks",
  description: "Browse recent Base blocks and their execution data.",
};

export default function BlocksLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
