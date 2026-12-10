import { readFileSync } from "node:fs";
import postgres from "postgres";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
const file = process.argv[2];
if (!url) throw new Error("DATABASE_URL is not set");
if (!file) throw new Error("Usage: node scripts/run-sql.mjs <file.sql>");

const sql = postgres(url, { ssl: "require", max: 1 });
try {
  await sql.begin((tx) => tx.unsafe(readFileSync(file, "utf8")));
  console.log(`Applied ${file}`);
} finally {
  await sql.end();
}
