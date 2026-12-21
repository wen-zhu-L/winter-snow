// Usage: node scripts/publish-gitee-update.mjs [--dry-run]
// Publishes latest.json + NSIS installer to the Gitee `updates` branch.
// Local run uses regular Git credentials; CI can set GITEE_TOKEN.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dryRun = process.argv.includes("--dry-run");
const repo = (process.env.GITEE_REPO ?? "wen-zhu-L/winter-snow").trim();
if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
  console.error("GITEE_REPO 格式应为 <用户名>/<仓库名>");
  process.exit(1);
}

const conf = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8"));
const version = String(conf.version ?? "").trim();
if (!version) {
  console.error("tauri.conf.json 缺少 version");
  process.exit(1);
}

const bundleDir = join(root, "src-tauri", "target", "release", "bundle", "nsis");
const exeName = `WinterSnow_${version}_x64-setup.exe`;
const exePath = join(bundleDir, exeName);
const sigPath = `${exePath}.sig`;
if (!existsSync(exePath) || !existsSync(sigPath)) {
  console.error(`找不到构建产物：${exePath} 或 ${sigPath}`);
  console.error("请先运行 npm run tauri:build，并确认 createUpdaterArtifacts 已开启且签名私钥已配置。");
  process.exit(1);
}

const signature = readFileSync(sigPath, "utf8").trim();
const baseUrl = `https://gitee.com/${repo}/raw/updates`;
const url = `${baseUrl}/${exeName}`;
const manifest = {
  version,
  notes: (process.env.RELEASE_NOTES ?? `WinterSnow v${version}`).trim(),
  pub_date: new Date().toISOString(),
  platforms: {
    "windows-x86_64": { signature, url },
    "windows-x86_64-nsis": { signature, url },
  },
};
const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
const size = statSync(exePath).size;

console.log(`版本: ${version}`);
console.log(`安装包: ${exeName} (${size} bytes)`);
console.log(`更新清单: ${baseUrl}/latest.json`);
if (size > 10 * 1024 * 1024) {
  console.warn("警告：安装包超过 10 MB，Gitee 公开仓库的 raw 文件下载可能需要登录，自动更新会失败。");
}
if (dryRun) {
  console.log(manifestText);
  process.exit(0);
}

const stage = mkdtempSync(join(tmpdir(), "wintersnow-gitee-update-"));
const clean = (s) => String(s ?? "").replace(/\r/g, "");
try {
  copyFileSync(exePath, join(stage, exeName));
  // Fixed-name copy for a convenient always-latest human download link.
  copyFileSync(exePath, join(stage, "WinterSnow_x64-setup.exe"));
  writeFileSync(join(stage, "latest.json"), manifestText);

  const runGit = (args, extraEnv = {}) =>
    execFileSync("git", ["-C", stage, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0", ...extraEnv },
    });

  runGit(["init", "-q"]);
  runGit(["checkout", "-q", "-b", "updates"]);
  runGit(["add", "--", exeName, "WinterSnow_x64-setup.exe", "latest.json"]);
  runGit([
    "-c",
    "user.name=WenZhu",
    "-c",
    "user.email=96604166+wen-zhu-L@users.noreply.github.com",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-q",
    "-m",
    `update: WinterSnow v${version}`,
  ]);

  let remote = `https://gitee.com/${repo}.git`;
  const token = (process.env.GITEE_TOKEN ?? "").trim();
  const pushEnv = { GCM_INTERACTIVE: "never" };
  if (token) {
    const user = (process.env.GITEE_USERNAME ?? repo.split("/")[0]).trim();
    remote = `https://${encodeURIComponent(user)}:${encodeURIComponent(token)}@gitee.com/${repo}.git`;
  }
  const pushArgs = [];
  if (process.env.GITEE_INSECURE === "1") pushArgs.push("-c", "http.sslVerify=false");

  try {
    runGit([...pushArgs, "push", "--force", remote, "HEAD:refs/heads/updates"], pushEnv);
  } catch (err) {
    let msg = `${err?.stdout ?? ""}${err?.stderr ?? ""}${err?.message ?? ""}`;
    if (token) msg = msg.split(token).join("***").split(encodeURIComponent(token)).join("***");
    console.error("推送到 Gitee 失败：");
    console.error(clean(msg).trim() || "未知错误");
    process.exit(1);
  }
  console.log(`已发布到 Gitee ${repo} 的 updates 分支`);
  console.log(`固定下载地址: ${baseUrl}/WinterSnow_x64-setup.exe`);
} finally {
  rmSync(stage, { recursive: true, force: true });
}