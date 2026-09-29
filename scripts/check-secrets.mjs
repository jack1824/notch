// Refuses a push that would publish a secret. Reads the secret-grade values in .env.local
// (keys, secrets, tokens, passwords, the Supabase project URL and JWKS URL) and every URL in
// .mcp.json, then looks for them in the commits that are not on origin yet. Prints only
// variable names, never values, and exits 1 on any match.
//
//   node scripts/check-secrets.mjs && git push
//
// Public identifiers (NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME, NEXT_PUBLIC_SITE_URL) are skipped:
// they appear in every page the app serves, and a short one like "notch" also matches
// ordinary words in the code.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const SECRET_NAME = /(KEY|SECRET|TOKEN|PASSWORD|SUPABASE_URL|JWKS)/;
const PUBLIC_NAMES = new Set(["NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME", "NEXT_PUBLIC_SITE_URL"]);

const secrets = new Map();

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    const [, name, raw] = match;
    const value = raw.trim().replace(/^["']|["']$/g, "");
    if (value && SECRET_NAME.test(name) && !PUBLIC_NAMES.has(name)) secrets.set(name, value);
  }
}

if (existsSync(".mcp.json")) {
  const servers = JSON.parse(readFileSync(".mcp.json", "utf8")).mcpServers ?? {};
  for (const [name, server] of Object.entries(servers)) {
    if (server.url) secrets.set(`.mcp.json ${name} url`, server.url);
  }
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

let range = "HEAD";
try {
  git("rev-parse", "--verify", "--quiet", "origin/main");
  range = "origin/main..HEAD";
} catch {
  // No remote branch yet: check the whole history.
}

const patch = git("log", "-p", "--format=%H", range);
const leaks = [...secrets].filter(([, value]) => patch.includes(value)).map(([name]) => name);

if (leaks.length > 0) {
  console.error(`Push blocked: ${leaks.join(", ")} found in ${range}. Remove it before pushing.`);
  process.exit(1);
}
console.log(`No secrets in ${range} (${secrets.size} values checked).`);
