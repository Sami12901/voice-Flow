import { execSync } from 'node:child_process';
import os from 'node:os';
import type { HardwareTier, SystemDiagnostics } from '../core/types';

function probeCommand(cmd: string): { installed: boolean; version: string | null } {
  try {
    const output = execSync(cmd, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 2000,
    }).trim();
    const firstLine = output.split('\n')[0]?.trim() || null;
    return { installed: true, version: firstLine };
  } catch {
    return { installed: false, version: null };
  }
}

export function collectSystemDiagnostics(): SystemDiagnostics {
  const cpus = os.cpus();
  const cpuModel = cpus[0]?.model && cpus[0].model !== 'unknown' ? cpus[0].model : 'x86_64 Virtual CPU';
  const cpuCores = cpus.length;
  const totalRamGb = Number((os.totalmem() / 1024 ** 3).toFixed(2));
  const freeRamGb = Number((os.freemem() / 1024 ** 3).toFixed(2));

  const git = probeCommand('git --version');
  const node = probeCommand('node -v');
  const pnpm = probeCommand('pnpm -v');
  const rustc = probeCommand('rustc --version');
  const python = probeCommand('python3 --version');
  const ffmpeg = probeCommand('ffmpeg -version');
  const nvidia = probeCommand('nvidia-smi --query-gpu=name,memory.total --format=csv,noheader');

  let gpuName: string | null = null;
  let vramGb: number | null = null;
  if (nvidia.installed && nvidia.version) {
    const [namePart, memPart] = nvidia.version.split(',').map((s) => s.trim());
    gpuName = namePart || 'NVIDIA GPU';
    const mbMatch = memPart?.match(/(\d+)/);
    if (mbMatch) {
      vramGb = Number((Number(mbMatch[1]) / 1024).toFixed(1));
    }
  }

  let recommendedTier: HardwareTier = 'low';
  let recommendedModelId = 'ggml-base-q5_1';

  if (vramGb !== null && vramGb >= 8) {
    recommendedTier = 'high';
    recommendedModelId = 'ggml-large-v3-turbo-q5_0';
  } else if ((vramGb !== null && vramGb >= 4) || (totalRamGb >= 12 && cpuCores >= 6)) {
    recommendedTier = 'mid';
    recommendedModelId = 'ggml-small-q5_1';
  }

  const isWindows = os.platform() === 'win32';

  return {
    os: `${os.type()} ${os.release()} (${os.platform()})`,
    arch: os.arch(),
    cpuModel,
    cpuCores,
    totalRamGb,
    freeRamGb,
    gpuName,
    vramGb,
    recommendedTier,
    recommendedModelId,
    tools: [
      {
        name: 'Windows 10/11 Host',
        requiredFor: 'Win32 SendInput & WH_KEYBOARD_LL global hook',
        installed: isWindows,
        version: isWindows ? os.release() : `Running on ${os.platform()} sandbox`,
        installCommand: 'Target Windows 10 22H2 / Windows 11 for native Tauri binary',
      },
      {
        name: 'Node.js LTS',
        requiredFor: 'React frontend, Express API, Vitest/node:test',
        installed: node.installed,
        version: node.version,
        installCommand: 'winget install OpenJS.NodeJS.LTS',
      },
      {
        name: 'pnpm',
        requiredFor: 'Workspace package manager (optional, npm works)',
        installed: pnpm.installed,
        version: pnpm.version,
        installCommand: 'corepack enable && corepack prepare pnpm@latest --activate',
      },
      {
        name: 'Rust (rustup + cargo)',
        requiredFor: 'Tauri 2 backend, cpal audio, whisper-rs, SQLite',
        installed: rustc.installed,
        version: rustc.version,
        installCommand: 'winget install Rustlang.Rustup',
      },
      {
        name: 'Git',
        requiredFor: 'Version control & milestone tags',
        installed: git.installed,
        version: git.version,
        installCommand: 'winget install Git.Git',
      },
      {
        name: 'Python 3.10+',
        requiredFor: 'Optional faster-whisper sidecar & jiwer WER evaluation',
        installed: python.installed,
        version: python.version,
        installCommand: 'winget install Python.Python.3.11',
      },
      {
        name: 'FFmpeg',
        requiredFor: 'Audio fixture conversion & 16kHz PCM resampling',
        installed: ffmpeg.installed,
        version: ffmpeg.version?.replace('ffmpeg version ', '').split(' ')[0] ?? null,
        installCommand: 'winget install Gyan.FFmpeg',
      },
      {
        name: 'NVIDIA CUDA / GPU',
        requiredFor: 'whisper.cpp GPU acceleration (<1.5s latency)',
        installed: nvidia.installed,
        version: gpuName ? `${gpuName} (${vramGb ?? '?'} GB VRAM)` : null,
        installCommand: 'Install CUDA Toolkit 12.x (CPU int8 fallback active automatically)',
      },
    ],
    checkedAt: new Date().toISOString(),
  };
}
