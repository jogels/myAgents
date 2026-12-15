import { NextResponse } from "next/server";
import {
  completeWithFreeRouter,
  hasAnyConfiguredProvider,
} from "@/lib/llm/router";
import {
  ChannelPlatform,
  ChannelStatus,
  CodeToVideoSpec,
  computeDailyChannelMatrix,
  ContentEngine,
  ContentJob,
  JobStatus,
  makeChannelId,
  makeJobId,
  readStudioStore,
  StudioChannel,
  WorkspaceId,
  writeStudioStore,
} from "@/lib/store/studioStore";

const VALID_WORKSPACES = new Set<WorkspaceId>(["personal", "clipper", "animation"]);
const VALID_PLATFORMS = new Set<ChannelPlatform>([
  "tiktok",
  "youtube",
  "instagram",
  "threads",
  "facebook",
]);
const VALID_ENGINES = new Set<ContentEngine>([
  "remotion_code2video",
  "clipper_ffmpeg",
  "manual",
]);
const VALID_CHANNEL_STATUSES = new Set<ChannelStatus>(["warmup", "active", "paused"]);
const VALID_JOB_STATUSES = new Set<JobStatus>([
  "idea",
  "scripted",
  "rendering",
  "review",
  "scheduled",
  "published",
]);

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const store = await readStudioStore();
  const { searchParams } = new URL(req.url);
  const ws = searchParams.get("workspace");

  const channels =
    ws && VALID_WORKSPACES.has(ws as WorkspaceId)
      ? store.channels.filter((c) => c.workspace === ws)
      : store.channels;
  const jobs =
    ws && VALID_WORKSPACES.has(ws as WorkspaceId)
      ? store.jobs.filter((j) => j.workspace === ws)
      : store.jobs;

  return NextResponse.json({
    ok: true,
    channels,
    jobs,
    matrix: computeDailyChannelMatrix(store),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "create_channel");
    const store = await readStudioStore();
    const nowIso = new Date().toISOString();

    if (action === "create_channel") {
      const name = String(body.name || "").trim();
      if (!name) {
        return NextResponse.json(
          { ok: false, error: "Nama akun/channel wajib diisi." },
          { status: 400 },
        );
      }

      const workspace = VALID_WORKSPACES.has(body.workspace as WorkspaceId)
        ? (body.workspace as WorkspaceId)
        : "clipper";
      const platform = VALID_PLATFORMS.has(body.platform as ChannelPlatform)
        ? (body.platform as ChannelPlatform)
        : "tiktok";
      const defaultEngine: ContentEngine =
        workspace === "animation"
          ? "remotion_code2video"
          : workspace === "clipper"
            ? "clipper_ffmpeg"
            : "manual";
      const engine = VALID_ENGINES.has(body.engine as ContentEngine)
        ? (body.engine as ContentEngine)
        : defaultEngine;
      const warmupMode = body.warmupMode !== false;
      const targetPostsPerDay = Math.min(
        Math.max(Number(body.targetPostsPerDay) || 1, 1),
        6,
      );

      const channel: StudioChannel = {
        id: makeChannelId(),
        workspace,
        name,
        handle: String(body.handle || "").trim(),
        platform,
        niche: String(body.niche || "").trim(),
        engine,
        templateId:
          String(body.templateId || "").trim() ||
          (engine === "remotion_code2video"
            ? "anim-explainer-9x16"
            : engine === "clipper_ffmpeg"
              ? "clipper-karaoke-9x16"
              : "standard-post"),
        brandColor: String(body.brandColor || "").trim() || "#10b981",
        targetPostsPerDay,
        warmupMode,
        status: warmupMode ? "warmup" : "active",
        notes: String(body.notes || "").trim(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.channels.unshift(channel);
      await writeStudioStore(store);

      return NextResponse.json({
        ok: true,
        channel,
        channels: store.channels,
        jobs: store.jobs,
        matrix: computeDailyChannelMatrix(store),
      });
    }

    if (action === "create_job") {
      const channelId = String(body.channelId || "").trim();
      const title = String(body.title || "").trim();
      const ch = store.channels.find((c) => c.id === channelId);
      if (!ch) {
        return NextResponse.json(
          { ok: false, error: "Channel tidak ditemukan." },
          { status: 404 },
        );
      }
      if (!title) {
        return NextResponse.json(
          { ok: false, error: "Judul konten/video wajib diisi." },
          { status: 400 },
        );
      }

      const hook = String(body.hook || "").trim();
      const script = String(body.script || "").trim();
      const status: JobStatus = VALID_JOB_STATUSES.has(body.status as JobStatus)
        ? (body.status as JobStatus)
        : script
          ? "scripted"
          : "idea";

      const job: ContentJob = {
        id: makeJobId(),
        channelId: ch.id,
        workspace: ch.workspace,
        title,
        hook,
        script,
        engine: VALID_ENGINES.has(body.engine as ContentEngine)
          ? (body.engine as ContentEngine)
          : ch.engine,
        status,
        sourceUrl: body.sourceUrl ? String(body.sourceUrl).trim() : undefined,
        videoSpec:
          typeof body.videoSpec === "object" && body.videoSpec !== null
            ? (body.videoSpec as CodeToVideoSpec)
            : undefined,
        notes: String(body.notes || "").trim(),
        scheduledFor: body.scheduledFor
          ? String(body.scheduledFor).trim()
          : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.jobs.unshift(job);
      await writeStudioStore(store);

      return NextResponse.json({
        ok: true,
        job,
        channels: store.channels,
        jobs: store.jobs,
        matrix: computeDailyChannelMatrix(store),
      });
    }

    if (action === "generate_ai_job") {
      const channelId = String(body.channelId || "").trim();
      const topicHint = String(body.topic || "").trim();
      const sourceUrl = body.sourceUrl ? String(body.sourceUrl).trim() : undefined;
      const ch = store.channels.find((c) => c.id === channelId);
      if (!ch) {
        return NextResponse.json(
          { ok: false, error: "Channel tidak ditemukan." },
          { status: 404 },
        );
      }
      if (!hasAnyConfiguredProvider()) {
        return NextResponse.json(
          { ok: false, error: "Belum ada API key LLM di app/.env.local." },
          { status: 400 },
        );
      }

      const completion = await completeWithFreeRouter({
        messages: [
          {
            role: "system",
            content: [
              "Kamu adalah Creative Director & Penulis Naskah Animasi Infografis Sains + Anomali (gaya Kurzgesagt / Kok Bisa / TED-Ed versi Indonesia) untuk MyAgents HQ.",
              "PENTING TENTANG ALUR CERITA:",
              "- JANGAN menulis gaya ceramah/imbauan kaku seperti iklan layanan masyarakat.",
              "- Buat alur 'BAGAIMANA JIKA / ANOMALI' yang seru, cerdas, dan mengalir logis: mulai dari premis global/dunia nyata, masuk ke dampak nyata di kota atau tubuh manusia dengan ANGKA/FAKTA NYATA (fisika, biologi, teknologi, ekonomi), lalu tutup dengan insight + ajakan komen.",
              "- Bahasa Indonesia santai, padat, enak didengar voiceover (total 35-45 detik, tepat 5 scene).",
              "",
              "PENTING TENTANG VISUAL ANIMASI (SINKRON DENGAN NARASI):",
              "Setiap scene WAJIB memilih `visualType` yang PALING SESUAI dengan isi narasi scene tersebut (JANGAN asal pilih!), dan mengisi `sceneData` yang singkat, padat, dan 100% sesuai kalimat voiceover scene itu!",
              "",
              "Pilihan `visualType` dan schema `sceneData` yang tersedia:",
              "1. `world_rule_change` (Cocok untuk Scene 1 premis dunia/Bumi): { \"beforeIcon\": icon, \"beforeLabel\": \"2 kata\", \"afterIcon\": icon, \"afterLabel\": \"2 kata\", \"strikeBefore\": true }",
              "2. `city_physics_scene` (Dampak nyata di kota/jalan raya): { \"mood\": \"zero_gravity|blackout|heatwave|flood|traffic|sunny\", \"hudBadge\": \"misal: 0 GRAVITASI atau 60 KM/JAM atau 50°C\", \"impactLabel\": \"misal: SEMUA MELAYANG! atau +8 METER KEBABLASAN!\" }",
              "3. `human_anatomy_scan` (Fakta tubuh/biologi/otak/saraf/tidur/kesehatan): { \"targetPart\": \"brain|heart|lungs|hand_vs_foot|full_body\", \"cardATitle\": \"label atas\", \"cardAValue\": \"angka/hasil singkat\", \"cardASub\": \"penjelasan maks 28 karakter\", \"cardAPct\": 45, \"cardBTitle\": \"label bawah\", \"cardBValue\": \"angka/hasil singkat\", \"cardBSub\": \"penjelasan maks 28 karakter\", \"cardBPct\": 92 }",
              "4. `blueprint_mechanism` (Desain ulang/cara kerja mesin/sistem/ekonomi/teknologi): { \"headerLabel\": \"BLUEPRINT SISTEM\", \"leftIcon\": icon, \"leftTitle\": \"judul pendek\", \"leftValue\": \"poin utama\", \"leftSub\": \"sub singkat\", \"rightIcon\": icon, \"rightTitle\": \"judul pendek\", \"rightValue\": \"poin utama\", \"rightSub\": \"sub singkat\" }",
              "5. `fact_data_chart` (Perbandingan angka/fakta ilmiah/statistik): { \"chartTitle\": \"JUDUL GRAFIK SINGKAT\", \"items\": [{\"label\": \"nama\", \"value\": \"angka/unit\", \"pct\": 30, \"tone\": \"cyan\"}, {\"label\": \"nama\", \"value\": \"angka/unit\", \"pct\": 85, \"tone\": \"coral\"}, {\"label\": \"nama\", \"value\": \"angka/unit\", \"pct\": 100, \"tone\": \"yellow\"}], \"footnote\": \"fakta singkat maks 38 karakter\" }",
              "6. `versus_comparison` (Perbandingan 2 sisi A vs B / Sebelum vs Sesudah): { \"headerLabel\": \"PERBANDINGAN\", \"leftIcon\": icon, \"leftTitle\": \"SISI A\", \"leftBadge\": \"2 kata\", \"leftSub\": \"penjelasan singkat\", \"rightIcon\": icon, \"rightTitle\": \"SISI B\", \"rightBadge\": \"2 kata\", \"rightSub\": \"penjelasan singkat\" }",
              "7. `cosmic_earth_outro` (WAJIB untuk Scene terakhir / penutup): { \"ctaText\": \"TULIS ANOMALI NEXT DI KOMEN ↓\" }",
              "",
              "Daftar nama `icon` yang valid: hand | foot | gravity | earth | sun | moon | clock | wifi | lightning | water | brain | heart | sleep | money | car | rocket | fire | shield | eye | phone | food | magnet.",
              "Gunakan variasi 5 `visualType` yang berbeda antar scene agar video dinamis dan tidak monoton!",
              "",
              "Keluarkan HANYA JSON MURNI (tanpa teks tambahan di luar JSON) dengan format:",
              `{
  "title": "Judul penasaran & singkat",
  "hook": "Hook 3 detik pertama yang langsung menarik perhatian",
  "script": "Naskah voiceover lengkap (35-45 detik) dalam Bahasa Indonesia santai dan faktual",
  "durationSec": 38,
  "captionStyle": "bold_karaoke",
  "scenes": [
    {
      "index": 1,
      "startSec": 0,
      "endSec": 7,
      "onScreenText": "JUDUL SCENE (2-4 KATA)",
      "voiceover": "Kalimat narasi scene ini dalam Bahasa Indonesia",
      "visualType": "world_rule_change",
      "sceneData": {
        "beforeIcon": "gravity",
        "beforeLabel": "GRAVITASI NORMAL",
        "afterIcon": "rocket",
        "afterLabel": "0 GRAVITASI!",
        "strikeBefore": true
      },
      "visualDirection": "Deskripsi singkat adegan animasinya",
      "transition": "zoom_in"
    }
  ]
}`,
            ].join("\n"),
          },
          {
            role: "user",
            content: [
              `Workspace: ${ch.workspace}`,
              `Channel: ${ch.name} (${ch.handle || "-"})`,
              `Platform: ${ch.platform}`,
              `Niche: ${ch.niche || "umum"}`,
              `Engine: ${ch.engine} (Template: ${ch.templateId})`,
              `Brand Color: ${ch.brandColor}`,
              topicHint ? `Topik/Permintaan Boss: ${topicHint}` : "Pilihkan topik segar & potensial tinggi sesuai niche channel ini.",
              sourceUrl ? `Source Video URL (Clipper): ${sourceUrl}` : "",
              "Hasilkan tepat 5 scene dengan visualType dan sceneData yang 100% sinkron dengan setiap kalimat narasi!",
            ]
              .filter(Boolean)
              .join("\n"),
          },
        ],
        tools: [],
      });

      const parsed = extractJsonObject(completion.text);
      const rawScenes = Array.isArray(parsed?.scenes) ? parsed.scenes : [];
      const scenes = rawScenes.slice(0, 8).map((s, idx) => {
        const rec = (typeof s === "object" && s !== null
          ? s
          : {}) as Record<string, unknown>;
        return {
          index: Number(rec.index ?? idx + 1),
          startSec: Number(rec.startSec ?? idx * 7),
          endSec: Number(rec.endSec ?? (idx + 1) * 7),
          onScreenText: String(rec.onScreenText || "").trim(),
          voiceover: String(rec.voiceover || "").trim(),
          visualDirection: String(rec.visualDirection || "").trim(),
          illustrationPrompt: rec.illustrationPrompt
            ? String(rec.illustrationPrompt).trim()
            : undefined,
          visualType: rec.visualType ? String(rec.visualType).trim() : undefined,
          sceneData:
            typeof rec.sceneData === "object" && rec.sceneData !== null
              ? (rec.sceneData as Record<string, unknown>)
              : undefined,
          transition: rec.transition ? String(rec.transition) : "zoom_in",
        };
      });

      const durationSec =
        Number(parsed?.durationSec) ||
        (scenes.length > 0 ? scenes[scenes.length - 1].endSec : 35);

      const videoSpec: CodeToVideoSpec = {
        engine: ch.engine,
        templateId: ch.templateId,
        aspectRatio: "9:16",
        fps: 30,
        durationSec,
        brandColor: ch.brandColor,
        captionStyle:
          parsed?.captionStyle === "minimal_clean" ||
          parsed?.captionStyle === "kinetic_pop"
            ? parsed.captionStyle
            : "bold_karaoke",
        scenes,
      };

      const job: ContentJob = {
        id: makeJobId(),
        channelId: ch.id,
        workspace: ch.workspace,
        title:
          String(parsed?.title || "").trim() ||
          topicHint ||
          `Video ${ch.name} (${new Date().toLocaleDateString("id-ID")})`,
        hook: String(parsed?.hook || "").trim(),
        script:
          String(parsed?.script || "").trim() || completion.text.trim().slice(0, 1500),
        engine: ch.engine,
        status: "scripted",
        sourceUrl,
        videoSpec,
        notes: `Generated via ${completion.providerLabel} (${completion.model})`,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.jobs.unshift(job);
      await writeStudioStore(store);

      return NextResponse.json({
        ok: true,
        job,
        provider: completion.providerLabel,
        model: completion.model,
        channels: store.channels,
        jobs: store.jobs,
        matrix: computeDailyChannelMatrix(store),
      });
    }

    if (action === "revise_job") {
      const jobId = String(body.jobId || "").trim();
      const feedback = String(body.feedback || "").trim();
      if (!jobId || !feedback) {
        return NextResponse.json(
          { ok: false, error: "jobId dan instruksi revisi wajib diisi." },
          { status: 400 },
        );
      }
      const job = store.jobs.find((j) => j.id === jobId);
      if (!job) {
        return NextResponse.json(
          { ok: false, error: "Job konten tidak ditemukan." },
          { status: 404 },
        );
      }
      if (!hasAnyConfiguredProvider()) {
        return NextResponse.json(
          { ok: false, error: "Belum ada API key LLM di app/.env.local." },
          { status: 400 },
        );
      }
      const ch = store.channels.find((c) => c.id === job.channelId);

      const completion = await completeWithFreeRouter({
        messages: [
          {
            role: "system",
            content: [
              "Kamu adalah Creative Director & Editor Animasi Infografis Kurzgesagt/TED-Ed untuk MyAgents HQ.",
              "Tugasmu: MEREVISI naskah, judul, hook, `visualType`, dan `sceneData` dari video yang sudah ada berdasarkan instruksi revisi dari Boss.",
              "- Ikuti instruksi revisi Boss secara akurat (ubah scene tertentu, gaya bahasa, suasana kota, angka fakta, atau seluruh alur sesuai permintaan).",
              "- Pertahankan bagian lain yang sudah bagus jika Boss tidak meminta mengubahnya.",
              "- Setiap scene WAJIB sinkron antara `voiceover`, `onScreenText`, `visualType`, dan `sceneData`!",
              "",
              "Pilihan `visualType` & `sceneData`:",
              "1. `world_rule_change`: { \"beforeIcon\": icon, \"beforeLabel\": \"2 kata\", \"afterIcon\": icon, \"afterLabel\": \"2 kata\", \"strikeBefore\": true }",
              "2. `city_physics_scene`: { \"mood\": \"zero_gravity|blackout|heatwave|flood|traffic|sunny\", \"hudBadge\": \"label singkat\", \"impactLabel\": \"dampak singkat\" }",
              "3. `human_anatomy_scan`: { \"targetPart\": \"brain|heart|lungs|hand_vs_foot|full_body\", \"cardATitle\": \"label\", \"cardAValue\": \"angka\", \"cardASub\": \"maks 28 karakter\", \"cardAPct\": 45, \"cardBTitle\": \"label\", \"cardBValue\": \"angka\", \"cardBSub\": \"maks 28 karakter\", \"cardBPct\": 92 }",
              "4. `blueprint_mechanism`: { \"headerLabel\": \"BLUEPRINT SISTEM\", \"leftIcon\": icon, \"leftTitle\": \"judul\", \"leftValue\": \"poin\", \"leftSub\": \"sub\", \"rightIcon\": icon, \"rightTitle\": \"judul\", \"rightValue\": \"poin\", \"rightSub\": \"sub\" }",
              "5. `fact_data_chart`: { \"chartTitle\": \"JUDUL\", \"items\": [{\"label\": \"nama\", \"value\": \"angka\", \"pct\": 40, \"tone\": \"cyan|coral|yellow|green\"}], \"footnote\": \"maks 38 karakter\" }",
              "6. `versus_comparison`: { \"headerLabel\": \"PERBANDINGAN\", \"leftIcon\": icon, \"leftTitle\": \"SISI A\", \"leftBadge\": \"2 kata\", \"leftSub\": \"sub\", \"rightIcon\": icon, \"rightTitle\": \"SISI B\", \"rightBadge\": \"2 kata\", \"rightSub\": \"sub\" }",
              "7. `cosmic_earth_outro`: { \"ctaText\": \"TULIS ANOMALI NEXT DI KOMEN ↓\" }",
              "Daftar icon valid: hand | foot | gravity | earth | sun | moon | clock | wifi | lightning | water | brain | heart | sleep | money | car | rocket | fire | shield | eye | phone | food | magnet.",
              "Keluarkan HANYA JSON MURNI dengan format: { title, hook, script, durationSec, captionStyle, scenes: [{ index, startSec, endSec, onScreenText, voiceover, visualType, sceneData, visualDirection, transition }] }.",
            ].join("\n"),
          },
          {
            role: "user",
            content: [
              `Channel: ${ch?.name || "Amonali"} (Niche: ${ch?.niche || "Anomali"})`,
              `Judul Saat Ini: ${job.title}`,
              `Hook Saat Ini: ${job.hook}`,
              `Script Saat Ini: ${job.script}`,
              `Scenes Saat Ini: ${JSON.stringify(job.videoSpec?.scenes ?? [], null, 2)}`,
              "",
              `=== INSTRUKSI REVISI BOSS ===`,
              feedback,
            ].join("\n"),
          },
        ],
        tools: [],
      });

      const parsed = extractJsonObject(completion.text);
      const rawScenes = Array.isArray(parsed?.scenes) ? parsed.scenes : [];
      if (rawScenes.length === 0) {
        return NextResponse.json(
          { ok: false, error: "AI gagal menghasilkan format JSON scene revisi. Coba ulangi." },
          { status: 500 },
        );
      }

      const scenes = rawScenes.slice(0, 8).map((s, idx) => {
        const rec = (typeof s === "object" && s !== null
          ? s
          : {}) as Record<string, unknown>;
        return {
          index: Number(rec.index ?? idx + 1),
          startSec: Number(rec.startSec ?? idx * 7),
          endSec: Number(rec.endSec ?? (idx + 1) * 7),
          onScreenText: String(rec.onScreenText || "").trim(),
          voiceover: String(rec.voiceover || "").trim(),
          visualDirection: String(rec.visualDirection || "").trim(),
          visualType: rec.visualType ? String(rec.visualType).trim() : undefined,
          sceneData:
            typeof rec.sceneData === "object" && rec.sceneData !== null
              ? (rec.sceneData as Record<string, unknown>)
              : undefined,
          transition: rec.transition ? String(rec.transition) : "zoom_in",
        };
      });

      const durationSec =
        Number(parsed?.durationSec) ||
        (scenes.length > 0 ? scenes[scenes.length - 1].endSec : 38);

      job.title = String(parsed?.title || "").trim() || job.title;
      job.hook = String(parsed?.hook || "").trim() || job.hook;
      job.script = String(parsed?.script || "").trim() || job.script;
      job.videoSpec = {
        engine: job.videoSpec?.engine || ch?.engine || "remotion_code2video",
        templateId: job.videoSpec?.templateId || ch?.templateId || "anim-explainer-9x16",
        aspectRatio: job.videoSpec?.aspectRatio || "9:16",
        fps: job.videoSpec?.fps || 30,
        durationSec,
        brandColor: job.videoSpec?.brandColor || ch?.brandColor || "#f4f755",
        captionStyle:
          parsed?.captionStyle === "minimal_clean" ||
          parsed?.captionStyle === "kinetic_pop"
            ? parsed.captionStyle
            : job.videoSpec?.captionStyle || "bold_karaoke",
        scenes,
      };
      job.notes = `Direvisi (${completion.providerLabel}): "${feedback.slice(0, 80)}"`;
      job.updatedAt = nowIso;

      await writeStudioStore(store);

      return NextResponse.json({
        ok: true,
        job,
        provider: completion.providerLabel,
        model: completion.model,
        channels: store.channels,
        jobs: store.jobs,
        matrix: computeDailyChannelMatrix(store),
      });
    }

    return NextResponse.json({ ok: false, error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Studio API error" },
      { status: 500 },
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const entity = String(body.entity || "job");
    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json({ ok: false, error: "id wajib diisi" }, { status: 400 });
    }

    const store = await readStudioStore();
    const nowIso = new Date().toISOString();

    if (entity === "channel") {
      const ch = store.channels.find((c) => c.id === id);
      if (!ch) {
        return NextResponse.json({ ok: false, error: "Channel tidak ditemukan" }, { status: 404 });
      }
      if (typeof body.name === "string" && body.name.trim()) ch.name = body.name.trim();
      if (typeof body.handle === "string") ch.handle = body.handle.trim();
      if (typeof body.niche === "string") ch.niche = body.niche.trim();
      if (typeof body.templateId === "string" && body.templateId.trim()) {
        ch.templateId = body.templateId.trim();
      }
      if (typeof body.brandColor === "string" && body.brandColor.trim()) {
        ch.brandColor = body.brandColor.trim();
      }
      if (typeof body.targetPostsPerDay === "number") {
        ch.targetPostsPerDay = Math.min(Math.max(Math.round(body.targetPostsPerDay), 1), 6);
      }
      if (typeof body.warmupMode === "boolean") {
        ch.warmupMode = body.warmupMode;
      }
      if (VALID_CHANNEL_STATUSES.has(body.status as ChannelStatus)) {
        ch.status = body.status as ChannelStatus;
        if (ch.status === "warmup") ch.warmupMode = true;
        if (ch.status === "active") ch.warmupMode = false;
      }
      if (typeof body.notes === "string") ch.notes = body.notes.trim();
      ch.updatedAt = nowIso;

      await writeStudioStore(store);
      return NextResponse.json({
        ok: true,
        channel: ch,
        channels: store.channels,
        jobs: store.jobs,
        matrix: computeDailyChannelMatrix(store),
      });
    }

    const job = store.jobs.find((j) => j.id === id);
    if (!job) {
      return NextResponse.json({ ok: false, error: "Job tidak ditemukan" }, { status: 404 });
    }
    if (typeof body.title === "string" && body.title.trim()) job.title = body.title.trim();
    if (typeof body.hook === "string") job.hook = body.hook.trim();
    if (typeof body.script === "string") job.script = body.script.trim();
    if (typeof body.sourceUrl === "string") job.sourceUrl = body.sourceUrl.trim() || undefined;
    if (typeof body.outputUrl === "string") job.outputUrl = body.outputUrl.trim() || undefined;
    if (typeof body.publishedUrl === "string") {
      job.publishedUrl = body.publishedUrl.trim() || undefined;
    }
    if (typeof body.notes === "string") job.notes = body.notes.trim();
    if (typeof body.videoSpec === "object" && body.videoSpec !== null) {
      job.videoSpec = body.videoSpec as CodeToVideoSpec;
    }
    if (typeof body.scheduledFor === "string") {
      job.scheduledFor = body.scheduledFor.trim() || undefined;
    }
    if (VALID_JOB_STATUSES.has(body.status as JobStatus)) {
      job.status = body.status as JobStatus;
      if (job.status === "published" && !job.publishedAt) {
        job.publishedAt = nowIso;
      }
    }
    job.updatedAt = nowIso;

    await writeStudioStore(store);
    return NextResponse.json({
      ok: true,
      job,
      channels: store.channels,
      jobs: store.jobs,
      matrix: computeDailyChannelMatrix(store),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to update studio item" },
      { status: 500 },
    );
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const entity = searchParams.get("entity") || "job";
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ ok: false, error: "id wajib diisi" }, { status: 400 });
  }

  const store = await readStudioStore();
  if (entity === "channel") {
    store.channels = store.channels.filter((c) => c.id !== id);
    store.jobs = store.jobs.filter((j) => j.channelId !== id);
  } else {
    store.jobs = store.jobs.filter((j) => j.id !== id);
  }

  await writeStudioStore(store);
  return NextResponse.json({
    ok: true,
    channels: store.channels,
    jobs: store.jobs,
    matrix: computeDailyChannelMatrix(store),
  });
}
