import { execSync } from "node:child_process";

const dbUrl = process.env.DATABASE_URL || "";
const isPostgres =
  dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://");

const schemaPath = isPostgres
  ? "prisma/schema.postgresql.prisma"
  : "prisma/schema.prisma";

console.log(
  `[CivicPulse Build] Database provider detected: ${
    isPostgres ? "postgresql" : "sqlite"
  }`
);
if (process.env.VERCEL === "1" && !isPostgres) {
  console.warn(
    "[CivicPulse Build] WARNING: Running on Vercel without a PostgreSQL DATABASE_URL. Data in SQLite (/tmp) will NOT persist across deployments or cold starts. Attach Supabase Postgres and redeploy."
  );
}

execSync(`npx prisma generate --schema=${schemaPath}`, {
  stdio: "inherit",
});
execSync("npx next build", {
  stdio: "inherit",
});
