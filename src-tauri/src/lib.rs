//! WinterSnow — a KuroCat-style shader snow desktop pet.
//! Rust native layer: window tracking (EnumWindows + DWM), taskbar ground, WH_MOUSE_LL input hook,
//! click-through overlay, tray menu; frontend: Three.js WebGL shaders on a transparent WebView2 canvas.

mod input;
mod win32;

use serde::Serialize;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::TrayIconBuilder;
use tauri::{Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow, Wry};
use tauri_plugin_updater::UpdaterExt;

/// User-selectable in-app update sources.
const UPDATE_ENDPOINT_GITEE: &str = "https://gitee.com/wen-zhu-L/winter-snow/raw/updates/latest.json";
const UPDATE_ENDPOINT_GITHUB: &str =
    "https://github.com/wen-zhu-L/winter-snow/releases/latest/download/latest.json";

struct TrayHandles {
    pause: CheckMenuItem<Wry>,
    lights: CheckMenuItem<Wry>,
    light: CheckMenuItem<Wry>,
    medium: CheckMenuItem<Wry>,
    heavy: CheckMenuItem<Wry>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct WinInfo {
    id: String,
    l: f64,
    t: f64,
    r: f64,
    b: f64,
    rad: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Snapshot {
    windows: Vec<WinInfo>,
    /// every visible window / dialog / popup menu front-to-back: snow & props are clipped out of these
    occluders: Vec<WinInfo>,
    ground_top: f64,
    taskbar: bool,
    width: f64,
    height: f64,
    scale: f64,
    fullscreen: bool,
    /// Alt+Tab / Task View switcher is open: pause snapshot updates and hide the overlay briefly
    switching: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CursorInfo {
    x: f64,
    y: f64,
    down: bool,
    rdown: bool,
    plus: bool,
    minus: bool,
    /// accumulated wheel delta since the previous poll (multiples of 120 per notch)
    wheel: i32,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct IconInfo {
    id: String,
    l: f64,
    t: f64,
    r: f64,
    b: f64,
}

/// Desktop icon glyph rects (logical CSS pixels). The explorer listview is queried at most ~1x/s.
#[tauri::command]
fn desktop_icons(window: WebviewWindow) -> Vec<IconInfo> {
    use std::sync::Mutex;
    use std::time::{Duration, Instant};
    static CACHE: Mutex<Option<(Instant, Vec<win32::IconRect>)>> = Mutex::new(None);
    if let Ok(mut g) = CACHE.lock() {
        let fresh = matches!(&*g, Some((t, _)) if t.elapsed() < Duration::from_millis(1200));
        if !fresh {
            let rects = win32::desktop_icons();
            *g = Some((Instant::now(), rects));
        }
        let scale = window.scale_factor().unwrap_or(1.0);
        let scale = if scale > 0.0 { scale } else { 1.0 };
        if let Some((_, rects)) = &*g {
            return rects
                .iter()
                .map(|r| {
                    let l = r.left as f64 / scale;
                    let t = r.top as f64 / scale;
                    let rr = r.right as f64 / scale;
                    let b = r.bottom as f64 / scale;
                    IconInfo {
                        id: format!("icon:{}:{}", r.left, r.top),
                        l,
                        t,
                        r: rr,
                        b,
                    }
                })
                .collect();
        }
    }
    Vec::new()
}

/// All top-level windows (front to back) + taskbar ground, converted to logical CSS pixels.
#[tauri::command]
fn windows_snapshot(window: WebviewWindow) -> Snapshot {
    let scale = window.scale_factor().unwrap_or(1.0);
    let scale = if scale > 0.0 { scale } else { 1.0 };
    let (sw, sh) = win32::screen_size();
    // The overlay webview window belongs to this process too; never treat it as an app window.
    let overlay_hwnd = window.hwnd().map(|h| h.0 as isize).unwrap_or(0);

    let raw = win32::list_windows(sw, sh, overlay_hwnd);
    // any full-screen / maximized window covers the desktop (game / video / F11 browser fullscreen /
    // normal maximized app): snow only exists on the desktop, so hide the whole overlay while one is up
    let fullscreen = win32::has_fullscreen_window(sw, sh);
    let windows = raw
        .into_iter()
        .map(|w| WinInfo {
            id: w.hwnd.to_string(),
            l: w.left as f64 / scale,
            t: w.top as f64 / scale,
            r: w.right as f64 / scale,
            b: w.bottom as f64 / scale,
            rad: w.rad,
        })
        .collect();

    let occluders = win32::list_occluders(sw, sh, overlay_hwnd)
        .into_iter()
        .map(|w| WinInfo {
            id: w.hwnd.to_string(),
            l: w.left as f64 / scale,
            t: w.top as f64 / scale,
            r: w.right as f64 / scale,
            b: w.bottom as f64 / scale,
            rad: 0.0,
        })
        .collect();

    let (taskbar, top) = win32::taskbar_top(sw, sh);
    let switching = win32::switching_overlay(sw, sh);
    Snapshot {
        windows,
        occluders,
        ground_top: top as f64 / scale,
        taskbar,
        width: sw as f64 / scale,
        height: sh as f64 / scale,
        scale,
        fullscreen,
        switching,
    }
}

#[tauri::command]
fn cursor_state(window: WebviewWindow) -> CursorInfo {
    let scale = window.scale_factor().unwrap_or(1.0);
    let scale = if scale > 0.0 { scale } else { 1.0 };
    let (x, y, down, rdown, plus, minus, wheel) = input::cursor();
    CursorInfo {
        x: x as f64 / scale,
        y: y as f64 / scale,
        down,
        rdown,
        plus,
        minus,
        wheel,
    }
}

#[tauri::command]
fn set_click_through(window: WebviewWindow, through: bool) -> Result<(), String> {
    let hwnd = window.hwnd().map_err(|e| e.to_string())?;
    win32::set_click_through(hwnd.0 as isize, through);
    Ok(())
}

/// Holds the update found by `check_update` until the user confirms installation.
#[derive(Default)]
struct PendingUpdate {
    current: Mutex<Option<tauri_plugin_updater::Update>>,
    seq: AtomicU64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct UpdateInfo {
    version: String,
    current_version: String,
    body: Option<String>,
    source: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct UpdateProgress {
    stage: String,
    chunk_length: usize,
    content_length: Option<u64>,
}

fn update_endpoint(source: &str) -> Result<tauri::Url, String> {
    let raw = match source {
        "gitee" => UPDATE_ENDPOINT_GITEE,
        "github" => UPDATE_ENDPOINT_GITHUB,
        _ => return Err("不支持的更新源".to_string()),
    };
    tauri::Url::parse(raw).map_err(|e| format!("更新地址无效：{e}"))
}

/// Check the chosen source (gitee / github) for a newer signed release.
#[tauri::command]
async fn check_update(
    app: tauri::AppHandle,
    pending: tauri::State<'_, PendingUpdate>,
    source: String,
) -> Result<Option<UpdateInfo>, String> {
    let endpoint = update_endpoint(&source)?;
    let my_seq = pending.seq.fetch_add(1, Ordering::SeqCst) + 1;
    if let Ok(mut slot) = pending.current.lock() {
        *slot = None;
    }
    let updater = app
        .updater_builder()
        .endpoints(vec![endpoint])
        .map_err(|e| e.to_string())?
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;
    let update = updater.check().await.map_err(|e| e.to_string())?;
    // A newer check was started while this one was in flight: discard this result.
    if pending.seq.load(Ordering::SeqCst) != my_seq {
        return Ok(None);
    }
    match update {
        Some(u) => {
            let info = UpdateInfo {
                version: u.version.clone(),
                current_version: u.current_version.clone(),
                body: u.body.clone(),
                source,
            };
            match pending.current.lock() {
                Ok(mut slot) => *slot = Some(u),
                Err(_) => return Err("更新状态不可用".to_string()),
            }
            Ok(Some(info))
        }
        None => Ok(None),
    }
}

/// Download, verify and install the pending update, emitting `update-progress` events.
#[tauri::command]
async fn install_update(
    app: tauri::AppHandle,
    pending: tauri::State<'_, PendingUpdate>,
) -> Result<(), String> {
    let update = {
        let mut slot = pending
            .current
            .lock()
            .map_err(|_| "更新状态不可用".to_string())?;
        slot.take()
            .ok_or_else(|| "没有待安装的更新，请重新检查更新".to_string())?
    };
    let update = update.restart_after_install(true);
    let app_started = app.clone();
    let app_progress = app.clone();
    let mut started = false;
    update
        .download_and_install(
            move |chunk_length, content_length| {
                let stage = if started {
                    "progress"
                } else {
                    started = true;
                    "started"
                };
                let _ = app_progress.emit(
                    "update-progress",
                    UpdateProgress {
                        stage: stage.to_string(),
                        chunk_length,
                        content_length,
                    },
                );
            },
            move || {
                let _ = app_started.emit(
                    "update-progress",
                    UpdateProgress {
                        stage: "finished".to_string(),
                        chunk_length: 0,
                        content_length: None,
                    },
                );
            },
        )
        .await
        .map_err(|e| e.to_string())
}

/// Opens the short gameplay guide in a top-most message box (off the UI thread).
#[tauri::command]
fn show_guide() {
    std::thread::spawn(|| win32::show_guide());
}

#[tauri::command]
fn set_tray_state(app: tauri::AppHandle, paused: bool, lights: bool, amount: String) {
    if let Some(h) = app.try_state::<TrayHandles>() {
        let _ = h.pause.set_checked(paused);
        let _ = h.lights.set_checked(lights);
        let _ = h.light.set_checked(amount == "light");
        let _ = h.medium.set_checked(amount == "medium");
        let _ = h.heavy.set_checked(amount == "heavy");
    }
}

fn build_tray(app: &tauri::AppHandle) -> tauri::Result<()> {
    let pause = CheckMenuItem::with_id(app, "pause", "暂停下雪", true, false, None::<&str>)?;
    let lights = CheckMenuItem::with_id(app, "lights", "窗口彩灯", true, false, None::<&str>)?;
    let light = CheckMenuItem::with_id(app, "light", "小雪 · 120 片", true, false, None::<&str>)?;
    let medium = CheckMenuItem::with_id(app, "medium", "中雪 · 260 片", true, true, None::<&str>)?;
    let heavy = CheckMenuItem::with_id(app, "heavy", "大雪 · 500 片", true, false, None::<&str>)?;
    let amount = Submenu::with_id_and_items(app, "amount", "雪量", true, &[&light, &medium, &heavy])?;
    let p_coal = MenuItem::with_id(app, "prop:coal", "补充煤炭 +8", true, None::<&str>)?;
    let p_twig = MenuItem::with_id(app, "prop:twig", "生成无叶树 +1", true, None::<&str>)?;
    let p_carrot = MenuItem::with_id(app, "prop:carrot", "补充胡萝卜 +1", true, None::<&str>)?;
    let p_scarf = MenuItem::with_id(app, "prop:scarf", "补充围巾 +1", true, None::<&str>)?;
    let p_xmas = MenuItem::with_id(app, "prop:christmas", "生成圣诞树 +1", true, None::<&str>)?;
    let p_sling = MenuItem::with_id(app, "prop:slingshot", "生成弹弓 +1", true, None::<&str>)?;
    let props = Submenu::with_id_and_items(
        app,
        "props",
        "道具",
        true,
        &[&p_coal, &p_twig, &p_carrot, &p_scarf, &p_xmas, &p_sling],
    )?;
    let guide = MenuItem::with_id(app, "guide", "玩法说明", true, None::<&str>)?;
    let update = MenuItem::with_id(app, "update", "检查更新", true, None::<&str>)?;
    let clear = MenuItem::with_id(app, "clear", "清雪 / 吹走雪球", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出 WinterSnow", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(
        app,
        &[&pause, &lights, &amount, &props, &sep1, &guide, &update, &clear, &sep2, &quit],
    )?;

    app.manage(TrayHandles {
        pause,
        lights,
        light,
        medium,
        heavy,
    });

    let mut builder = TrayIconBuilder::with_id("main").tooltip("WinterSnow ❄ 桌面下雪").menu(&menu);
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder
        .on_menu_event(|app, event| {
            let id = event.id.as_ref().to_string();
            match id.as_str() {
                "quit" => {
                    app.exit(0);
                }
                "pause" | "lights" | "light" | "medium" | "heavy" | "clear" | "guide" | "update" | "prop:coal"
                | "prop:twig" | "prop:carrot" | "prop:scarf" | "prop:christmas" | "prop:slingshot" => {
                    let _ = app.emit("tray", id);
                }
                _ => {}
            }
        })
        .build(app)?;
    Ok(())
}

pub fn run() {
    input::start();

    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(PendingUpdate::default())
        .invoke_handler(tauri::generate_handler![
            windows_snapshot,
            desktop_icons,
            cursor_state,
            set_click_through,
            set_tray_state,
            show_guide,
            check_update,
            install_update
        ])
        .setup(|app| {
            let win = app
                .get_webview_window("overlay")
                .expect("overlay window is defined in tauri.conf.json");

            // Cover the primary monitor (physical pixels), click-through by default
            if let Ok(Some(mon)) = app.primary_monitor() {
                let size = mon.size();
                let _ = win.set_position(PhysicalPosition::new(0, 0));
                let _ = win.set_size(PhysicalSize::new(size.width, size.height));
            }
            if let Ok(hwnd) = win.hwnd() {
                win32::set_click_through(hwnd.0 as isize, true);
            }
            let _ = win.show();

            build_tray(app.handle())?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running WinterSnow");
}