import "server-only";

import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "@/generated/prisma/client";

type LibSqlConfig = ConstructorParameters<typeof PrismaLibSql>[0];
type LibSqlClient = ReturnType<PrismaLibSql["createClient"]>;

// Locally, one process queues every transaction, so they never overlap. On Vercel several
// function instances share one Turso database. Opening every transaction in "write" mode
// (BEGIN IMMEDIATE) keeps the same one-at-a-time behaviour across instances, so capacity,
// roster and approval checks never read a state that another request is about to change.
class SerializedPrismaLibSql extends PrismaLibSql {
  override createClient(config: LibSqlConfig): LibSqlClient {
    const client = super.createClient(config);
    const begin = client.transaction.bind(client);
    client.transaction = () => begin("write");
    return client;
  }
}

function createAdapter() {
  // Trim: values pasted into a dashboard often carry an invisible trailing space or newline.
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (tursoUrl) {
    return new SerializedPrismaLibSql({ url: tursoUrl, authToken: process.env.TURSO_AUTH_TOKEN?.trim() });
  }
  // A local file database cannot persist on Vercel, so fail loudly instead of losing writes.
  if (process.env.VERCEL) throw new Error("TURSO_DATABASE_URL is not set for this Vercel deployment.");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  return new PrismaBetterSqlite3({ url });
}

function createPrismaClient() {
  return new PrismaClient({ adapter: createAdapter() });
}

// Reuse one client across hot reloads in development.
const globalForPrisma = globalThis as unknown as {
  prisma?: ReturnType<typeof createPrismaClient>;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
