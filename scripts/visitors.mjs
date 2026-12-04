// Print everyone who typed a name into the match menu: npm run visitors
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const path = process.env.ROOKIE_DB_PATH || join(process.cwd(), ".data", "rookie.db");
if (!existsSync(path)) {
  console.log(`No visitors yet (${path} doesn't exist).`);
  process.exit(0);
}
const rows = new DatabaseSync(path, { readOnly: true })
  .prepare("SELECT name, visits, first_seen, last_seen FROM visitors ORDER BY last_seen DESC").all();
console.table(rows);
console.log(`${rows.length} people, ${rows.reduce((n, r) => n + r.visits, 0)} visits`);
