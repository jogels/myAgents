#!/usr/bin/env node
/**
 * Cross-platform setup for video-engine Python Edge TTS virtual environment.
 * Works on macOS, Linux, and Windows.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ENGINE_DIR = path.dirname(new URL(import.meta.url).pathname);
const VENV_DIR = path.join(ENGINE_DIR, ".venv");
const IS_WIN = process.platform === "win32";
const PIP_BIN = path.join(VENV_DIR, IS_WIN ? "Scripts" : "bin", IS_WIN ? "pip.exe" : "pip");
const EDGE_TTS_BIN = path.join(
  VENV_DIR,
  IS_WIN ? "Scripts" : "bin",
  IS_WIN ? "edge-tts.exe" : "edge-tts",
);

function findPython() {
  for (const cmd of IS_WIN ? ["python", "py", "python3"] : ["python3", "python"]) {
    try {
      execFileSync(cmd, ["--version"], { stdio: "ignore" });
      return cmd;
    } catch {
      // try next
    }
  }
  return null;
}

if (fs.existsSync(EDGE_TTS_BIN)) {
  console.log("[setup-tts] edge-tts sudah terpasang di", EDGE_TTS_BIN);
  process.exit(0);
}

const py = findPython();
if (!py) {
  console.warn(
    "[setup-tts] Python 3 tidak ditemukan di PATH. Install Python 3 lalu jalankan ulang `npm run setup:video --prefix app` untuk mengaktifkan voiceover Edge TTS.",
  );
  process.exit(0);
}

console.log(`[setup-tts] Membuat virtualenv di ${VENV_DIR} menggunakan ${py}...`);
execFileSync(py, ["-m", "venv", VENV_DIR], { stdio: "inherit" });
console.log("[setup-tts] Menginstall edge-tts...");
execFileSync(PIP_BIN, ["install", "--quiet", "edge-tts"], { stdio: "inherit" });
console.log("[setup-tts] Selesai! Voiceover Bahasa Indonesia (edge-tts) siap digunakan.");
