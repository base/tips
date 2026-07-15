import {
  GetObjectCommand,
  ListObjectsV2Command,
  S3Client,
  type S3ClientConfig,
} from "@aws-sdk/client-s3";
import type {
  BlockData,
  BundleEvent,
  BundleHistory,
  RejectedTransaction,
  TransactionMetadata,
} from "@/lib/transaction-data";

function createS3Client(): S3Client {
  const configType = process.env.TIPS_UI_S3_CONFIG_TYPE || "aws";
  const region = process.env.TIPS_UI_AWS_REGION || "us-east-1";

  if (configType === "manual") {
    const config: S3ClientConfig = {
      region,
      forcePathStyle: true,
    };

    if (process.env.TIPS_UI_S3_ENDPOINT) {
      config.endpoint = process.env.TIPS_UI_S3_ENDPOINT;
    }

    if (
      process.env.TIPS_UI_S3_ACCESS_KEY_ID &&
      process.env.TIPS_UI_S3_SECRET_ACCESS_KEY
    ) {
      config.credentials = {
        accessKeyId: process.env.TIPS_UI_S3_ACCESS_KEY_ID,
        secretAccessKey: process.env.TIPS_UI_S3_SECRET_ACCESS_KEY,
      };
    }

    return new S3Client(config);
  }

  return new S3Client({ region });
}

const s3Client = createS3Client();
const BUCKET_NAME = process.env.TIPS_UI_S3_BUCKET_NAME || "tips";

async function getObjectContent(key: string): Promise<string | null> {
  try {
    const response = await s3Client.send(
      new GetObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
      }),
    );
    return (await response.Body?.transformToString()) || null;
  } catch {
    return null;
  }
}

export async function getTransactionMetadataByHash(
  hash: string,
): Promise<TransactionMetadata | null> {
  const content = await getObjectContent(`transactions/by_hash/${hash}`);
  if (!content) return null;

  try {
    return JSON.parse(content) as TransactionMetadata;
  } catch (error) {
    console.error(
      `Failed to parse transaction metadata for hash ${hash}:`,
      error,
    );
    return null;
  }
}

export async function getBundleHistory(
  bundleKey: string,
): Promise<BundleHistory | null> {
  try {
    const listResponse = await s3Client.send(
      new ListObjectsV2Command({
        Bucket: BUCKET_NAME,
        Prefix: `bundles/${bundleKey}/`,
      }),
    );
    const keys = listResponse.Contents?.map((obj) => obj.Key).filter(
      Boolean,
    ) as string[];
    if (!keys || keys.length === 0) return null;

    const history: BundleEvent[] = [];
    for (const key of keys) {
      const content = await getObjectContent(key);
      if (!content) continue;
      try {
        history.push(JSON.parse(content) as BundleEvent);
      } catch (error) {
        console.error(`Failed to parse event at ${key}:`, error);
      }
    }

    return { history };
  } catch (error) {
    console.error(`Failed to list bundle history for ${bundleKey}:`, error);
    return null;
  }
}

export async function getBlockFromCache(
  blockHash: string,
): Promise<BlockData | null> {
  const content = await getObjectContent(`blocks/${blockHash}`);
  if (!content) return null;

  try {
    const parsed = JSON.parse(content);
    return {
      ...parsed,
      number: BigInt(parsed.number),
      timestamp: BigInt(parsed.timestamp),
      gasUsed: BigInt(parsed.gasUsed),
      gasLimit: BigInt(parsed.gasLimit),
      baseFeePerGas:
        parsed.baseFeePerGas === null || parsed.baseFeePerGas === undefined
          ? null
          : BigInt(parsed.baseFeePerGas),
      transactions: parsed.transactions.map(
        (tx: { gasLimit?: string; [key: string]: unknown }) => ({
          ...tx,
          blockHash: String(tx.blockHash ?? parsed.hash ?? blockHash),
          blockNumber: BigInt(tx.blockNumber ?? parsed.number),
          blockTimestamp: BigInt(tx.blockTimestamp ?? parsed.timestamp),
          input: String(tx.input ?? "0x"),
          value: BigInt(String(tx.value ?? "0")),
          gasLimit: BigInt(tx.gasLimit ?? "0"),
          gasUsed:
            tx.gasUsed === null || tx.gasUsed === undefined
              ? null
              : BigInt(tx.gasUsed as string),
          effectiveGasPrice:
            tx.effectiveGasPrice === null || tx.effectiveGasPrice === undefined
              ? null
              : BigInt(tx.effectiveGasPrice as string),
          transactionFee:
            tx.transactionFee === null || tx.transactionFee === undefined
              ? null
              : BigInt(tx.transactionFee as string),
          meterBundleResponse: tx.meterBundleResponse ?? null,
        }),
      ),
    } as BlockData;
  } catch (error) {
    console.error(`Failed to parse block data for hash ${blockHash}:`, error);
    return null;
  }
}

interface RejectedTransactionSummary {
  blockNumber: number;
  txHash: string;
}

export async function listRejectedTransactions(
  limit = 100,
): Promise<RejectedTransactionSummary[]> {
  try {
    const response = await s3Client.send(
      new ListObjectsV2Command({
        Bucket: BUCKET_NAME,
        Prefix: "rejected/",
        MaxKeys: limit,
      }),
    );

    const summaries: RejectedTransactionSummary[] = [];
    for (const obj of response.Contents || []) {
      if (!obj.Key) continue;
      const parts = obj.Key.split("/");
      if (parts.length !== 3) continue;
      const blockNumber = Number.parseInt(parts[1] ?? "", 10);
      const txHash = parts[2];
      if (Number.isNaN(blockNumber) || !txHash) continue;
      summaries.push({ blockNumber, txHash });
    }

    return summaries.sort((a, b) => b.blockNumber - a.blockNumber);
  } catch (error) {
    console.error("Failed to list rejected transactions:", error);
    return [];
  }
}

export async function getRejectedTransaction(
  blockNumber: number,
  txHash: string,
): Promise<RejectedTransaction | null> {
  const content = await getObjectContent(`rejected/${blockNumber}/${txHash}`);
  if (!content) return null;

  try {
    return JSON.parse(content) as RejectedTransaction;
  } catch (error) {
    console.error(
      `Failed to parse rejected transaction ${blockNumber}/${txHash}:`,
      error,
    );
    return null;
  }
}
