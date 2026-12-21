// Usage: npm run version:bump -- 0.3.0
// Keeps package.json, package-lock.json, tauri.conf.json and Cargo.toml versions in sync.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const next = (process.argv[2] ?? "").replace(/^v/, "").trim();

if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(next)) {
  console.error("用法: npm run version:bump -- 0.3.0");
  process.exit(1);
}

const pkgPath = join(root, "package.json");
const lockPath = join(root, "package-lock.json");
const confPath = join(root, "src-tauri", "tauri.conf.json");
const cargoPath = join(root, "src-tauri", "Cargo.toml");

const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
const prev = pkg.version;
if (prev === next) {
  console.log(`版本已经是 ${next}`);
  process.exit(0);
}
pkg.version = next;
writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

const lock = JSON.parse(readFileSync(lockPath, "utf8"));
lock.version = next;
if (lock.packages && lock.packages[""]) lock.packages[""].version = next;
writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);

const conf = JSON.parse(readFileSync(confPath, "utf8"));
conf.version = next;
writeFileSync(confPath, `${JSON.stringify(conf, null, 2)}\n`);

const cargo = readFileSync(cargoPath, "utf8");
const cargoNext = cargo.replace(
  /(\[package\][\s\S]*?\nversion\s*=\s*")[^"]+(")/,
  `$1${next}$2`
);
if (!cargoNext.includes(`version = "${next}"`)) {
  console.error("未能在 Cargo.toml 的 [package] 段更新版本号");
  process.exit(1);
}
writeFileSync(cargoPath, cargoNext);

console.log(`版本已更新: ${prev} -> ${next}`);
console.log("下一步: git commit -am \"release: v" + next + "\" && git tag v" + next + " && git push --follow-tags");