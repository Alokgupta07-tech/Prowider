import { execFileSync } from "node:child_process";
if (process.env.VERCEL_ENV === "production") {
  for (const [name, size] of [
    ["DATABASE_URL", 1],
    ["TEST_ADMIN_PASSWORD", 12],
    ["WEBHOOK_SECRET", 32],
    ["SESSION_SECRET", 32],
  ]) {
    if ((process.env[name]?.length ?? 0) < size)
      throw Error("Set " + name + " in the production environment");
  }
  for (const args of [[], ["--seed"]])
    execFileSync(process.execPath, ["database/run.mjs", ...args], {
      stdio: "inherit",
    });
}
