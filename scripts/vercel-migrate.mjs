import { spawnSync } from "node:child_process";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.log("[vercel-migrate] DATABASE_URL not set; skipping database migrations.");
  process.exit(0);
}

function runPrisma(args) {
  const isWin = process.platform === "win32";
  return spawnSync(isWin ? "npx.cmd" : "npx", ["prisma", ...args], {
    encoding: "utf8",
    stdio: ["inherit", "pipe", "pipe"],
  });
}

const deploy = runPrisma(["migrate", "deploy"]);
if (deploy.stdout) process.stdout.write(deploy.stdout);
if (deploy.stderr) process.stderr.write(deploy.stderr);

if (deploy.status === 0) {
  process.exit(0);
}

const combined = `${deploy.stdout ?? ""}\n${deploy.stderr ?? ""}`;
// Handle initial migration transition on databases previously synced with `prisma db push`
if (combined.includes("P3005")) {
  console.log("[vercel-migrate] Detected pre-migration database (P3005). Baselining 0001_init...");
  const baseline = runPrisma(["migrate", "resolve", "--applied", "0001_init"]);
  if (baseline.stdout) process.stdout.write(baseline.stdout);
  if (baseline.stderr) process.stderr.write(baseline.stderr);
  if (baseline.status !== 0) {
    process.exit(baseline.status ?? 1);
  }

  const retryDeploy = runPrisma(["migrate", "deploy"]);
  if (retryDeploy.stdout) process.stdout.write(retryDeploy.stdout);
  if (retryDeploy.stderr) process.stderr.write(retryDeploy.stderr);
  process.exit(retryDeploy.status ?? 1);
}

process.exit(deploy.status ?? 1);
