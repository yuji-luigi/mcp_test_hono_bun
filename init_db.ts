import "dotenv/config";
import { SQL } from "bun";

const sqlFiles = [
  "./db_scripts/users.sql",
  "./db_scripts/chats.sql",
  "./db_scripts/messages.sql",
] as const;

async function main() {
  const databaseUri = process.env.DATABASE_URI;
  if (!databaseUri) {
    throw new Error("Missing env var: DATABASE_URI");
  }

  const pg = new SQL(databaseUri, { adapter: "postgres" });
  await pg.connect();
  console.log("connected");

  // Tagged templates parameterize `${...}` into `$1`, `$2`, ...
  // so executing a whole SQL script must use a raw/unsafe API.
  const begin = (pg as any).begin;
  if (typeof begin !== "function") {
    throw new Error("Bun SQL client does not expose a begin transaction API");
  }

  await begin.call(pg, async (tx: any) => {
    const execRaw =
      tx.unsafe ??
      tx.query ??
      tx.execute ??
      tx.exec ??
      (pg as any).unsafe ??
      (pg as any).query;

    if (typeof execRaw !== "function") {
      throw new Error(
        "Bun SQL client does not expose an unsafe/query/execute API",
      );
    }

    for (const filePath of sqlFiles) {
      const file = Bun.file(filePath);
      const query = await file.text();
      console.log(`running ${filePath}`);
      await execRaw.call(tx, query);
    }
  });

  console.log("database schema initialized");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
