import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Transactions",
  description: "Browse confirmed Base transactions from newest to oldest.",
};

export default function TransactionsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
