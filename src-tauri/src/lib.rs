use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose, Engine as _};
use rand::{rngs::OsRng, RngCore};

// ── Encryption helpers ────────────────────────────────────────────────────

fn aes_cipher(key_hex: &str) -> Result<Aes256Gcm, String> {
    let key_bytes = hex::decode(key_hex).map_err(|e| format!("Bad key hex: {e}"))?;
    Aes256Gcm::new_from_slice(&key_bytes).map_err(|e| format!("Bad key length: {e}"))
}

/// Dedicated directory for temp-decrypted previews — wiped on every launch so
/// plaintext never outlives a crash.
fn preview_dir() -> std::path::PathBuf {
    std::env::temp_dir().join("tresor-preview")
}

/// Reduce a caller-supplied file name to its final component, rejecting
/// anything that could escape the target directory (`..\evil`, absolute paths).
fn safe_file_name(name: &str) -> Result<std::ffi::OsString, String> {
    match std::path::Path::new(name).file_name() {
        Some(n) if n != ".." => Ok(n.to_os_string()),
        _ => Err("Invalid file name".to_string()),
    }
}

/// Encrypt a file in-place: reads src_path, writes [nonce(12)][ciphertext+tag] to dest_path.
#[tauri::command]
fn encrypt_file(src_path: String, dest_path: String, key_hex: String) -> Result<(), String> {
    let plaintext = std::fs::read(&src_path).map_err(|e| e.to_string())?;
    let cipher = aes_cipher(&key_hex)?;

    let mut nonce_bytes = [0u8; 12];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_ref())
        .map_err(|e| format!("Encrypt error: {e}"))?;

    let mut out = Vec::with_capacity(12 + ciphertext.len());
    out.extend_from_slice(&nonce_bytes);
    out.extend_from_slice(&ciphertext);

    std::fs::write(&dest_path, &out).map_err(|e| e.to_string())?;
    Ok(())
}

/// Decrypt a file and return its contents as a base64 string (for in-app preview).
#[tauri::command]
fn decrypt_to_base64(src_path: String, key_hex: String) -> Result<String, String> {
    let data = std::fs::read(&src_path).map_err(|e| e.to_string())?;
    if data.len() < 12 {
        return Err("File too small to be encrypted".into());
    }
    let (nonce_bytes, ciphertext) = data.split_at(12);
    let cipher = aes_cipher(&key_hex)?;
    let nonce = Nonce::from_slice(nonce_bytes);

    let plaintext = cipher
        .decrypt(nonce, ciphertext)
        .map_err(|_| "Decryption failed — wrong key or corrupt file".to_string())?;

    Ok(general_purpose::STANDARD.encode(&plaintext))
}

/// Decrypt a file to the OS temp directory and return the temp path (for opening externally).
#[tauri::command]
fn decrypt_to_temp(
    src_path: String,
    key_hex: String,
    file_name: String,
) -> Result<String, String> {
    let data = std::fs::read(&src_path).map_err(|e| e.to_string())?;
    if data.len() < 12 {
        return Err("File too small to be encrypted".into());
    }
    let (nonce_bytes, ciphertext) = data.split_at(12);
    let cipher = aes_cipher(&key_hex)?;
    let nonce = Nonce::from_slice(nonce_bytes);

    let plaintext = cipher
        .decrypt(nonce, ciphertext)
        .map_err(|_| "Decryption failed — wrong key or corrupt file".to_string())?;

    let dir = preview_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let temp_path = dir.join(safe_file_name(&file_name)?);
    std::fs::write(&temp_path, &plaintext).map_err(|e| e.to_string())?;

    temp_path
        .to_str()
        .map(|s| s.to_string())
        .ok_or_else(|| "Invalid temp path".to_string())
}

/// Delete a temp-decrypted preview file. Restricted to the preview directory —
/// this command must not be usable as an arbitrary file deleter.
#[tauri::command]
fn delete_file(path: String) -> Result<(), String> {
    let target = std::path::Path::new(&path);
    let escapes = target
        .components()
        .any(|c| c == std::path::Component::ParentDir);
    if escapes || !target.starts_with(preview_dir()) {
        return Err("Path is outside the preview directory".to_string());
    }
    match std::fs::remove_file(target) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

/// Delete every temp-decrypted preview. Files still open in another program
/// are skipped; they are retried on lock, on quit and at the next launch.
#[tauri::command]
fn clear_previews() {
    let Ok(entries) = std::fs::read_dir(preview_dir()) else {
        return;
    };
    for entry in entries.flatten() {
        let _ = std::fs::remove_file(entry.path());
    }
}

// ── App entry point ───────────────────────────────────────────────────────

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            use tauri::{
                menu::{Menu, MenuItem},
                tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
                Manager,
            };

            // Remove plaintext previews left behind if the last session crashed
            clear_previews();

            let show_item =
                MenuItem::with_id(app, "show", "Show Tresor", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                })
                .build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            encrypt_file,
            decrypt_to_base64,
            decrypt_to_temp,
            delete_file,
            clear_previews,
        ])
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|_app, event| {
            if let tauri::RunEvent::Exit = event {
                clear_previews();
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: &str = "000102030405060708090a0b0c0d0e0f000102030405060708090a0b0c0d0e0f";

    fn unique_temp(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(format!("tresor-test-{}-{name}", std::process::id()))
    }

    #[test]
    fn safe_file_name_keeps_plain_names() {
        assert_eq!(safe_file_name("passport.pdf").unwrap(), "passport.pdf");
    }

    #[test]
    fn safe_file_name_strips_traversal_components() {
        assert_eq!(safe_file_name("..\\..\\evil.exe").unwrap(), "evil.exe");
        assert_eq!(safe_file_name("/etc/passwd").unwrap(), "passwd");
    }

    #[test]
    fn safe_file_name_rejects_directory_only_input() {
        assert!(safe_file_name("..").is_err());
        assert!(safe_file_name("").is_err());
        assert!(safe_file_name("C:\\").is_err());
    }

    #[test]
    fn safe_file_name_neutralizes_injection_payloads() {
        // The IPC `file_name` argument is only ever used as a single filesystem
        // path component (joined onto the preview dir) and never passed to a
        // shell, so shell metacharacters are inert — but the function must still
        // collapse any payload to one separator-free component so it cannot
        // escape the preview directory. Path-injection (traversal) is stripped;
        // command-injection characters survive only as a literal file name.
        assert_eq!(safe_file_name("../../../etc/passwd").unwrap(), "passwd");
        assert_eq!(
            safe_file_name("..\\..\\Windows\\System32\\cmd.exe").unwrap(),
            "cmd.exe"
        );
        assert_eq!(safe_file_name("a/b/c/../../escape.pdf").unwrap(), "escape.pdf");
        // Shell metacharacters: returned verbatim as a name, never executed.
        assert_eq!(safe_file_name("$(whoami).pdf").unwrap(), "$(whoami).pdf");
        assert_eq!(safe_file_name("`id`.pdf").unwrap(), "`id`.pdf");
        assert_eq!(safe_file_name("a; rm -rf ~.pdf").unwrap(), "a; rm -rf ~.pdf");
        // None of these contain a path separator, so the result can only ever
        // live directly inside the preview dir.
        for payload in ["$(whoami).pdf", "`id`.pdf", "a; rm -rf ~.pdf"] {
            let name = safe_file_name(payload).unwrap();
            assert!(!name.to_string_lossy().contains('/'));
            assert!(!name.to_string_lossy().contains('\\'));
        }
    }

    #[test]
    fn aes_cipher_rejects_bad_keys() {
        assert!(aes_cipher("not-hex").is_err());
        assert!(aes_cipher("0011").is_err()); // too short
    }

    #[test]
    fn encrypt_then_decrypt_roundtrips() {
        let src = unique_temp("plain.txt");
        let enc = unique_temp("enc.bin");
        std::fs::write(&src, b"vault contents").unwrap();

        encrypt_file(
            src.to_str().unwrap().into(),
            enc.to_str().unwrap().into(),
            KEY.into(),
        )
        .unwrap();

        let b64 = decrypt_to_base64(enc.to_str().unwrap().into(), KEY.into()).unwrap();
        let decoded = general_purpose::STANDARD.decode(b64).unwrap();
        assert_eq!(decoded, b"vault contents");

        let _ = std::fs::remove_file(&src);
        let _ = std::fs::remove_file(&enc);
    }

    #[test]
    fn decrypt_with_wrong_key_fails_cleanly() {
        let src = unique_temp("plain2.txt");
        let enc = unique_temp("enc2.bin");
        std::fs::write(&src, b"secret").unwrap();
        encrypt_file(
            src.to_str().unwrap().into(),
            enc.to_str().unwrap().into(),
            KEY.into(),
        )
        .unwrap();

        let wrong = KEY.replace('0', "f");
        let err = decrypt_to_base64(enc.to_str().unwrap().into(), wrong).unwrap_err();
        assert!(err.contains("Decryption failed"));

        let _ = std::fs::remove_file(&src);
        let _ = std::fs::remove_file(&enc);
    }

    #[test]
    fn delete_file_refuses_paths_outside_preview_dir() {
        let outside = unique_temp("outside.txt");
        std::fs::write(&outside, b"x").unwrap();
        assert!(delete_file(outside.to_str().unwrap().into()).is_err());
        assert!(outside.exists());
        let _ = std::fs::remove_file(&outside);
    }

    #[test]
    fn delete_file_refuses_to_climb_out_of_preview_dir() {
        let outside = unique_temp("climb.txt");
        std::fs::write(&outside, b"x").unwrap();
        let sneaky = preview_dir()
            .join("..")
            .join(outside.file_name().unwrap());
        assert!(delete_file(sneaky.to_str().unwrap().into()).is_err());
        assert!(outside.exists());
        let _ = std::fs::remove_file(&outside);
    }

    #[test]
    fn delete_file_treats_a_missing_preview_as_done() {
        let gone = preview_dir().join("never-existed.txt");
        assert!(delete_file(gone.to_str().unwrap().into()).is_ok());
    }

    #[test]
    fn delete_file_removes_preview_files() {
        let dir = preview_dir();
        std::fs::create_dir_all(&dir).unwrap();
        let target = dir.join(format!("del-test-{}.txt", std::process::id()));
        std::fs::write(&target, b"x").unwrap();
        delete_file(target.to_str().unwrap().into()).unwrap();
        assert!(!target.exists());
    }
}
