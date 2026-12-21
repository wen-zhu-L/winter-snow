//! Global mouse tracking via a low-level hook (WH_MOUSE_LL), KuroCat-style:
//! a dedicated thread owns the hook + message pump, the hook callback only writes atomics.
//! Left button = grab / drag / throw snowballs; right button = roll a snowball on snow.

use crate::win32::*;
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};

static X: AtomicI32 = AtomicI32::new(0);
static Y: AtomicI32 = AtomicI32::new(0);
static DOWN: AtomicBool = AtomicBool::new(false);
static RDOWN: AtomicBool = AtomicBool::new(false);
/// accumulated mouse-wheel delta since the last poll (positive = wheel up / away from user)
static WHEEL: AtomicI32 = AtomicI32::new(0);
const WM_MOUSEWHEEL: u32 = 0x020A;

unsafe extern "system" fn mouse_proc(code: i32, wparam: usize, lparam: isize) -> isize {
    if code >= 0 && lparam != 0 {
        let info = &*(lparam as *const MSLLHOOKSTRUCT);
        X.store(info.pt.x, Ordering::Relaxed);
        Y.store(info.pt.y, Ordering::Relaxed);
        match wparam as u32 {
            WM_LBUTTONDOWN => DOWN.store(true, Ordering::Relaxed),
            WM_LBUTTONUP => DOWN.store(false, Ordering::Relaxed),
            WM_RBUTTONDOWN => RDOWN.store(true, Ordering::Relaxed),
            WM_RBUTTONUP => RDOWN.store(false, Ordering::Relaxed),
            WM_MOUSEWHEEL => {
                // high-order word of mouseData is the signed wheel delta (multiples of 120)
                let delta = ((info.mouseData >> 16) as u16 as i16) as i32;
                WHEEL.fetch_add(delta, Ordering::Relaxed);
            }
            _ => {}
        }
    }
    CallNextHookEx(0, code, wparam, lparam)
}

pub fn start() {
    std::thread::spawn(|| unsafe {
        let hook = SetWindowsHookExW(WH_MOUSE_LL, mouse_proc, GetModuleHandleW(std::ptr::null()), 0);
        if hook == 0 {
            return;
        }
        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, 0, 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        UnhookWindowsHookEx(hook);
    });
}

const VK_OEM_PLUS: i32 = 0xBB;
const VK_OEM_MINUS: i32 = 0xBD;
const VK_ADD: i32 = 0x6B;
const VK_SUBTRACT: i32 = 0x6D;

/// Latest cursor position (physical px) + left / right button state + the + / - keys.
/// Position is read straight from GetCursorPos (cheap, always fresh); the button states come from
/// the hook plus a GetAsyncKeyState fallback so a dropped hook message can never wedge a drag.
/// `+` / `-` (main row or numpad) resize the decoration item currently carried by the cursor.
pub fn cursor() -> (i32, i32, bool, bool, bool, bool, i32) {
    let mut pt = POINT { x: 0, y: 0 };
    let ok = unsafe { GetCursorPos(&mut pt) } != 0;
    let (x, y) = if ok {
        (pt.x, pt.y)
    } else {
        (X.load(Ordering::Relaxed), Y.load(Ordering::Relaxed))
    };
    let hook_down = DOWN.load(Ordering::Relaxed);
    let phys_down = unsafe { ((GetAsyncKeyState(VK_LBUTTON) as u16) & 0x8000) != 0 };
    let hook_rdown = RDOWN.load(Ordering::Relaxed);
    let phys_rdown = unsafe { ((GetAsyncKeyState(VK_RBUTTON) as u16) & 0x8000) != 0 };
    let plus = unsafe {
        let a = (GetAsyncKeyState(VK_OEM_PLUS) as u16) & 0x8000 != 0;
        let b = (GetAsyncKeyState(VK_ADD) as u16) & 0x8000 != 0;
        a || b
    };
    let minus = unsafe {
        let a = (GetAsyncKeyState(VK_OEM_MINUS) as u16) & 0x8000 != 0;
        let b = (GetAsyncKeyState(VK_SUBTRACT) as u16) & 0x8000 != 0;
        a || b
    };
    let wheel = WHEEL.swap(0, Ordering::Relaxed);
    (x, y, hook_down || phys_down, hook_rdown || phys_rdown, plus, minus, wheel)
}