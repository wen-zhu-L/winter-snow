// Usage: node scripts/set-updater-endpoint.mjs [gitee-owner/repo]
// Writes both update endpoints (Gitee primary, GitHub fallback) to tauri.conf.json.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const giteeRepo = (process.argv[2] ?? process.env.GITEE_REPO ?? "wen-zhu-L/winter-snow").trim();
const githubRepo = (process.env.GITHUB_REPO ?? "wen-zhu-L/winter-snow").trim();

for (const repo of [giteeRepo, githubRepo]) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    console.error("仓库格式应为 <用户名>/<仓库名>");
    process.exit(1);
  }
}

const confPath = join(root, "src-tauri", "tauri.conf.json");
const conf = JSON.parse(readFileSync(confPath, "utf8"));
const giteeEndpoint = `https://gitee.com/${giteeRepo}/raw/updates/latest.json`;
const githubEndpoint = `https://github.com/${githubRepo}/releases/latest/download/latest.json`;
conf.plugins ??= {};
conf.plugins.updater ??= {};
conf.plugins.updater.endpoints = [giteeEndpoint, githubEndpoint];
writeFileSync(confPath, `${JSON.stringify(conf, null, 2)}\n`);
console.log(`Gitee 更新地址: ${giteeEndpoint}`);
console.log(`GitHub 更新地址: ${githubEndpoint}`);