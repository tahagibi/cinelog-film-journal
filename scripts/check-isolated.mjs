// Start the test process without deployment credentials, platform tags, or .env loading.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const home = mkdtempSync(join(tmpdir(), "cinelog-check-"));
try {
  const env = {
    HOME: home,
    PATH: process.env.PATH,
    TZ: "Europe/Istanbul",
    CI: "1",
    NODE_ENV: "test",
    CINELOG_ISOLATED: "1",
    VITE_SUPABASE_URL: "https://cinelog.example.invalid",
    VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture_only",
  };
  const result = spawnSync(
    process.execPath,
    ["node_modules/vitest/vitest.mjs", "run", "--maxWorkers=3", "--testTimeout=15000"],
    { stdio: "inherit", env },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(home, { recursive: true, force: true });
}
