#!/usr/bin/env node
/**
 * Cross-platform AES-256-GCM encrypted env vault for MyAgents HQ.
 * Lets you safely commit `app/.env.vault` to Git so moving between laptops
 * takes 1 command (`npm run env:unlock`) without exposing plain-text API keys
 * or triggering GitHub Secret Scanning / provider key revocation!
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const APP_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const ENV_LOCAL = path.join(APP_DIR, ".env.local");
const ENV_VAULT = path.join(APP_DIR, ".env.vault");

async function askPassphrase(promptText) {
  if (process.env.ENV_VAULT_PASSWORD?.trim()) {
    return process.env.ENV_VAULT_PASSWORD.trim();
  }
  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question(promptText);
    return answer.trim();
  } finally {
    rl.close();
  }
}

function deriveKey(passphrase, salt) {
  return crypto.scryptSync(passphrase, salt, 32, { N: 16384, r: 8, p: 1 });
}

async function lockEnv() {
  if (!fs.existsSync(ENV_LOCAL)) {
    console.error("Error: app/.env.local tidak ditemukan.");
    process.exit(1);
  }
  const pass = await askPassphrase("Masukkan passphrase untuk mengenkripsi .env.local: ");
  if (pass.length < 6) {
    console.error("Passphrase minimal 6 karakter.");
    process.exit(1);
  }
  const plaintext = fs.readFileSync(ENV_LOCAL, "utf8");
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveKey(pass, salt);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const payload = {
    version: 1,
    algorithm: "aes-256-gcm",
    kdf: "scrypt",
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    tag: authTag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
    updatedAt: new Date().toISOString(),
  };

  fs.writeFileSync(ENV_VAULT, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log("✅ Berhasil! app/.env.vault terenkripsi siap di-commit ke Git dengan aman.");
}

async function unlockEnv() {
  if (!fs.existsSync(ENV_VAULT)) {
    console.error("Error: app/.env.vault tidak ditemukan.");
    process.exit(1);
  }
  const pass = await askPassphrase("Masukkan passphrase untuk membuka .env.vault: ");
  const payload = JSON.parse(fs.readFileSync(ENV_VAULT, "utf8"));
  const salt = Buffer.from(payload.salt, "base64");
  const iv = Buffer.from(payload.iv, "base64");
  const tag = Buffer.from(payload.tag, "base64");
  const ciphertext = Buffer.from(payload.ciphertext, "base64");

  try {
    const key = deriveKey(pass, salt);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
      "utf8",
    );
    fs.writeFileSync(ENV_LOCAL, decrypted, "utf8");
    console.log("✅ Berhasil! app/.env.local sudah dipulihkan lengkap dengan semua API key.");
  } catch {
    console.error("❌ Passphrase salah atau file .env.vault rusak.");
    process.exit(1);
  }
}

const cmd = process.argv[2];
if (cmd === "lock") {
  await lockEnv();
} else if (cmd === "unlock") {
  await unlockEnv();
} else {
  console.log("Gunakan: node scripts/env-vault.mjs <lock|unlock>");
  process.exit(1);
}
