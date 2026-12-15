#!/usr/bin/env node
/**
 * Programmatic Video Renderer for MyAgents HQ:
 * - Free Pixar/2D Cartoon AI Illustrations per scene (Pollinations, cached locally)
 * - Free Indonesian Neural Voiceover (Edge TTS)
 * - Copyright-free playful marimba BGM synthesized in Node
 * - Remotion 1080x1920 30fps H.264 Cinema 2.5D compositing
 */
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const execFileAsync = promisify(execFile);
const ENGINE_DIR = path.dirname(new URL(import.meta.url).pathname);
const ENTRY_POINT = path.join(ENGINE_DIR, "src", "index.ts");
const VENV_EDGE_TTS = path.join(
  ENGINE_DIR,
  ".venv",
  process.platform === "win32" ? "Scripts" : "bin",
  process.platform === "win32" ? "edge-tts.exe" : "edge-tts",
);

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--") && i + 1 < argv.length) {
      out[argv[i].slice(2)] = argv[i + 1];
      i++;
    }
  }
  return out;
}

function estimateMp3DurationSec(filePath) {
  try {
    const stat = fs.statSync(filePath);
    // Edge TTS default output is 48kbps CBR MP3 (~6000 bytes/sec)
    return Math.max(stat.size / 6000 + 0.45, 2.2);
  } catch {
    return 4;
  }
}

async function generateSceneAudio(text, voice, outPath) {
  if (!text?.trim() || voice === "none") return null;
  if (!fs.existsSync(VENV_EDGE_TTS)) return null;
  try {
    await execFileAsync(
      VENV_EDGE_TTS,
      ["--voice", voice, "--text", text.trim(), "--write-media", outPath],
      { timeout: 30000 },
    );
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 200) {
      return {
        path: outPath,
        durationSec: estimateMp3DurationSec(outPath),
      };
    }
  } catch (err) {
    console.error("[TTS] fallback visual only:", err?.message || err);
  }
  return null;
}

function buildCartoonPrompt(sc, title) {
  const baseDesc =
    (sc.illustrationPrompt && sc.illustrationPrompt.trim()) ||
    (sc.visualDirection && sc.visualDirection.trim()) ||
    sc.onScreenText ||
    title;
  // Keep prompt punchy & concise (< 260 chars) so URL-based image generators respond fast & reliably
  const shortDesc = baseDesc.slice(0, 175).trim();
  return `3D Pixar Disney comedy cartoon, ${shortDesc}, bright colors, cinematic lighting, no text`;
}

async function generateCartoonIllustration(sc, title, cachePath, seed) {
  if (fs.existsSync(cachePath) && fs.statSync(cachePath).size > 15000) {
    return cachePath;
  }

  const prompt = buildCartoonPrompt(sc, title);

  // 1. Optional HuggingFace Free Inference API (FLUX.1-schnell) if HF_TOKEN is set
  const hfToken = process.env.HF_TOKEN?.trim();
  if (hfToken) {
    try {
      const hfRes = await fetch(
        "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${hfToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            inputs: prompt,
            parameters: { width: 768, height: 1344 },
          }),
          signal: AbortSignal.timeout(45000),
        },
      );
      const ct = (hfRes.headers.get("content-type") || "").toLowerCase();
      if (hfRes.ok && ct.startsWith("image/")) {
        const buf = Buffer.from(await hfRes.arrayBuffer());
        if (buf.length > 15000) {
          fs.mkdirSync(path.dirname(cachePath), { recursive: true });
          fs.writeFileSync(cachePath, buf);
          return cachePath;
        }
      }
    } catch (err) {
      console.error("[ART] HF fallback to Pollinations:", err?.message || err);
    }
  }

  // 2. Free zero-key Pollinations (called sequentially with polite pacing!)
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
    prompt,
  )}?width=768&height=1344&seed=${seed}&nologo=true`;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        },
        signal: AbortSignal.timeout(55000),
      });
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      if (res.ok && ct.startsWith("image/")) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 15000) {
          fs.mkdirSync(path.dirname(cachePath), { recursive: true });
          fs.writeFileSync(cachePath, buf);
          return cachePath;
        }
      } else {
        console.error(`[ART] Pollinations attempt ${attempt}: HTTP ${res.status} (${ct})`);
      }
    } catch (err) {
      console.error(`[ART] Pollinations attempt ${attempt} err:`, err?.message || err);
    }
    if (attempt < 3) {
      await new Promise((r) => setTimeout(r, 6000 * attempt));
    }
  }

  return null;
}

/**
 * Generates a cheerful, light, copyright-free marimba/plucked BGM WAV loop (~8s)
 * so short cartoon videos sound lively and polished beneath voiceover narration.
 */
function generatePlayfulBgmWav(outPath) {
  const sampleRate = 22050;
  const bpm = 112;
  const beatSec = 60 / bpm;
  const totalBeats = 16; // 4 bars seamless loop
  const totalSec = totalBeats * beatSec;
  const numSamples = Math.floor(sampleRate * totalSec);
  const pcm = new Int16Array(numSamples);

  // Cheerful C-major / A-minor / F-major / G-major marimba melody (Hz)
  const melody = [
    523.25, 659.25, 783.99, 659.25, // C5 E5 G5 E5
    440.0, 523.25, 659.25, 523.25,  // A4 C5 E5 C5
    349.23, 440.0, 523.25, 440.0,   // F4 A4 C5 A4
    392.0, 493.88, 587.33, 659.25,  // G4 B4 D5 E5
  ];
  const bass = [
    130.81, 130.81, 130.81, 130.81, // C3
    110.0, 110.0, 110.0, 110.0,     // A2
    174.61, 174.61, 174.61, 174.61, // F3
    196.0, 196.0, 196.0, 196.0,     // G3
  ];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatFloat = t / beatSec;
    const beatIdx = Math.floor(beatFloat) % totalBeats;
    const inBeat = (beatFloat - Math.floor(beatFloat)) * beatSec;

    // Warm marimba pluck envelope
    const melEnv = Math.exp(-inBeat * 8.5) * Math.min(inBeat * 140, 1);
    const freq = melody[beatIdx];
    const mel =
      (Math.sin(2 * Math.PI * freq * t) * 0.7 +
        Math.sin(2 * Math.PI * freq * 2 * t) * 0.18) *
      melEnv;

    // Soft bouncy bass on beats 0 & 2 of each bar
    const bassEnv =
      beatIdx % 2 === 0 ? Math.exp(-inBeat * 5.0) * Math.min(inBeat * 90, 1) : 0;
    const bFreq = bass[beatIdx];
    const bWave = Math.sin(2 * Math.PI * bFreq * t) * bassEnv * 0.45;

    const sample = Math.max(-1, Math.min(1, (mel * 0.55 + bWave) * 0.5));
    pcm[i] = Math.round(sample * 32767);
  }

  const dataSize = numSamples * 2;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  const wavBuf = Buffer.concat([header, Buffer.from(pcm.buffer)]);
  fs.writeFileSync(outPath, wavBuf);
  return outPath;
}

const MIME_BY_EXT = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

function startStaticServer(roots) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const safeName = path.basename((req.url || "/").split("?")[0]);
      let fullPath = null;
      for (const dir of roots) {
        const candidate = path.join(dir, safeName);
        if (fs.existsSync(candidate)) {
          fullPath = candidate;
          break;
        }
      }
      if (!fullPath) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }

      const ext = path.extname(fullPath).toLowerCase();
      const stat = fs.statSync(fullPath);
      const total = stat.size;
      const baseHeaders = {
        "Content-Type": MIME_BY_EXT[ext] || "application/octet-stream",
        "Accept-Ranges": "bytes",
        "Access-Control-Allow-Origin": "*",
      };

      if (req.method === "HEAD") {
        res.writeHead(200, { ...baseHeaders, "Content-Length": String(total) });
        res.end();
        return;
      }

      const range = req.headers.range;
      if (range) {
        const match = range.match(/bytes=(\d+)-(\d*)/);
        const start = match ? Number(match[1]) : 0;
        const end = match && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
        res.writeHead(206, {
          ...baseHeaders,
          "Content-Range": `bytes ${start}-${end}/${total}`,
          "Content-Length": String(end - start + 1),
        });
        fs.createReadStream(fullPath, { start, end }).pipe(res);
        return;
      }

      res.writeHead(200, { ...baseHeaders, "Content-Length": String(total) });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.input || !args.output) {
    console.error("Usage: node render-job.mjs --input <job.json> --output <out.mp4>");
    process.exit(1);
  }

  const jobInput = JSON.parse(fs.readFileSync(args.input, "utf8"));
  const fps = Number(jobInput.fps) || 30;
  const voice = String(jobInput.voice || "id-ID-ArdiNeural").trim();
  const rawScenes =
    Array.isArray(jobInput.scenes) && jobInput.scenes.length > 0
      ? jobInput.scenes
      : [
          {
            index: 1,
            startSec: 0,
            endSec: 6,
            onScreenText: jobInput.title || "MyAgents Video",
            voiceover: jobInput.script || jobInput.hook || jobInput.title || "",
            visualDirection: "Expressive 3D Pixar animated cartoon host explaining a fun topic",
            transition: "zoom_in",
          },
        ];

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myagents-render-"));
  const scenesCacheDir = path.join(path.dirname(args.output), "scenes");
  fs.mkdirSync(scenesCacheDir, { recursive: true });
  let assetServer;

  try {
    // 1. Synthesize playful background music WAV
    const bgmFilename = "bgm-playful.wav";
    generatePlayfulBgmWav(path.join(tmpDir, bgmFilename));

    // 2. Generate Voiceovers in parallel (fast) + Cartoon Illustrations SEQUENTIALLY (respects free API rate limits!)
    const ttsResults = await Promise.all(
      rawScenes.map(async (sc, i) => {
        const audioFilename = `scene-${i + 1}.mp3`;
        const audioPath = path.join(tmpDir, audioFilename);
        const tts = await generateSceneAudio(
          sc.voiceover || sc.onScreenText,
          voice,
          audioPath,
        );
        return {
          audioFilename: tts ? audioFilename : undefined,
          audioDurationSec: tts?.durationSec,
        };
      }),
    );

    // Pure Kurzgesagt Flat-Vector mode by default (razor-sharp, zero watermarks, instant, 100% consistent!)
    // Set USE_AI_RASTER_ART=true in env only if you explicitly want raster AI images overlaid.
    const useRasterArt = process.env.USE_AI_RASTER_ART?.trim().toLowerCase() === "true";
    const imgResults = [];
    for (let i = 0; i < rawScenes.length; i++) {
      if (!useRasterArt) {
        imgResults.push({ imgFilename: undefined });
        continue;
      }
      const sc = rawScenes[i];
      const promptText = buildCartoonPrompt(sc, jobInput.title || "");
      const promptHash = crypto
        .createHash("md5")
        .update(promptText)
        .digest("hex")
        .slice(0, 10);
      const safeJob = String(jobInput.jobId || "job").replace(/[^a-zA-Z0-9_-]/g, "");
      const imgFilename = `${safeJob}-s${i + 1}-${promptHash}.jpg`;
      const imgCachePath = path.join(scenesCacheDir, imgFilename);

      const hadCache = fs.existsSync(imgCachePath);
      const imgPath = await generateCartoonIllustration(
        sc,
        jobInput.title || "",
        imgCachePath,
        100 + i * 37,
      );
      imgResults.push({ imgFilename: imgPath ? imgFilename : undefined });
      if (!hadCache && i < rawScenes.length - 1) {
        await new Promise((r) => setTimeout(r, 6500));
      }
    }

    const sceneResults = rawScenes.map((_, i) => ({
      idx: i,
      audioFilename: ttsResults[i].audioFilename,
      audioDurationSec: ttsResults[i].audioDurationSec,
      imgFilename: imgResults[i].imgFilename,
    }));

    const srv = await startStaticServer([tmpDir, scenesCacheDir]);
    assetServer = srv.server;
    const baseUrl = srv.baseUrl;

    const audioEnabled = sceneResults.some((r) => Boolean(r.audioFilename));
    const aiArtworkCount = sceneResults.filter((r) => Boolean(r.imgFilename)).length;

    let cursorFrame = 0;
    const renderScenes = rawScenes.map((sc, idx) => {
      const info = sceneResults[idx];
      const specDurSec = Math.max(Number(sc.endSec || 0) - Number(sc.startSec || 0), 3);
      const finalDurSec = info?.audioDurationSec
        ? Math.max(info.audioDurationSec, 2.5)
        : Math.min(Math.max(specDurSec, 3), 12);
      const durationInFrames = Math.max(Math.round(finalDurSec * fps), fps * 2);
      const item = {
        index: Number(sc.index || idx + 1),
        startFrame: cursorFrame,
        durationInFrames,
        onScreenText: String(sc.onScreenText || "").trim(),
        voiceover: String(sc.voiceover || "").trim(),
        visualDirection: String(sc.visualDirection || "").trim(),
        visualType: sc.visualType ? String(sc.visualType).trim() : undefined,
        sceneData:
          typeof sc.sceneData === "object" && sc.sceneData !== null
            ? sc.sceneData
            : undefined,
        transition: String(sc.transition || "zoom_in"),
        audioUrl: info?.audioFilename ? `${baseUrl}/${info.audioFilename}` : undefined,
        imageUrl: info?.imgFilename ? `${baseUrl}/${info.imgFilename}` : undefined,
      };
      cursorFrame += durationInFrames;
      return item;
    });

    const inputProps = {
      title: String(jobInput.title || "MyAgents Animation"),
      channelName: String(jobInput.channelName || "MyAgents Studio"),
      channelHandle: String(jobInput.channelHandle || ""),
      hook: String(jobInput.hook || ""),
      templateId: String(jobInput.templateId || "anim-explainer-9x16"),
      brandColor: String(jobInput.brandColor || "#f4f755"),
      captionStyle:
        jobInput.captionStyle === "minimal_clean" ||
        jobInput.captionStyle === "kinetic_pop"
          ? jobInput.captionStyle
          : "bold_karaoke",
      fps,
      bgmUrl: `${baseUrl}/${bgmFilename}`,
      scenes: renderScenes,
    };

    const bundleLocation = await bundle({
      entryPoint: ENTRY_POINT,
      webpackOverride: (config) => config,
    });

    const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE?.trim() || undefined;

    const composition = await selectComposition({
      serveUrl: bundleLocation,
      id: "ShortAnimation",
      inputProps,
      browserExecutable,
      timeoutInMilliseconds: 60000,
    });

    fs.mkdirSync(path.dirname(args.output), { recursive: true });

    await renderMedia({
      composition,
      serveUrl: bundleLocation,
      codec: "h264",
      outputLocation: args.output,
      inputProps,
      browserExecutable,
      concurrency: 2,
      pixelFormat: "yuv420p",
      timeoutInMilliseconds: 60000,
    });

    const stat = fs.statSync(args.output);
    console.log(
      JSON.stringify({
        ok: true,
        outputPath: args.output,
        sizeBytes: stat.size,
        durationSec: Number((composition.durationInFrames / fps).toFixed(1)),
        scenesCount: renderScenes.length,
        aiArtworkCount,
        hasAudio: audioEnabled,
        hasBgm: true,
        voice: audioEnabled ? voice : "none",
      }),
    );
  } finally {
    if (assetServer) {
      assetServer.close();
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err?.stack || err?.message || String(err));
  process.exit(1);
});
