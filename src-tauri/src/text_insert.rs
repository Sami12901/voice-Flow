#[derive(Debug, Clone, serde::Serialize)]
pub struct ForegroundAppInfo {
    pub process_name: String,
    pub window_title: String,
}

#[cfg(windows)]
mod platform {
    use super::ForegroundAppInfo;
    use std::mem::size_of;
    use std::ptr::copy_nonoverlapping;
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{CloseHandle, HWND};
    use windows::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardData, OpenClipboard, SetClipboardData,
    };
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, KEYEVENTF_UNICODE,
        VIRTUAL_KEY, VK_BACK, VK_CONTROL, VK_SHIFT, VK_V,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, GetWindowLongW, GetWindowTextW, GetWindowThreadProcessId,
        SetWindowLongW, GWL_EXSTYLE, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };

    const CF_UNICODETEXT_ID: u32 = 13;

    pub fn configure_overlay_exstyle(hwnd_isize: isize) {
        unsafe {
            let hwnd = HWND(hwnd_isize as *mut core::ffi::c_void);
            let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE);
            let updated = ex_style | (WS_EX_NOACTIVATE.0 as i32) | (WS_EX_TOOLWINDOW.0 as i32);
            SetWindowLongW(hwnd, GWL_EXSTYLE, updated);
        }
    }

    pub fn foreground_app() -> ForegroundAppInfo {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.0.is_null() {
                return ForegroundAppInfo {
                    process_name: "unknown".into(),
                    window_title: String::new(),
                };
            }

            let mut title_buf = [0u16; 256];
            let title_len = GetWindowTextW(hwnd, &mut title_buf).max(0) as usize;
            let window_title = String::from_utf16_lossy(&title_buf[..title_len]);

            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            let mut process_name = "unknown".to_string();
            if pid != 0 {
                if let Ok(proc_handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
                    let mut path_buf = [0u16; 512];
                    let mut size = path_buf.len() as u32;
                    if QueryFullProcessImageNameW(
                        proc_handle,
                        PROCESS_NAME_WIN32,
                        PWSTR(path_buf.as_mut_ptr()),
                        &mut size,
                    )
                    .is_ok()
                    {
                        let full = String::from_utf16_lossy(&path_buf[..size as usize]);
                        if let Some(exe) = full.rsplit('\\').next() {
                            process_name = exe.to_string();
                        }
                    }
                    let _ = CloseHandle(proc_handle);
                }
            }

            ForegroundAppInfo {
                process_name,
                window_title,
            }
        }
    }

    pub fn send_unicode_text(text: &str, slow_delay_ms: u64) -> Result<(), String> {
        let utf16: Vec<u16> = text.encode_utf16().collect();
        if utf16.is_empty() {
            return Ok(());
        }

        if slow_delay_ms > 0 {
            for unit in utf16 {
                let inputs = [
                    INPUT {
                        r#type: INPUT_KEYBOARD,
                        Anonymous: INPUT_0 {
                            ki: KEYBDINPUT {
                                wVk: VIRTUAL_KEY(0),
                                wScan: unit,
                                dwFlags: KEYEVENTF_UNICODE,
                                time: 0,
                                dwExtraInfo: 0,
                            },
                        },
                    },
                    INPUT {
                        r#type: INPUT_KEYBOARD,
                        Anonymous: INPUT_0 {
                            ki: KEYBDINPUT {
                                wVk: VIRTUAL_KEY(0),
                                wScan: unit,
                                dwFlags: KEYEVENTF_UNICODE | KEYEVENTF_KEYUP,
                                time: 0,
                                dwExtraInfo: 0,
                            },
                        },
                    },
                ];
                unsafe {
                    SendInput(&inputs, size_of::<INPUT>() as i32);
                }
                std::thread::sleep(std::time::Duration::from_millis(slow_delay_ms));
            }
            return Ok(());
        }

        let mut inputs = Vec::with_capacity(utf16.len() * 2);
        for unit in utf16 {
            inputs.push(INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VIRTUAL_KEY(0),
                        wScan: unit,
                        dwFlags: KEYEVENTF_UNICODE,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            });
            inputs.push(INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VIRTUAL_KEY(0),
                        wScan: unit,
                        dwFlags: KEYEVENTF_UNICODE | KEYEVENTF_KEYUP,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            });
        }

        unsafe {
            let sent = SendInput(&inputs, size_of::<INPUT>() as i32);
            if sent == 0 {
                return Err("SendInput failed (target window may be elevated)".into());
            }
        }
        Ok(())
    }

    fn read_clipboard_text() -> Option<String> {
        unsafe {
            if OpenClipboard(None).is_err() {
                return None;
            }
            let handle = GetClipboardData(CF_UNICODETEXT_ID).ok();
            let result = handle.and_then(|h| {
                let ptr = GlobalLock(windows::Win32::Foundation::HGLOBAL(h.0));
                if ptr.is_null() {
                    None
                } else {
                    let mut len = 0usize;
                    let wptr = ptr as *const u16;
                    while *wptr.add(len) != 0 {
                        len += 1;
                    }
                    let slice = std::slice::from_raw_parts(wptr, len);
                    let txt = String::from_utf16_lossy(slice);
                    let _ = GlobalUnlock(windows::Win32::Foundation::HGLOBAL(h.0));
                    Some(txt)
                }
            });
            let _ = CloseClipboard();
            result
        }
    }

    fn write_clipboard_text(text: &str) -> Result<(), String> {
        let mut wide: Vec<u16> = text.encode_utf16().collect();
        wide.push(0);
        let bytes = wide.len() * 2;
        unsafe {
            OpenClipboard(None).map_err(|e| e.to_string())?;
            let _ = EmptyClipboard();
            let hmem = GlobalAlloc(GMEM_MOVEABLE, bytes).map_err(|e| {
                let _ = CloseClipboard();
                e.to_string()
            })?;
            let dst = GlobalLock(hmem) as *mut u16;
            if dst.is_null() {
                let _ = CloseClipboard();
                return Err("GlobalLock failed".into());
            }
            copy_nonoverlapping(wide.as_ptr(), dst, wide.len());
            let _ = GlobalUnlock(hmem);
            let _ = SetClipboardData(
                CF_UNICODETEXT_ID,
                windows::Win32::Foundation::HANDLE(hmem.0),
            );
            let _ = CloseClipboard();
        }
        Ok(())
    }

    pub fn clipboard_paste_and_restore(text: &str, use_ctrl_shift_v: bool) -> Result<(), String> {
        let backup = read_clipboard_text();
        write_clipboard_text(text)?;

        let mut inputs = Vec::new();
        inputs.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: VK_CONTROL,
                    wScan: 0,
                    dwFlags: Default::default(),
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        });
        if use_ctrl_shift_v {
            inputs.push(INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VK_SHIFT,
                        wScan: 0,
                        dwFlags: Default::default(),
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            });
        }
        inputs.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: VK_V,
                    wScan: 0,
                    dwFlags: Default::default(),
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        });
        inputs.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: VK_V,
                    wScan: 0,
                    dwFlags: KEYEVENTF_KEYUP,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        });
        if use_ctrl_shift_v {
            inputs.push(INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VK_SHIFT,
                        wScan: 0,
                        dwFlags: KEYEVENTF_KEYUP,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            });
        }
        inputs.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: VK_CONTROL,
                    wScan: 0,
                    dwFlags: KEYEVENTF_KEYUP,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        });

        unsafe {
            SendInput(&inputs, size_of::<INPUT>() as i32);
        }

        if let Some(prev) = backup {
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(320));
                let _ = write_clipboard_text(&prev);
            });
        }
        Ok(())
    }

    pub fn send_backspaces(count: usize) {
        if count == 0 {
            return;
        }
        let mut inputs = Vec::with_capacity(count * 2);
        for _ in 0..count {
            inputs.push(INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VK_BACK,
                        wScan: 0,
                        dwFlags: Default::default(),
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            });
            inputs.push(INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VK_BACK,
                        wScan: 0,
                        dwFlags: KEYEVENTF_KEYUP,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            });
        }
        unsafe {
            SendInput(&inputs, size_of::<INPUT>() as i32);
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use super::ForegroundAppInfo;

    pub fn configure_overlay_exstyle(_hwnd_isize: isize) {}
    pub fn foreground_app() -> ForegroundAppInfo {
        ForegroundAppInfo {
            process_name: "non-windows".into(),
            window_title: String::new(),
        }
    }
    pub fn send_unicode_text(_text: &str, _slow_delay_ms: u64) -> Result<(), String> {
        Ok(())
    }
    pub fn clipboard_paste_and_restore(_text: &str, _use_ctrl_shift_v: bool) -> Result<(), String> {
        Ok(())
    }
    pub fn send_backspaces(_count: usize) {}
}

pub fn set_overlay_non_focusable(hwnd_isize: isize) {
    platform::configure_overlay_exstyle(hwnd_isize);
}

pub fn get_foreground_app() -> ForegroundAppInfo {
    platform::foreground_app()
}

pub fn insert_text(text: &str, method: &str) -> Result<(), String> {
    match method {
        "clipboard_paste" => platform::clipboard_paste_and_restore(text, false),
        "terminal_paste" => platform::clipboard_paste_and_restore(text, true),
        "slow_typing" => platform::send_unicode_text(text, 8),
        _ => platform::send_unicode_text(text, 0),
    }
}

pub fn undo_chars(count: usize) {
    platform::send_backspaces(count);
}
