import Link from "next/link";
import type { BlockSummary } from "@/lib/block-list";
import {
  formatAction,
  formatAge,
  formatEth,
  formatGwei,
  formatInteger,
  type NumericValue,
  shortAddress,
  shortHash,
} from "@/lib/explorer-format";

export interface TransactionTableItem {
  hash: string;
  blockNumber: NumericValue;
  transactionIndex?: NumericValue;
  blockTimestamp: NumericValue;
  from: string;
  to: string | null;
  input?: string | null;
  value: NumericValue;
  transactionFee: NumericValue;
}

function TableHeader({ children }: { children: React.ReactNode }) {
  return (
    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 whitespace-nowrap">
      {children}
    </th>
  );
}

export function BlockTable({ blocks }: { blocks: BlockSummary[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-sm">
        <thead className="border-b border-gray-200 bg-gray-50">
          <tr>
            <TableHeader>Block</TableHeader>
            <TableHeader>Age</TableHeader>
            <TableHeader>Txn</TableHeader>
            <TableHeader>Gas Used</TableHeader>
            <TableHeader>Gas Limit</TableHeader>
            <TableHeader>Base Fee</TableHeader>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {blocks.map((block) => (
            <tr key={block.hash} className="hover:bg-gray-50">
              <td className="px-4 py-3">
                <Link
                  href={`/block/${block.number}`}
                  className="font-medium text-blue-600 hover:underline"
                >
                  #{formatInteger(block.number)}
                </Link>
                <div className="mt-0.5 font-mono text-xs text-gray-400">
                  {shortHash(block.hash)}
                </div>
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-gray-600">
                {formatAge(block.timestamp)}
              </td>
              <td className="px-4 py-3 text-gray-700">
                {formatInteger(block.transactionCount)}
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                {formatInteger(block.gasUsed)}
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                {formatInteger(block.gasLimit)}
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                {formatGwei(block.baseFeePerGas)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TransactionTable({
  transactions,
  emptyMessage = "No transactions found",
}: {
  transactions: TransactionTableItem[];
  emptyMessage?: string;
}) {
  if (transactions.length === 0) {
    return (
      <div className="py-12 text-center text-gray-500">{emptyMessage}</div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1040px] text-sm">
        <thead className="border-b border-gray-200 bg-gray-50">
          <tr>
            <TableHeader>Transaction Hash</TableHeader>
            <TableHeader>Action</TableHeader>
            <TableHeader>Block</TableHeader>
            <TableHeader>Age</TableHeader>
            <TableHeader>From</TableHeader>
            <TableHeader>To</TableHeader>
            <TableHeader>Amount</TableHeader>
            <TableHeader>Txn Fee</TableHeader>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {transactions.map((transaction) => (
            <tr key={transaction.hash} className="hover:bg-gray-50">
              <td className="px-4 py-3">
                <Link
                  href={`/txn/${transaction.hash}`}
                  className="font-mono text-blue-600 hover:underline"
                  title={transaction.hash}
                >
                  {shortHash(transaction.hash)}
                </Link>
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                {formatAction(transaction.input, transaction.to)}
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <Link
                  href={`/block/${String(transaction.blockNumber)}`}
                  className="text-blue-600 hover:underline"
                >
                  #{formatInteger(transaction.blockNumber)}
                </Link>
                {transaction.transactionIndex !== undefined && (
                  <div className="mt-0.5 text-xs text-gray-400">
                    Index {formatInteger(transaction.transactionIndex)}
                  </div>
                )}
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-gray-600">
                {formatAge(transaction.blockTimestamp)}
              </td>
              <td
                className="px-4 py-3 font-mono text-xs text-gray-600"
                title={transaction.from}
              >
                {shortAddress(transaction.from)}
              </td>
              <td
                className="px-4 py-3 font-mono text-xs text-gray-600"
                title={transaction.to ?? undefined}
              >
                {shortAddress(transaction.to)}
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                {formatEth(transaction.value)}
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                {formatEth(transaction.transactionFee)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
