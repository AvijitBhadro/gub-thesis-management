import { PrismaLibSql } from "@prisma/adapter-libsql";

// Setup scripts target Turso only when TURSO_DATABASE_URL is set; otherwise they keep using DATABASE_URL.
export function tursoTarget() {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  if (!url) return null;
  let label = url;
  try {
    const parsed = new URL(url);
    label = parsed.protocol === "file:" ? url : `${parsed.protocol}//${parsed.host}`;
  } catch {
    // Show the raw value if it is not a URL; it never contains the token.
  }
  return {
    label: `Turso ${label}`,
    adapter: new PrismaLibSql({ url, authToken: process.env.TURSO_AUTH_TOKEN?.trim() }),
  };
}
