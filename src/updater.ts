import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { relaunch } from "@tauri-apps/plugin-process";

declare const __APP_VERSION__: string;

type UpdateSource = "gitee" | "github";

interface UpdateInfo {
  version: string;
  currentVersion: string;
  body?: string;
  source: UpdateSource;
}

interface UpdateProgress {
  stage: "started" | "progress" | "finished";
  chunkLength: number;
  contentLength?: number | null;
}

const SOURCE_KEY = "updateSource";

function need<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
}

const card = need<HTMLDivElement>("uc-card");
const closeBtn = need<HTMLButtonElement>("uc-close");
const kicker = need<HTMLDivElement>("uc-kicker");
const titleEl = need<HTMLDivElement>("uc-title");
const subEl = need<HTMLDivElement>("uc-sub");
const notesEl = need<HTMLDivElement>("uc-notes");
const sourceEl = need<HTMLDivElement>("uc-source");
const progressEl = need<HTMLDivElement>("uc-progress");
const barEl = need<HTMLDivElement>("uc-bar");
const fillEl = need<HTMLDivElement>("uc-bar-fill");
const progressText = need<HTMLDivElement>("uc-progress-text");
const actionsEl = need<HTMLDivElement>("uc-actions");
const secondaryBtn = need<HTMLButtonElement>("uc-secondary");
const primaryBtn = need<HTMLButtonElement>("uc-primary");
const sourceBtns = Array.from(document.querySelectorAll<HTMLButtonElement>(".uc-source-btn"));

function loadSource(): UpdateSource {
  return localStorage.getItem(SOURCE_KEY) === "github" ? "github" : "gitee";
}

function sourceLabel(s: UpdateSource): string {
  return s === "github" ? "GitHub" : "Gitee";
}

let source: UpdateSource = loadSource();
let pending: UpdateInfo | null = null;
let open = false;
let busy = false;
let checking = false;
let autoChecked = false;
let checkSeq = 0;

function syncSourceUI(disabled = false): void {
  for (const btn of sourceBtns) {
    const active = btn.dataset.source === source;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-checked", active ? "true" : "false");
    btn.disabled = disabled;
  }
}

function showSource(disabled = false): void {
  sourceEl.hidden = false;
  syncSourceUI(disabled);
}

function showCard(): void {
  open = true;
  card.classList.remove("hidden");
}

function hideCard(): void {
  open = false;
  card.classList.add("hidden");
}

function setPrimary(label: string | null, action: (() => void) | null): void {
  if (!label || !action) {
    primaryBtn.hidden = true;
    primaryBtn.onclick = null;
    return;
  }
  primaryBtn.hidden = false;
  primaryBtn.disabled = false;
  primaryBtn.textContent = label;
  primaryBtn.onclick = action;
}

function setSecondary(label: string | null, action: (() => void) | null): void {
  if (!label || !action) {
    secondaryBtn.hidden = true;
    secondaryBtn.onclick = null;
    return;
  }
  secondaryBtn.hidden = false;
  secondaryBtn.disabled = false;
  secondaryBtn.textContent = label;
  secondaryBtn.onclick = action;
}

function formatBytes(n: number): string {
  if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${Math.max(0, Math.round(n))} B`;
}

function paintProgress(got: number, total: number, done: boolean, text?: string): void {
  progressEl.hidden = false;
  const indeterminate = !done && total <= 0;
  barEl.classList.toggle("indeterminate", indeterminate);
  const pct = done ? 100 : total > 0 ? Math.min(100, (got / total) * 100) : 0;
  fillEl.style.width = `${pct}%`;
  if (text) {
    progressText.textContent = text;
  } else if (total > 0) {
    progressText.textContent = `正在下载 ${Math.floor(pct)}% · ${formatBytes(got)} / ${formatBytes(total)}`;
  } else {
    progressText.textContent = `正在下载 ${formatBytes(got)}`;
  }
}

function errorText(err: unknown, from: UpdateSource): string {
  const raw = err instanceof Error ? err.message : String(err ?? "未知错误");
  const text = raw.trim() || "未知错误";
  const name = sourceLabel(from);
  const other = sourceLabel(from === "gitee" ? "github" : "gitee");
  if (text.includes("/OWNER/")) {
    return "还没有配置更新仓库地址：请检查更新源配置。";
  }
  if (/UnknownIssuer|certificate/i.test(text)) {
    return `无法验证 ${name} 更新服务器的 HTTPS 证书（网络可能被代理拦截），请检查网络，或切换到 ${other} 更新源后重试。\n${text}`;
  }
  if (/error sending request|timed? ?out|timeout|connect/i.test(text)) {
    return `无法连接到 ${name} 更新服务器，请检查网络，或切换到 ${other} 更新源后重试。\n${text}`;
  }
  if (/\b404\b|Not Found/i.test(text)) {
    return `${name} 上还没有可用的版本信息，请稍后再试，或切换到 ${other} 更新源。\n${text}`;
  }
  return text.length > 320 ? `${text.slice(0, 317)}…` : text;
}

function dismiss(): void {
  if (busy) return;
  checkSeq++;
  checking = false;
  pending = null;
  hideCard();
}

function renderChecking(from: UpdateSource = source): void {
  showCard();
  closeBtn.hidden = false;
  showSource(false);
  kicker.textContent = "软件更新";
  titleEl.textContent = "检查更新";
  subEl.textContent = `当前版本 v${__APP_VERSION__}，正在连接 ${sourceLabel(from)} 版本服务…`;
  notesEl.hidden = true;
  progressEl.hidden = true;
  actionsEl.hidden = true;
}

function renderUpToDate(from: UpdateSource = source): void {
  showCard();
  closeBtn.hidden = false;
  showSource(false);
  kicker.textContent = "软件更新";
  titleEl.textContent = "已是最新版本";
  subEl.textContent = `当前版本 v${__APP_VERSION__}，${sourceLabel(from)} 已是最新。`;
  notesEl.hidden = true;
  progressEl.hidden = true;
  actionsEl.hidden = false;
  setPrimary("好的", dismiss);
  setSecondary(null, null);
}

function renderAvailable(u: UpdateInfo): void {
  showCard();
  closeBtn.hidden = false;
  showSource(false);
  kicker.textContent = "发现新版本";
  titleEl.textContent = `WinterSnow v${u.version}`;
  subEl.textContent = `当前版本 v${u.currentVersion} · 更新源：${sourceLabel(u.source)}`;
  const notes = (u.body ?? "").trim();
  notesEl.hidden = !notes;
  notesEl.textContent = notes || "新版本已发布，建议更新。";
  progressEl.hidden = true;
  actionsEl.hidden = false;
  setPrimary("立即更新", () => void installUpdate());
  setSecondary("稍后", dismiss);
}

function renderError(heading: string, err: unknown, from: UpdateSource = source): void {
  showCard();
  closeBtn.hidden = false;
  showSource(false);
  kicker.textContent = "软件更新";
  titleEl.textContent = heading;
  subEl.textContent = `更新源：${sourceLabel(from)}，请检查网络连接后重试。`;
  notesEl.hidden = false;
  notesEl.textContent = errorText(err, from);
  progressEl.hidden = true;
  actionsEl.hidden = false;
  setPrimary("重试", () => void checkForUpdates(true));
  setSecondary("关闭", dismiss);
}

async function installUpdate(): Promise<void> {
  if (!pending || busy) return;
  const u = pending;
  busy = true;
  checkSeq++;
  checking = false;
  closeBtn.hidden = true;
  sourceEl.hidden = true;
  kicker.textContent = "正在更新";
  titleEl.textContent = `WinterSnow v${u.version}`;
  subEl.textContent = "下载完成后会自动安装并重启，请稍候。";
  notesEl.hidden = true;
  actionsEl.hidden = true;
  paintProgress(0, 0, false, "正在连接下载服务器…");

  let total = 0;
  let got = 0;
  let unlisten: UnlistenFn | null = null;
  try {
    unlisten = await listen<UpdateProgress>("update-progress", (ev) => {
      const p = ev.payload;
      if (p.stage === "started") {
        total = p.contentLength ?? 0;
        got = p.chunkLength ?? 0;
        paintProgress(got, total, false);
      } else if (p.stage === "progress") {
        got += p.chunkLength;
        paintProgress(got, total, false);
      } else {
        paintProgress(1, 1, true, "下载完成，正在安装更新…");
      }
    });
    await invoke("install_update");
    // On Windows the app normally exits as soon as the installer launches.
    // Reaching here means the installer finished/returned: relaunch on other platforms too.
    pending = null;
    paintProgress(1, 1, true, "更新已安装，正在重启…");
    await relaunch();
  } catch (err) {
    busy = false;
    pending = null;
    renderError("更新失败", err, u.source);
  } finally {
    if (unlisten) unlisten();
  }
}

async function checkForUpdates(manual = true): Promise<void> {
  if (busy) return;
  if (!manual) {
    if (autoChecked) return;
    autoChecked = true;
  } else {
    autoChecked = true;
  }
  const seq = ++checkSeq;
  const chosen = source;
  checking = true;
  pending = null;
  if (manual) renderChecking(chosen);

  try {
    const update = await invoke<UpdateInfo | null>("check_update", { source: chosen });
    if (seq !== checkSeq) return;
    checking = false;
    if (!update) {
      if (manual) renderUpToDate(chosen);
      return;
    }
    pending = update;
    renderAvailable(update);
  } catch (err) {
    if (seq !== checkSeq) return;
    checking = false;
    if (manual) renderError("检查更新失败", err, chosen);
    // Silent startup check: ignore offline/404 failures so it never bothers the user.
  }
}

for (const btn of sourceBtns) {
  btn.addEventListener("click", () => {
    if (busy) return;
    const next = btn.dataset.source;
    if (next !== "gitee" && next !== "github") return;
    if (next === source) return;
    source = next;
    localStorage.setItem(SOURCE_KEY, source);
    if (open) {
      void checkForUpdates(true);
    } else {
      syncSourceUI(false);
    }
  });
}

closeBtn.addEventListener("click", dismiss);
window.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && open && !busy) dismiss();
});

syncSourceUI(false);

// Startup check: silent; only pops the card when a newer version exists.
window.setTimeout(() => {
  void checkForUpdates(false);
}, 2500);

export const updater = {
  get cardOpen(): boolean {
    return open;
  },
  get busy(): boolean {
    return busy;
  },
  get source(): UpdateSource {
    return source;
  },
  checkForUpdates,
  dismiss,
  /** UI previews used by the external CDP verification script only. */
  _preview: {
    available(version = "0.3.0", notes = "更新内容：\n· 修复若干问题\n· 提升稳定性", from: UpdateSource = source): void {
      renderAvailable({ version, currentVersion: __APP_VERSION__, body: notes, source: from });
    },
    progress(pct = 46): void {
      showCard();
      sourceEl.hidden = true;
      kicker.textContent = "正在更新";
      titleEl.textContent = "WinterSnow v0.3.0";
      subEl.textContent = "下载完成后会自动安装并重启，请稍候。";
      notesEl.hidden = true;
      actionsEl.hidden = true;
      closeBtn.hidden = true;
      paintProgress(pct, 100, pct >= 100);
    },
    error(message = "network error: failed to fetch latest.json"): void {
      renderError("检查更新失败", message);
    },
    uptodate(): void {
      renderUpToDate();
    },
    checking(): void {
      renderChecking();
    },
  },
};