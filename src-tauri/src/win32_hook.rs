use std::sync::mpsc::Sender;

#[derive(Debug, Clone, Copy, serde::Serialize)]
#[serde(tag = "type")]
pub enum HookEvent {
    HotkeyDown,
    HotkeyUp,
    CancelEsc,
}

#[cfg(windows)]
mod platform {
    use super::HookEvent;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::mpsc::Sender;
    use std::sync::OnceLock;
    use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        VK_CONTROL, VK_ESCAPE, VK_LCONTROL, VK_RCONTROL, VK_SPACE,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, GetMessageW, SetWindowsHookExW, TranslateMessage,
        KBDLLHOOKSTRUCT, MSG, WH_KEYBOARD_LL, WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP,
    };

    static EVENT_TX: OnceLock<Sender<HookEvent>> = OnceLock::new();
    static CTRL_HELD: AtomicBool = AtomicBool::new(false);
    static PTT_ACTIVE: AtomicBool = AtomicBool::new(false);

    unsafe extern "system" fn keyboard_proc(
        code: i32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if code >= 0 {
            let kb = &*(lparam.0 as *const KBDLLHOOKSTRUCT);
            let msg = wparam.0 as u32;
            let is_down = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
            let is_up = msg == WM_KEYUP || msg == WM_SYSKEYUP;
            let vk = kb.vkCode as u16;

            if vk == VK_CONTROL.0 || vk == VK_LCONTROL.0 || vk == VK_RCONTROL.0 {
                CTRL_HELD.store(is_down, Ordering::Relaxed);
                if is_up && PTT_ACTIVE.swap(false, Ordering::Relaxed) {
                    if let Some(tx) = EVENT_TX.get() {
                        let _ = tx.send(HookEvent::HotkeyUp);
                    }
                }
            } else if vk == VK_SPACE.0 {
                if is_down && CTRL_HELD.load(Ordering::Relaxed) && !PTT_ACTIVE.swap(true, Ordering::Relaxed) {
                    if let Some(tx) = EVENT_TX.get() {
                        let _ = tx.send(HookEvent::HotkeyDown);
                    }
                } else if is_up && PTT_ACTIVE.swap(false, Ordering::Relaxed) {
                    if let Some(tx) = EVENT_TX.get() {
                        let _ = tx.send(HookEvent::HotkeyUp);
                    }
                }
            } else if vk == VK_ESCAPE.0 && is_down && PTT_ACTIVE.swap(false, Ordering::Relaxed) {
                if let Some(tx) = EVENT_TX.get() {
                    let _ = tx.send(HookEvent::CancelEsc);
                }
            }
        }
        CallNextHookEx(None, code, wparam, lparam)
    }

    pub fn spawn_hook_thread(tx: Sender<HookEvent>) {
        let _ = EVENT_TX.set(tx);
        std::thread::Builder::new()
            .name("vf-keyboard-hook".into())
            .spawn(|| unsafe {
                let hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard_proc), None, 0);
                if hook.is_ok() {
                    let mut msg = MSG::default();
                    while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                        let _ = TranslateMessage(&msg);
                        DispatchMessageW(&msg);
                    }
                }
            })
            .ok();
    }
}

#[cfg(not(windows))]
mod platform {
    use super::HookEvent;
    use std::sync::mpsc::Sender;

    pub fn spawn_hook_thread(_tx: Sender<HookEvent>) {}
}

pub fn start_keyboard_hook(tx: Sender<HookEvent>) {
    platform::spawn_hook_thread(tx);
}
