import { invoke } from "@tauri-apps/api/core";

export interface WinInfo {
  id: string;
  l: number;
  t: number;
  r: number;
  b: number;
  /** radius (logical px) of the rounded top corners; 0 = square */
  rad?: number;
}

export interface Snapshot {
  windows: WinInfo[];
  groundTop: number;
  taskbar: boolean;
  width: number;
  height: number;
  scale: number;
  /** a (non-overlay) window covers the whole monitor: snow only lives on the desktop, hide everything */
  fullscreen?: boolean;
  /** Alt+Tab / Task View switcher is currently open over the desktop */
  switching?: boolean;
  /** rects of all visible front windows / popups / menus: snow & props never draw over them */
  occluders?: WinInfo[];
}

export interface IconInfo {
  id: string;
  l: number;
  t: number;
  r: number;
  b: number;
}

export interface CursorState {
  x: number;
  y: number;
  /** left button (grab / drag / throw) */
  down: boolean;
  /** right button (roll snowballs) */
  rdown: boolean;
  /** the + / - keys (main row or numpad): resize the decoration item currently held */
  plus?: boolean;
  minus?: boolean;
  /** accumulated mouse-wheel delta since last poll (120 per notch) */
  wheel?: number;
}

export const api = {
  snapshot: () => invoke<Snapshot>("windows_snapshot"),
  desktopIcons: () => invoke<IconInfo[]>("desktop_icons"),
  cursor: () => invoke<CursorState>("cursor_state"),
  setClickThrough: (through: boolean) => invoke<void>("set_click_through", { through }),
  setTrayState: (paused: boolean, lights: boolean, amount: string) =>
    invoke<void>("set_tray_state", { paused, lights, amount }),
  showGuide: () => invoke<void>("show_guide").catch(() => {}),
};