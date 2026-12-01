// Assembles the deployable site in dist/ from a finished `next build` (output: 'standalone').
// Next leaves static assets and public/ out of .next/standalone on purpose; this copies them in.
// Run the result with: PORT=3000 HOSTNAME=127.0.0.1 node dist/server.js
import { cpSync, existsSync, rmSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const STANDALONE = ".next/standalone";
const OUT = "dist";

if (!existsSync(`${STANDALONE}/server.js`)) {
  console.error(`${STANDALONE}/server.js not found: run \`npm run build\` first.`);
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
cpSync(STANDALONE, OUT, { recursive: true });
cpSync(".next/static", `${OUT}/.next/static`, { recursive: true });
// Keep file dates: Next derives the ETag of public/ files from size + date, so unchanged images stay cached.
cpSync("public", `${OUT}/public`, { recursive: true, preserveTimestamps: true });
// The image optimizer cache is created at run time (the VPS points it at a shared folder).
rmSync(`${OUT}/.next/cache`, { recursive: true, force: true });

let commit = process.env.GITHUB_SHA ?? "";
if (!commit) {
  try {
    commit = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  } catch {
    commit = "unknown";
  }
}
writeFileSync(`${OUT}/BUILD_INFO.json`, JSON.stringify({ commit, builtAt: new Date().toISOString(), node: process.version }, null, 2) + "\n");
console.log(`Packaged ${OUT}/ (commit ${commit.slice(0, 8)}).`);
