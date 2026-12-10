import { neon } from "@neondatabase/serverless";

// Rows are loosely typed; each caller maps the columns it selects into a typed shape.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;
export type Sql = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<Row[]>;

let client: Sql | undefined;

export function db(): Sql {
  if (!client) {
    const url = process.env["DATABASE_URL"];
    if (!url) throw new Error("DATABASE_URL is not configured");
    client = neon(url) as unknown as Sql;
  }
  return client;
}
