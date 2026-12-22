//! Raw Win32 bindings (user32 / dwmapi / kernel32), in the spirit of KuroCat's native Rust layer.

#![allow(non_snake_case, non_camel_case_types, dead_code)]

use std::ffi::c_void;

pub type HWND = isize;
pub type BOOL = i32;
pub type HINSTANCE = isize;
pub type HHOOK = isize;
pub type LONG_PTR = isize;
pub type HOOKPROC = unsafe extern "system" fn(i32, usize, isize) -> isize;

#[repr(C)]
#[derive(Copy, Clone, Default)]
pub struct POINT {
    pub x: i32,
    pub y: i32,
}

#[repr(C)]
#[derive(Copy, Clone, Default)]
pub struct RECT {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

#[repr(C)]
pub struct MSG {
    pub hwnd: HWND,
    pub message: u32,
    pub wParam: usize,
    pub lParam: isize,
    pub time: u32,
    pub pt: POINT,
    pub lPrivate: u32,
}

#[repr(C)]
pub struct MSLLHOOKSTRUCT {
    pub pt: POINT,
    pub mouseData: u32,
    pub flags: u32,
    pub time: u32,
    pub dwExtraInfo: usize,
}

#[link(name = "user32")]
extern "system" {
    pub fn EnumWindows(lpEnumFunc: unsafe extern "system" fn(HWND, isize) -> BOOL, lParam: isize) -> BOOL;
    pub fn IsWindowVisible(hWnd: HWND) -> BOOL;
    pub fn IsIconic(hWnd: HWND) -> BOOL;
    pub fn GetWindowLongPtrW(hWnd: HWND, nIndex: i32) -> LONG_PTR;
    pub fn SetWindowLongPtrW(hWnd: HWND, nIndex: i32, dwNewLong: LONG_PTR) -> LONG_PTR;
    pub fn GetWindowThreadProcessId(hWnd: HWND, lpdwProcessId: *mut u32) -> u32;
    pub fn GetWindowTextLengthW(hWnd: HWND) -> i32;
    pub fn GetClassNameW(hWnd: HWND, lpClassName: *mut u16, nMaxCount: i32) -> i32;
    pub fn GetWindowRect(hWnd: HWND, lpRect: *mut RECT) -> BOOL;
    pub fn FindWindowW(lpClassName: *const u16, lpWindowName: *const u16) -> HWND;
    pub fn GetCursorPos(lpPoint: *mut POINT) -> BOOL;
    pub fn GetAsyncKeyState(vKey: i32) -> i16;
    pub fn GetSystemMetrics(nIndex: i32) -> i32;
    pub fn SetWindowsHookExW(idHook: i32, lpfn: HOOKPROC, hmod: HINSTANCE, dwThreadId: u32) -> HHOOK;
    pub fn UnhookWindowsHookEx(hhk: HHOOK) -> BOOL;
    pub fn CallNextHookEx(hhk: HHOOK, nCode: i32, wParam: usize, lParam: isize) -> isize;
    pub fn GetMessageW(lpMsg: *mut MSG, hWnd: HWND, wMsgFilterMin: u32, wMsgFilterMax: u32) -> i32;
    pub fn TranslateMessage(lpMsg: *const MSG) -> BOOL;
    pub fn DispatchMessageW(lpMsg: *const MSG) -> isize;
    pub fn SetLayeredWindowAttributes(hWnd: HWND, crKey: u32, bAlpha: u8, dwFlags: u32) -> BOOL;
    pub fn IsZoomed(hWnd: HWND) -> BOOL;
    pub fn SetWindowPos(hWnd: HWND, hWndInsertAfter: HWND, X: i32, Y: i32, cx: i32, cy: i32, uFlags: u32) -> BOOL;
    pub fn MessageBoxW(hWnd: HWND, lpText: *const u16, lpCaption: *const u16, uType: u32) -> i32;
    pub fn FindWindowExW(hWndParent: HWND, hWndChildAfter: HWND, lpszClass: *const u16, lpszWindow: *const u16) -> HWND;
    pub fn SendMessageW(hWnd: HWND, Msg: u32, wParam: usize, lParam: isize) -> isize;
    pub fn ClientToScreen(hWnd: HWND, lpPoint: *mut POINT) -> BOOL;
}

#[link(name = "dwmapi")]
extern "system" {
    pub fn DwmGetWindowAttribute(hwnd: HWND, dwAttribute: u32, pvAttribute: *mut c_void, cbAttribute: u32) -> i32;
}

#[link(name = "kernel32")]
extern "system" {
    pub fn GetModuleHandleW(lpModuleName: *const u16) -> HINSTANCE;
    pub fn GetCurrentProcessId() -> u32;
    pub fn OpenProcess(dwDesiredAccess: u32, bInheritHandle: i32, dwProcessId: u32) -> isize;
    pub fn VirtualAllocEx(hProcess: isize, lpAddress: *mut c_void, dwSize: usize, flAllocationType: u32, flProtect: u32) -> *mut c_void;
    pub fn VirtualFreeEx(hProcess: isize, lpAddress: *mut c_void, dwSize: usize, dwFreeType: u32) -> BOOL;
    pub fn WriteProcessMemory(hProcess: isize, lpBaseAddress: *mut c_void, lpBuffer: *const c_void, nSize: usize, lpNumberOfBytesWritten: *mut usize) -> BOOL;
    pub fn ReadProcessMemory(hProcess: isize, lpBaseAddress: *const c_void, lpBuffer: *mut c_void, nSize: usize, lpNumberOfBytesRead: *mut usize) -> BOOL;
    pub fn CloseHandle(hObject: isize) -> BOOL;
}

pub const GWL_EXSTYLE: i32 = -20;
pub const WS_EX_TRANSPARENT: LONG_PTR = 0x20;
pub const WS_EX_TOOLWINDOW: LONG_PTR = 0x80;
pub const WS_EX_APPWINDOW: LONG_PTR = 0x40000;
pub const WS_EX_LAYERED: LONG_PTR = 0x80000;
/// WinUI / XAML-island popups (tray flyout, toast notifications): DWM frame bounds include the
/// invisible drop-shadow margin (~12px at 100% DPI) around the visible rounded panel.
pub const WS_EX_NOREDIRECTIONBITMAP: LONG_PTR = 0x200000;

pub const DWMWA_EXTENDED_FRAME_BOUNDS: u32 = 9;
pub const DWMWA_CLOAKED: u32 = 14;
pub const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;

pub const WM_MOUSEMOVE: u32 = 0x0200;
pub const WM_LBUTTONDOWN: u32 = 0x0201;
pub const WM_LBUTTONUP: u32 = 0x0202;
pub const WM_RBUTTONDOWN: u32 = 0x0204;
pub const WM_RBUTTONUP: u32 = 0x0205;
pub const WH_MOUSE_LL: i32 = 14;
pub const VK_LBUTTON: i32 = 1;
pub const VK_RBUTTON: i32 = 2;

const LWA_ALPHA: u32 = 2;
const SWP_NOSIZE: u32 = 0x0001;
const SWP_NOMOVE: u32 = 0x0002;
const SWP_NOZORDER: u32 = 0x0004;
const SWP_NOACTIVATE: u32 = 0x0010;
const SWP_FRAMECHANGED: u32 = 0x0020;

const MB_OK: u32 = 0x0;
const MB_ICONINFORMATION: u32 = 0x40;
const MB_TOPMOST: u32 = 0x40000;
const MB_SETFOREGROUND: u32 = 0x10000;

#[derive(Clone, Copy, Debug)]
pub struct WinRect {
    pub hwnd: HWND,
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    /// logical-px radius of the rounded top corners (0 on Win10, square corners, maximized windows)
    pub rad: f64,
}

/// Rounded top-corner radius of a window in logical pixels (DWM_WINDOW_CORNER_PREFERENCE, Win11+).
/// Returns 0 on Windows 10, for DWMWCP_DONOTROUND windows and for maximized windows.
unsafe fn corner_radius(hwnd: HWND) -> f64 {
    if IsZoomed(hwnd) != 0 {
        return 0.0;
    }
    let mut pref: u32 = 0;
    let hr = DwmGetWindowAttribute(
        hwnd,
        DWMWA_WINDOW_CORNER_PREFERENCE,
        &mut pref as *mut u32 as *mut c_void,
        4,
    );
    if hr != 0 {
        return 0.0; // pre-Win11: no such attribute, windows are square
    }
    match pref {
        1 => 0.0, // DWMWCP_DONOTROUND
        3 => 4.0, // DWMWCP_ROUNDSMALL
        _ => 8.0, // DWMWCP_ROUND / DWMWCP_DEFAULT on Win11
    }
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn class_blacklisted(name: &str) -> bool {
    matches!(
        name,
        "Progman"
            | "WorkerW"
            | "Shell_TrayWnd"
            | "Shell_SecondaryTrayWnd"
            | "Windows.UI.Core.CoreWindow"
            | "ForegroundStaging"
            | "MultitaskingViewFrame"
            | "XamlExplorerHostIslandWindow"
            | "SysShadow"
            | "tooltips_class32"
    )
}

unsafe fn window_rect(hwnd: HWND) -> Option<RECT> {
    // DWMWA_EXTENDED_FRAME_BOUNDS excludes the invisible DWM resize borders of Win10/11
    let mut r = RECT::default();
    let hr = DwmGetWindowAttribute(
        hwnd,
        DWMWA_EXTENDED_FRAME_BOUNDS,
        &mut r as *mut RECT as *mut c_void,
        std::mem::size_of::<RECT>() as u32,
    );
    if hr != 0 {
        if GetWindowRect(hwnd, &mut r) == 0 {
            return None;
        }
    }
    Some(r)
}

unsafe fn accept_window(hwnd: HWND, skip: HWND) -> bool {
    // Own-process dialogs (e.g. the guide MessageBox) are real windows sitting in front of the
    // desktop and must collect snow / occlude like any other window. Only the snow overlay itself
    // (the webview window) and foreign-less helper windows are skipped.
    if hwnd == skip {
        return false;
    }
    let mut wpid = 0u32;
    GetWindowThreadProcessId(hwnd, &mut wpid);
    if wpid == 0 {
        return false;
    }
    if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
        return false;
    }
    let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
    // tool windows (small floating palettes) don't collect snow
    if ex & WS_EX_TOOLWINDOW != 0 {
        return false;
    }
    // other transparent / layered overlays don't collect snow either
    if ex & WS_EX_APPWINDOW == 0 && ex & WS_EX_TRANSPARENT != 0 {
        return false;
    }
    // cloaked windows: other virtual desktops, suspended UWP apps, etc.
    let mut cloaked: u32 = 0;
    if DwmGetWindowAttribute(
        hwnd,
        DWMWA_CLOAKED,
        &mut cloaked as *mut u32 as *mut c_void,
        4,
    ) == 0
        && cloaked != 0
    {
        return false;
    }
    let mut cls = [0u16; 64];
    let n = GetClassNameW(hwnd, cls.as_mut_ptr(), 64);
    if n > 0 {
        let name = String::from_utf16_lossy(&cls[..n as usize]);
        if class_blacklisted(&name) {
            return false;
        }
    }
    // untitled windows are almost always helpers
    if GetWindowTextLengthW(hwnd) <= 0 {
        return false;
    }
    true
}

struct WindowScan {
    out: Vec<WinRect>,
    skip: HWND,
}

unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: isize) -> BOOL {
    let scan = &mut *(lparam as *mut WindowScan);
    if accept_window(hwnd, scan.skip) {
        if let Some(r) = window_rect(hwnd) {
            let w = r.right - r.left;
            let h = r.bottom - r.top;
            if w >= 80 && h >= 40 {
                scan.out.push(WinRect {
                    hwnd,
                    left: r.left,
                    top: r.top,
                    right: r.right,
                    bottom: r.bottom,
                    rad: corner_radius(hwnd),
                });
            }
        }
    }
    1
}

/// Most top-level windows in z-order, front to back (same order as EnumWindows).
/// `skip` is the snow overlay window itself, which must never be treated as an app window.
pub fn list_windows(screen_w: i32, screen_h: i32, skip: HWND) -> Vec<WinRect> {
    let mut scan = WindowScan {
        out: Vec::new(),
        skip,
    };
    unsafe {
        EnumWindows(enum_proc, &mut scan as *mut WindowScan as isize);
    }
    scan.out
        .retain(|w| w.right > 0 && w.left < screen_w && w.bottom > 0 && w.top < screen_h);
    scan.out
}

/// A window that counts as "full screen" for hiding the snow overlay: fully covers the primary
/// monitor, or is a maximized window covering the primary work area. Fullscreen apps may use
/// tool-window / borderless styles, so this check is a little looser than `accept_window`.
unsafe fn accept_fullscreen_candidate(hwnd: HWND) -> bool {
    let pid = GetCurrentProcessId();
    let mut wpid = 0u32;
    GetWindowThreadProcessId(hwnd, &mut wpid);
    if wpid == pid || wpid == 0 {
        return false;
    }
    if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
        return false;
    }
    let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
    if ex & WS_EX_TRANSPARENT != 0 && ex & WS_EX_APPWINDOW == 0 {
        return false;
    }
    let mut cloaked: u32 = 0;
    if DwmGetWindowAttribute(
        hwnd,
        DWMWA_CLOAKED,
        &mut cloaked as *mut u32 as *mut c_void,
        4,
    ) == 0
        && cloaked != 0
    {
        return false;
    }
    let mut cls = [0u16; 64];
    let n = GetClassNameW(hwnd, cls.as_mut_ptr(), 64);
    if n > 0 {
        let name = String::from_utf16_lossy(&cls[..n as usize]);
        if class_blacklisted(&name) {
            return false;
        }
    }
    if GetWindowTextLengthW(hwnd) <= 0 {
        return false;
    }
    true
}

struct FullscreenProbe {
    sw: i32,
    sh: i32,
    found: bool,
}

unsafe extern "system" fn enum_fullscreen_proc(hwnd: HWND, lparam: isize) -> BOOL {
    let probe = &mut *(lparam as *mut FullscreenProbe);
    if probe.found || !accept_fullscreen_candidate(hwnd) {
        return 1;
    }
    let Some(r) = window_rect(hwnd) else {
        return 1;
    };
    let spans_screen = r.left <= 0 && r.right >= probe.sw;
    let covers_all = spans_screen && r.top <= 0 && r.bottom >= probe.sh;
    // A maximized window leaves the taskbar visible, but still covers the whole desktop area.
    const NEAR_FULL: f64 = 0.9;
    let covers_desktop = spans_screen
        && r.top <= 0
        && (r.bottom - r.top) as f64 >= probe.sh as f64 * NEAR_FULL;
    let maximized = spans_screen
        && r.top <= 0
        && (r.bottom - r.top) >= probe.sh * 2 / 3
        && IsZoomed(hwnd) != 0;
    if covers_all || covers_desktop || maximized {
        probe.found = true;
        return 0;
    }
    1
}

/// True when any visible app window is full-screen or maximized over the primary monitor.
pub fn has_fullscreen_window(screen_w: i32, screen_h: i32) -> bool {
    let mut probe = FullscreenProbe {
        sw: screen_w,
        sh: screen_h,
        found: false,
    };
    unsafe {
        EnumWindows(enum_fullscreen_proc, &mut probe as *mut FullscreenProbe as isize);
    }
    probe.found
}

/// Shell surfaces that make up the desktop itself (never treated as something covering the desktop).
fn occluder_shell_class(name: &str) -> bool {
    matches!(
        name,
        "Progman"
            | "WorkerW"
            | "Shell_TrayWnd"
            | "Shell_SecondaryTrayWnd"
            | "ForegroundStaging"
            | "SysShadow"
            | "tooltips_class32"
            // Alt+Tab / Task View backdrop: a transient full-screen shell surface, not an app window
            | "MultitaskingViewFrame"
    )
}

struct SwitcherProbe {
    sw: i32,
    sh: i32,
    found: bool,
}

unsafe extern "system" fn enum_switcher_proc(hwnd: HWND, lparam: isize) -> BOOL {
    let probe = &mut *(lparam as *mut SwitcherProbe);
    if probe.found || IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
        return 1;
    }
    let mut cls = [0u16; 64];
    let n = GetClassNameW(hwnd, cls.as_mut_ptr(), 64);
    if n <= 0 {
        return 1;
    }
    let name = String::from_utf16_lossy(&cls[..n as usize]);
    // Win10/11 Alt+Tab & Task View host; some Win11 builds host the same switcher in a large
    // XamlExplorerHostIslandWindow. Small XAML islands (tray flyouts / toasts) are not the switcher.
    if name != "MultitaskingViewFrame" && name != "XamlExplorerHostIslandWindow" {
        return 1;
    }
    let Some(r) = window_rect(hwnd) else {
        return 1;
    };
    let w = r.right - r.left;
    let h = r.bottom - r.top;
    // only the large full-desktop switcher overlay counts, not small system flyouts
    if w >= probe.sw * 3 / 4 && h >= probe.sh * 3 / 5 {
        probe.found = true;
        return 0;
    }
    1
}

/// True while the Alt+Tab / Task View window switcher is showing over the desktop.
pub fn switching_overlay(screen_w: i32, screen_h: i32) -> bool {
    let mut probe = SwitcherProbe {
        sw: screen_w,
        sh: screen_h,
        found: false,
    };
    unsafe {
        EnumWindows(enum_switcher_proc, &mut probe as *mut SwitcherProbe as isize);
    }
    probe.found
}

/// Any visible window that sits in front of the desktop: app windows, dialogs, tool palettes,
/// popup menus (`#32768`), the Start menu, etc. Snowflakes / snowballs / props are clipped out of
/// these rects so they only ever appear on the desktop, never over other windows or popups.
unsafe fn accept_occluder(hwnd: HWND, skip: HWND) -> bool {
    // Own-process dialogs (guide MessageBox, etc.) must clip snow as well — otherwise flakes are
    // drawn on top of our own dialog. Only the overlay webview window is excluded.
    if hwnd == skip {
        return false;
    }
    let mut wpid = 0u32;
    GetWindowThreadProcessId(hwnd, &mut wpid);
    if wpid == 0 {
        return false;
    }
    if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
        return false;
    }
    let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
    // fully click-through overlays don't block the view of the desktop
    if ex & WS_EX_TRANSPARENT != 0 {
        return false;
    }
    let mut cloaked: u32 = 0;
    if DwmGetWindowAttribute(
        hwnd,
        DWMWA_CLOAKED,
        &mut cloaked as *mut u32 as *mut c_void,
        4,
    ) == 0
        && cloaked != 0
    {
        return false;
    }
    let mut cls = [0u16; 64];
    let n = GetClassNameW(hwnd, cls.as_mut_ptr(), 64);
    if n > 0 {
        let name = String::from_utf16_lossy(&cls[..n as usize]);
        if occluder_shell_class(&name) {
            return false;
        }
    }
    true
}

unsafe extern "system" fn enum_occluder_proc(hwnd: HWND, lparam: isize) -> BOOL {
    let scan = &mut *(lparam as *mut WindowScan);
    if accept_occluder(hwnd, scan.skip) {
        if let Some(mut r) = window_rect(hwnd) {
            // XAML-island popups (bottom tray overflow flyout, toasts, Start flyouts): shrink away the
            // transparent shadow margin so snow is clipped exactly at the visible rounded panel
            let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            if ex & WS_EX_TOOLWINDOW != 0 && ex & WS_EX_NOREDIRECTIONBITMAP != 0 {
                let inset = 12;
                r.left += inset;
                r.right -= inset;
                r.top += inset;
                r.bottom -= inset;
            }
            let w = r.right - r.left;
            let h = r.bottom - r.top;
            if w >= 6 && h >= 6 {
                scan.out.push(WinRect {
                    hwnd,
                    left: r.left,
                    top: r.top,
                    right: r.right,
                    bottom: r.bottom,
                    rad: corner_radius(hwnd),
                });
            }
        }
    }
    1
}

/// Visible windows / dialogs / popup menus covering the desktop, front to back.
/// `skip` is the snow overlay window itself.
pub fn list_occluders(screen_w: i32, screen_h: i32, skip: HWND) -> Vec<WinRect> {
    let mut scan = WindowScan {
        out: Vec::new(),
        skip,
    };
    unsafe {
        EnumWindows(enum_occluder_proc, &mut scan as *mut WindowScan as isize);
    }
    scan.out
        .retain(|w| w.right > 0 && w.left < screen_w && w.bottom > 0 && w.top < screen_h);
    scan.out
}

/// Concise gameplay guide (tray menu 「玩法说明」): only the key controls, nothing extra.
pub fn show_guide() {
    let text = "左键按住雪面或雪球左右拖：滚雪球（小球拖到大球上会粘成雪人）\r\n\
左键拖起雪球松手可抛，甩太猛落地会碎\r\n\
右下角取煤炭 / 围巾 / 种着的胡萝卜，从无叶树上扯树枝；放到任意雪球上，再点一下可摘下\r\n\
无叶树的树枝扯完后，点树干可连根拔起，拔出的树干两头都能插到雪球上；拿着树干在雪球上方点右键可当球棒击飞雪球\r\n\
圣诞树可拖动，松手吸附底部；弹弓可拖到屏幕任意位置，把雪球拖上弹弓，按住向后拉再松手即可发射\r\n\
拿着道具时：+ / - 缩放，滚轮旋转；右键已放好的道具可删除\r\n\
雪被掏空时道具会落到地上，新雪会把地上的道具和材料堆埋起来\r\n\
托盘「道具」菜单可补充材料、生成无叶树、圣诞树和弹弓；下雪和雪球只出现在桌面，不遮挡窗口";
    let caption = wide("WinterSnow · 玩法说明");
    let body = wide(text);
    unsafe {
        MessageBoxW(
            0,
            body.as_ptr(),
            caption.as_ptr(),
            MB_OK | MB_ICONINFORMATION | MB_TOPMOST | MB_SETFOREGROUND,
        );
    }
}

/// Primary monitor size in physical pixels.
pub fn screen_size() -> (i32, i32) {
    unsafe {
        let w = GetSystemMetrics(0); // SM_CXSCREEN
        let h = GetSystemMetrics(1); // SM_CYSCREEN
        (w.max(1), h.max(1))
    }
}

/// (is_taskbar_at_bottom, ground_top_physical_y)
pub fn taskbar_top(screen_w: i32, screen_h: i32) -> (bool, i32) {
    unsafe {
        let cls = wide("Shell_TrayWnd");
        let h = FindWindowW(cls.as_ptr(), std::ptr::null());
        if h == 0 || IsWindowVisible(h) == 0 {
            return (false, screen_h);
        }
        let mut r = RECT::default();
        if GetWindowRect(h, &mut r) == 0 {
            return (false, screen_h);
        }
        let w = r.right - r.left;
        let hgt = r.bottom - r.top;
        // only a horizontal taskbar docked at the bottom acts as the snow ground
        if w >= (screen_w as f64 * 0.75) as i32
            && r.bottom >= screen_h - 2
            && hgt > 0
            && hgt < screen_h / 3
            && r.top > screen_h / 2
        {
            (true, r.top)
        } else {
            (false, screen_h)
        }
    }
}

/// Click-through overlay: toggle WS_EX_LAYERED | WS_EX_TRANSPARENT and keep the layer fully opaque
/// so the WebView2 (WebGL) output stays visible while mouse input falls through to windows below.
pub fn set_click_through(hwnd: HWND, through: bool) {
    unsafe {
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let want = if through {
            ex | WS_EX_LAYERED | WS_EX_TRANSPARENT
        } else {
            ex & !(WS_EX_LAYERED | WS_EX_TRANSPARENT)
        };
        if want != ex {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, want);
            if through {
                SetLayeredWindowAttributes(hwnd, 0, 255, LWA_ALPHA);
            }
            SetWindowPos(
                hwnd,
                0,
                0,
                0,
                0,
                0,
                SWP_NOSIZE | SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
        }
    }
}

// ------------------------------------------------------------- desktop icons

/// Rectangle of one desktop icon's glyph, in physical screen pixels.
#[derive(Clone, Copy, Debug)]
pub struct IconRect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

unsafe extern "system" fn find_defview_workerw(hwnd: HWND, lparam: isize) -> BOOL {
    let mut cls = [0u16; 32];
    let n = GetClassNameW(hwnd, cls.as_mut_ptr(), 32);
    if n > 0 && String::from_utf16_lossy(&cls[..n as usize]) == "WorkerW" {
        let name = wide("SHELLDLL_DefView");
        let d = FindWindowExW(hwnd, 0, name.as_ptr(), std::ptr::null());
        if d != 0 {
            *(lparam as *mut HWND) = d;
            return 0; // stop enumerating
        }
    }
    1
}

/// The desktop's icon list view (Progman\SHELLDLL_DefView\SysListView32, or under a WorkerW when
/// the wallpaper is hosted in a WorkerW window).
unsafe fn desktop_listview() -> HWND {
    // Prefer the classic Progman -> SHELLDLL_DefView path first
    let prog = FindWindowW(wide("Progman").as_ptr(), std::ptr::null());
    let mut dv = if prog != 0 {
        FindWindowExW(prog, 0, wide("SHELLDLL_DefView").as_ptr(), std::ptr::null())
    } else {
        0
    };
    if dv == 0 {
        // wallpaper hosted in a WorkerW window: SHELLDLL_DefView lives under some top-level WorkerW
        let mut found: HWND = 0;
        EnumWindows(find_defview_workerw, &mut found as *mut HWND as isize);
        dv = found;
    }
    if dv == 0 {
        return 0;
    }
    FindWindowExW(dv, 0, wide("SysListView32").as_ptr(), std::ptr::null())
}

/// Read the glyph rectangle of every desktop icon via LVM_GETITEMCOUNT / LVM_GETITEMRECT(LVIR_ICON).
/// Uses a tiny remote buffer in explorer.exe (same technique as every desktop widget toolkit).
pub fn desktop_icons() -> Vec<IconRect> {
    unsafe {
        let lv = desktop_listview();
        if lv == 0 || IsWindowVisible(lv) == 0 {
            return Vec::new();
        }
        let cnt = SendMessageW(lv, 0x1004 /* LVM_GETITEMCOUNT */, 0, 0);
        if cnt <= 0 || cnt > 400 {
            return Vec::new();
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(lv, &mut pid);
        if pid == 0 {
            return Vec::new();
        }
        // PROCESS_VM_OPERATION | PROCESS_VM_READ | PROCESS_VM_WRITE | PROCESS_QUERY_INFORMATION
        let hp = OpenProcess(0x0008 | 0x0010 | 0x0020 | 0x0400, 0, pid);
        if hp == 0 {
            return Vec::new();
        }
        let mem = VirtualAllocEx(hp, std::ptr::null_mut(), 64, 0x3000 /* COMMIT|RESERVE */, 0x04 /* RW */);
        if mem.is_null() {
            CloseHandle(hp);
            return Vec::new();
        }
        let mut org = POINT::default();
        ClientToScreen(lv, &mut org);
        let mut out = Vec::with_capacity(cnt as usize);
        for i in 0..cnt {
            // LVITEM-less LVM_GETITEMRECT: wParam = index, lParam = remote RECT*, RECT.left = LVIR_ICON (1)
            let mut written = 0usize;
            let code: i32 = 1; // LVIR_ICON: vertical span of the icon glyph; horizontally the whole cell
            WriteProcessMemory(hp, mem, &code as *const i32 as *const c_void, 4, &mut written);
            let ok = SendMessageW(lv, 0x100E /* LVM_GETITEMRECT */, i as usize, mem as isize);
            if ok == 0 {
                continue;
            }
            let mut rc = RECT::default();
            let mut read = 0usize;
            ReadProcessMemory(hp, mem as *const c_void, &mut rc as *mut RECT as *mut c_void, 16, &mut read);
            let cell_w = rc.right - rc.left;
            let glyph_h = rc.bottom - rc.top;
            if cell_w < 12 || glyph_h < 12 || glyph_h > 200 {
                continue;
            }
            // The icon glyph is square-ish and centred horizontally in its grid cell
            let cx = org.x as f64 + (rc.left + rc.right) as f64 * 0.5;
            let gw = (glyph_h as f64 * 0.78).min(cell_w as f64 * 0.80);
            let left = (cx - gw * 0.5).round() as i32;
            let top = org.y + rc.top;
            out.push(IconRect {
                left,
                right: (cx + gw * 0.5).round() as i32,
                top,
                bottom: top + glyph_h,
            });
        }
        VirtualFreeEx(hp, mem, 0, 0x8000 /* MEM_RELEASE */);
        CloseHandle(hp);
        out
    }
}