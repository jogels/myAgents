import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { sendTelegramMessage } from "@/lib/integrations/telegram";
import {
  computeDailyChannelMatrix,
  readStudioStore,
  writeStudioStore,
} from "@/lib/store/studioStore";

const execFileAsync = promisify(execFile);

const RENDERS_DIR = path.join(process.cwd(), "data", "renders");
const RENDER_SCRIPT = path.resolve(
  process.cwd(),
  "..",
  "video-engine",
  "render-job.mjs",
);

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      jobId?: string;
      voice?: string;
    };
    const jobId = String(body.jobId || "").trim();
    const voice = String(body.voice || "id-ID-ArdiNeural").trim();

    if (!jobId) {
      return NextResponse.json({ ok: false, error: "jobId wajib diisi." }, { status: 400 });
    }
    if (!existsSync(RENDER_SCRIPT)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Engine render Remotion tidak ditemukan di video-engine/render-job.mjs.",
        },
        { status: 500 },
      );
    }

    const store = await readStudioStore();
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) {
      return NextResponse.json(
        { ok: false, error: "Job konten tidak ditemukan." },
        { status: 404 },
      );
    }
    const channel = store.channels.find((c) => c.id === job.channelId);

    // Mark job as rendering in Neon DB right away
    job.status = "rendering";
    job.updatedAt = new Date().toISOString();
    await writeStudioStore(store);

    await fs.mkdir(RENDERS_DIR, { recursive: true });
    const safeId = job.id.replace(/[^a-zA-Z0-9_-]/g, "");
    const outFilename = `${safeId}.mp4`;
    const outPath = path.join(RENDERS_DIR, outFilename);
    const tmpSpecPath = path.join(os.tmpdir(), `spec-${safeId}-${Date.now()}.json`);

    const renderPayload = {
      jobId: job.id,
      title: job.title,
      hook: job.hook,
      script: job.script,
      channelName: channel?.name || "MyAgents Studio",
      channelHandle: channel?.handle || "",
      templateId: job.videoSpec?.templateId || channel?.templateId || "anim-explainer-9x16",
      brandColor: job.videoSpec?.brandColor || channel?.brandColor || "#a855f7",
      captionStyle: job.videoSpec?.captionStyle || "bold_karaoke",
      fps: job.videoSpec?.fps || 30,
      voice,
      scenes: job.videoSpec?.scenes ?? [],
    };

    await fs.writeFile(tmpSpecPath, JSON.stringify(renderPayload, null, 2), "utf8");

    try {
      const { stdout } = await execFileAsync(
        process.execPath,
        [RENDER_SCRIPT, "--input", tmpSpecPath, "--output", outPath],
        {
          cwd: path.resolve(process.cwd(), "..", "video-engine"),
          timeout: 420_000,
          maxBuffer: 10 * 1024 * 1024,
        },
      );

      const lines = stdout
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      let renderMeta: {
        durationSec?: number;
        sizeBytes?: number;
        aiArtworkCount?: number;
        scenesCount?: number;
        hasAudio?: boolean;
        voice?: string;
      } = {};
      for (let i = lines.length - 1; i >= 0; i--) {
        if (lines[i].startsWith("{") && lines[i].endsWith("}")) {
          try {
            renderMeta = JSON.parse(lines[i]);
            break;
          } catch {
            // Continue searching
          }
        }
      }

      const freshStore = await readStudioStore();
      const freshJob = freshStore.jobs.find((j) => j.id === jobId);
      const cacheBust = Date.now();
      const outputUrl = `/api/renders/${outFilename}?v=${cacheBust}`;

      if (freshJob) {
        freshJob.outputUrl = outputUrl;
        freshJob.status = "review";
        freshJob.notes = `Rendered MP4 (${renderMeta.durationSec ?? "?"}s · Kurzgesagt Vector Style · ${
          renderMeta.hasAudio ? `Suara ${renderMeta.voice}` : "Visual only"
        })`;
        freshJob.updatedAt = new Date().toISOString();
        await writeStudioStore(freshStore);
      }

      // Send proactive Telegram notification to Boss that video is ready for review
      const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
      void sendTelegramMessage({
        text: [
          `🎬 Video selesai dirender oleh Remotion!`,
          `📺 Akun: ${channel?.name || "-"} ${channel?.handle || ""}`,
          `📝 Judul: ${job.title}`,
          `⏱️ Durasi: ${renderMeta.durationSec ?? "?"} detik (${
            renderMeta.hasAudio ? `Suara AI: ${renderMeta.voice}` : "Visual Only"
          })`,
          `👀 Buka Studio Control Tower untuk preview & download: ${appUrl}`,
        ].join("\n"),
      }).catch(() => {});

      return NextResponse.json({
        ok: true,
        outputUrl,
        renderMeta,
        channels: freshStore.channels,
        jobs: freshStore.jobs,
        matrix: computeDailyChannelMatrix(freshStore),
      });
    } catch (renderErr) {
      const freshStore = await readStudioStore();
      const freshJob = freshStore.jobs.find((j) => j.id === jobId);
      if (freshJob && freshJob.status === "rendering") {
        freshJob.status = "scripted";
        freshJob.updatedAt = new Date().toISOString();
        await writeStudioStore(freshStore);
      }
      const errObj = renderErr as Error & { stderr?: string };
      const errDetail =
        (errObj?.stderr && errObj.stderr.trim()) ||
        (renderErr instanceof Error ? renderErr.message : "Render Remotion gagal");
      return NextResponse.json(
        {
          ok: false,
          error: `Render Remotion gagal: ${errDetail.slice(0, 600)}`,
          channels: freshStore.channels,
          jobs: freshStore.jobs,
          matrix: computeDailyChannelMatrix(freshStore),
        },
        { status: 500 },
      );
    } finally {
      await fs.rm(tmpSpecPath, { force: true }).catch(() => {});
    }
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Render API error" },
      { status: 500 },
    );
  }
}
