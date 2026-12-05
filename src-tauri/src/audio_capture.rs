use cpal::traits::{DeviceTrait, HostTrait};

#[derive(Debug, Clone, serde::Serialize)]
pub struct AudioInputInfo {
    pub name: String,
    pub default_rate: u32,
    pub channels: u16,
}

pub fn list_input_devices() -> Vec<AudioInputInfo> {
    let host = cpal::default_host();
    let mut list = Vec::new();
    if let Ok(devices) = host.input_devices() {
        for dev in devices {
            if let Ok(name) = dev.name() {
                if let Ok(cfg) = dev.default_input_config() {
                    list.push(AudioInputInfo {
                        name,
                        default_rate: cfg.sample_rate().0,
                        channels: cfg.channels(),
                    });
                }
            }
        }
    }
    list
}
