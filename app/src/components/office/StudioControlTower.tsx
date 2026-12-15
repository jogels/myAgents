"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type {
  ChannelDailyMatrixItem,
  ChannelPlatform,
  ChannelStatus,
  ContentEngine,
  ContentJob,
  JobStatus,
  StudioChannel,
  WorkspaceId,
} from "@/lib/store/studioStore";

type StudioControlTowerProps = {
  channels: StudioChannel[];
  jobs: ContentJob[];
  matrix: Record<string, ChannelDailyMatrixItem>;
  language: "id" | "en";
  onStudioChange: (next: {
    channels: StudioChannel[];
    jobs: ContentJob[];
    matrix: Record<string, ChannelDailyMatrixItem>;
  }) => void;
};

const WORKSPACE_META: Record<
  WorkspaceId,
  { icon: string; labelId: string; labelEn: string; badgeClass: string }
> = {
  personal: {
    icon: "👤",
    labelId: "Personal & Bisnis",
    labelEn: "Personal & Business",
    badgeClass: "bg-amber-500/20 text-amber-200 border-amber-400/30",
  },
  clipper: {
    icon: "✂️",
    labelId: "Clipper Network",
    labelEn: "Clipper Network",
    badgeClass: "bg-sky-500/20 text-sky-200 border-sky-400/30",
  },
  animation: {
    icon: "🎞️",
    labelId: "Animation · Code-to-Video",
    labelEn: "Animation · Code-to-Video",
    badgeClass: "bg-purple-500/20 text-purple-200 border-purple-400/35",
  },
};

const PLATFORM_ICON: Record<ChannelPlatform, string> = {
  tiktok: "🎵",
  youtube: "▶️",
  instagram: "📸",
  threads: "🧵",
  facebook: "📘",
};

const ENGINE_LABEL: Record<ContentEngine, string> = {
  remotion_code2video: "Code-to-Video (Remotion)",
  clipper_ffmpeg: "Clipper (FFmpeg)",
  manual: "Manual / Post",
};

const JOB_FLOW: JobStatus[] = [
  "idea",
  "scripted",
  "rendering",
  "review",
  "scheduled",
  "published",
];

const JOB_STATUS_META: Record<
  JobStatus,
  { labelId: string; labelEn: string; cls: string }
> = {
  idea: {
    labelId: "💡 Ide",
    labelEn: "💡 Idea",
    cls: "bg-slate-600/40 text-slate-200 border-white/15",
  },
  scripted: {
    labelId: "✍️ Skrip & JSON",
    labelEn: "✍️ Scripted",
    cls: "bg-sky-500/20 text-sky-200 border-sky-400/30",
  },
  rendering: {
    labelId: "⚙️ Rendering",
    labelEn: "⚙️ Rendering",
    cls: "bg-purple-500/20 text-purple-200 border-purple-400/35",
  },
  review: {
    labelId: "👀 Review Boss",
    labelEn: "👀 Review",
    cls: "bg-amber-500/25 text-amber-200 border-amber-400/40",
  },
  scheduled: {
    labelId: "📅 Terjadwal",
    labelEn: "📅 Scheduled",
    cls: "bg-teal-500/20 text-teal-200 border-teal-400/30",
  },
  published: {
    labelId: "✅ Tayang",
    labelEn: "✅ Published",
    cls: "bg-emerald-500/20 text-emerald-200 border-emerald-400/35",
  },
};

const CHANNEL_STATUS_ORDER: ChannelStatus[] = ["warmup", "active", "paused"];

export function StudioControlTower({
  channels,
  jobs,
  matrix,
  language,
  onStudioChange,
}: StudioControlTowerProps) {
  const [open, setOpen] = useState(false);
  const [workspaceFilter, setWorkspaceFilter] = useState<"all" | WorkspaceId>("all");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<"channels" | "pipeline">("channels");
  const [jobStatusFilter, setJobStatusFilter] = useState<"all" | JobStatus>("all");
  const [showAddChannel, setShowAddChannel] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Add Channel form state
  const [chWorkspace, setChWorkspace] = useState<WorkspaceId>("clipper");
  const [chName, setChName] = useState("");
  const [chHandle, setChHandle] = useState("");
  const [chPlatform, setChPlatform] = useState<ChannelPlatform>("tiktok");
  const [chNiche, setChNiche] = useState("");
  const [chEngine, setChEngine] = useState<ContentEngine>("clipper_ffmpeg");
  const [chTemplateId, setChTemplateId] = useState("clipper-karaoke-9x16");
  const [chBrandColor, setChBrandColor] = useState("#10b981");
  const [chTargetPerDay, setChTargetPerDay] = useState(1);
  const [chWarmup, setChWarmup] = useState(true);

  // Quick AI job topic per channel
  const [topicDrafts, setTopicDrafts] = useState<Record<string, string>>({});
  const [expandedSpecId, setExpandedSpecId] = useState<string | null>(null);
  const [publishedUrlDrafts, setPublishedUrlDrafts] = useState<Record<string, string>>({});
  const [reviseDrafts, setReviseDrafts] = useState<Record<string, string>>({});
  const [voiceChoices, setVoiceChoices] = useState<Record<string, string>>({});
  const [copiedJobId, setCopiedJobId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [open]);

  const filteredChannels = useMemo(
    () =>
      workspaceFilter === "all"
        ? channels
        : channels.filter((c) => c.workspace === workspaceFilter),
    [channels, workspaceFilter],
  );

  const filteredJobs = useMemo(() => {
    return jobs.filter((j) => {
      if (workspaceFilter !== "all" && j.workspace !== workspaceFilter) return false;
      if (channelFilter !== "all" && j.channelId !== channelFilter) return false;
      if (jobStatusFilter !== "all" && j.status !== jobStatusFilter) return false;
      return true;
    });
  }, [jobs, workspaceFilter, channelFilter, jobStatusFilter]);

  const jobCountByChannel = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const j of jobs) {
      counts[j.channelId] = (counts[j.channelId] || 0) + 1;
    }
    return counts;
  }, [jobs]);

  const channelMap = useMemo(
    () => Object.fromEntries(channels.map((c) => [c.id, c])),
    [channels],
  );

  const reviewCount = useMemo(
    () => jobs.filter((j) => j.status === "review").length,
    [jobs],
  );

  const summary = useMemo(() => {
    const activeChannels = filteredChannels.filter((c) => c.status !== "paused");
    const targetToday = activeChannels.reduce(
      (acc, c) => acc + (matrix[c.id]?.targetPostsPerDay ?? 1),
      0,
    );
    const doneToday = activeChannels.reduce(
      (acc, c) => acc + (matrix[c.id]?.publishedToday ?? 0),
      0,
    );
    const needsContent = activeChannels.filter(
      (c) => matrix[c.id]?.needsContentToday,
    ).length;
    const waitingReview = filteredJobs.filter((j) => j.status === "review").length;
    return {
      totalAccounts: filteredChannels.length,
      targetToday,
      doneToday,
      needsContent,
      waitingReview,
    };
  }, [filteredChannels, filteredJobs, matrix]);

  const handleWorkspaceChangeInForm = (ws: WorkspaceId) => {
    setChWorkspace(ws);
    if (ws === "animation") {
      setChEngine("remotion_code2video");
      setChTemplateId("anim-explainer-9x16");
      setChBrandColor("#a855f7");
    } else if (ws === "clipper") {
      setChEngine("clipper_ffmpeg");
      setChTemplateId("clipper-karaoke-9x16");
      setChBrandColor("#38bdf8");
    } else {
      setChEngine("manual");
      setChTemplateId("personal-post");
      setChBrandColor("#f59e0b");
    }
  };

  const handleCreateChannel = async (e: FormEvent) => {
    e.preventDefault();
    if (!chName.trim() || busyId) return;
    setBusyId("create-channel");
    setNotice(null);
    try {
      const res = await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_channel",
          workspace: chWorkspace,
          name: chName.trim(),
          handle: chHandle.trim(),
          platform: chPlatform,
          niche: chNiche.trim(),
          engine: chEngine,
          templateId: chTemplateId.trim(),
          brandColor: chBrandColor,
          targetPostsPerDay: chTargetPerDay,
          warmupMode: chWarmup,
        }),
      });
      const data = await res.json();
      if (data?.ok) {
        onStudioChange({
          channels: data.channels,
          jobs: data.jobs,
          matrix: data.matrix,
        });
        setChName("");
        setChHandle("");
        setChNiche("");
        setShowAddChannel(false);
        setNotice({
          ok: true,
          text: `Akun "${data.channel.name}" tersimpan ke Neon DB!`,
        });
      } else {
        setNotice({ ok: false, text: data?.error || "Gagal menambah channel." });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateAiJob = async (ch: StudioChannel) => {
    if (busyId) return;
    setBusyId(`ai-${ch.id}`);
    setNotice(null);
    try {
      const res = await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_ai_job",
          channelId: ch.id,
          topic: (topicDrafts[ch.id] || "").trim(),
        }),
      });
      const data = await res.json();
      if (data?.ok) {
        onStudioChange({
          channels: data.channels,
          jobs: data.jobs,
          matrix: data.matrix,
        });
        setTopicDrafts((prev) => ({ ...prev, [ch.id]: "" }));
        setActiveTab("pipeline");
        setExpandedSpecId(data.job?.id ?? null);
        setNotice({
          ok: true,
          text: `Job "${data.job.title}" + Code-to-Video JSON berhasil dibuat (${data.provider})!`,
        });
      } else {
        setNotice({ ok: false, text: data?.error || "Gagal generate job AI." });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCycleChannelStatus = async (ch: StudioChannel) => {
    if (busyId) return;
    const nextIdx =
      (CHANNEL_STATUS_ORDER.indexOf(ch.status) + 1) % CHANNEL_STATUS_ORDER.length;
    const nextStatus = CHANNEL_STATUS_ORDER[nextIdx];
    setBusyId(`ch-st-${ch.id}`);
    try {
      const res = await fetch("/api/studio", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "channel",
          id: ch.id,
          status: nextStatus,
        }),
      });
      const data = await res.json();
      if (data?.ok) {
        onStudioChange({
          channels: data.channels,
          jobs: data.jobs,
          matrix: data.matrix,
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteChannel = async (ch: StudioChannel) => {
    if (busyId) return;
    setBusyId(`del-ch-${ch.id}`);
    try {
      const res = await fetch(
        `/api/studio?entity=channel&id=${encodeURIComponent(ch.id)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (data?.ok) {
        onStudioChange({
          channels: data.channels,
          jobs: data.jobs,
          matrix: data.matrix,
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceJob = async (job: ContentJob, targetStatus?: JobStatus) => {
    if (busyId) return;
    const nextStatus =
      targetStatus ??
      JOB_FLOW[Math.min(JOB_FLOW.indexOf(job.status) + 1, JOB_FLOW.length - 1)];
    const pubUrl = (publishedUrlDrafts[job.id] ?? job.publishedUrl ?? "").trim();
    setBusyId(`job-${job.id}`);
    try {
      const res = await fetch("/api/studio", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "job",
          id: job.id,
          status: nextStatus,
          publishedUrl: pubUrl || undefined,
        }),
      });
      const data = await res.json();
      if (data?.ok) {
        onStudioChange({
          channels: data.channels,
          jobs: data.jobs,
          matrix: data.matrix,
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    if (busyId) return;
    setBusyId(`del-job-${jobId}`);
    try {
      const res = await fetch(
        `/api/studio?entity=job&id=${encodeURIComponent(jobId)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (data?.ok) {
        onStudioChange({
          channels: data.channels,
          jobs: data.jobs,
          matrix: data.matrix,
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRenderVideo = async (job: ContentJob) => {
    if (busyId) return;
    setBusyId(`render-${job.id}`);
    setNotice({
      ok: true,
      text: `🎬 Remotion sedang merender "${job.title}" ke MP4 9:16 + suara AI (±20–45 detik)...`,
    });
    try {
      const voice = voiceChoices[job.id] || "id-ID-ArdiNeural";
      const res = await fetch("/api/studio/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id, voice }),
      });
      const data = await res.json();
      if (data?.channels && data?.jobs) {
        onStudioChange({
          channels: data.channels,
          jobs: data.jobs,
          matrix: data.matrix,
        });
      }
      if (data?.ok) {
        setNotice({
          ok: true,
          text: `✅ Video "${job.title}" selesai dirender (${data.renderMeta?.durationSec ?? "?"} detik)! Kamu bisa langsung play preview di bawah atau download .mp4.`,
        });
      } else {
        setNotice({
          ok: false,
          text: data?.error || "Gagal merender video Remotion.",
        });
      }
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Error saat memanggil render API",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReviseJob = async (job: ContentJob, autoRender: boolean) => {
    const feedback = (reviseDrafts[job.id] || "").trim();
    if (!feedback || busyId) return;
    setBusyId(`revise-${job.id}`);
    setNotice({
      ok: true,
      text: autoRender
        ? `✨ Merevisi naskah & adegan "${job.title}" sesuai prompt ulang kamu, lalu langsung merender ulang MP4...`
        : `✨ Merevisi naskah & adegan "${job.title}" sesuai prompt ulang kamu...`,
    });
    try {
      const res = await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "revise_job",
          jobId: job.id,
          feedback,
        }),
      });
      const data = await res.json();
      if (!data?.ok) {
        setNotice({
          ok: false,
          text: data?.error || "Gagal merevisi job via AI.",
        });
        setBusyId(null);
        return;
      }

      onStudioChange({
        channels: data.channels,
        jobs: data.jobs,
        matrix: data.matrix,
      });
      setReviseDrafts((prev) => ({ ...prev, [job.id]: "" }));

      if (!autoRender) {
        setNotice({
          ok: true,
          text: `✅ Naskah & adegan "${data.job?.title || job.title}" berhasil direvisi (${data.provider}). Cek hasilnya lalu klik 🔄 Render Ulang MP4!`,
        });
        setBusyId(null);
        return;
      }

      // Immediately chain Remotion render for 1-click Revise + Render!
      setBusyId(`render-${job.id}`);
      const voice = voiceChoices[job.id] || "id-ID-ArdiNeural";
      setNotice({
        ok: true,
        text: `✅ Revisi AI selesai (${data.provider})! Sekarang sedang merender ulang MP4 baru...`,
      });
      const renderRes = await fetch("/api/studio/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id, voice }),
      });
      const renderData = await renderRes.json();
      if (renderData?.channels && renderData?.jobs) {
        onStudioChange({
          channels: renderData.channels,
          jobs: renderData.jobs,
          matrix: renderData.matrix,
        });
      }
      if (renderData?.ok) {
        setNotice({
          ok: true,
          text: `🎬 Revisi & render ulang "${data.job?.title || job.title}" selesai (${renderData.renderMeta?.durationSec ?? "?"} detik)!`,
        });
      } else {
        setNotice({
          ok: false,
          text:
            renderData?.error ||
            "Naskah berhasil direvisi, tapi gagal merender ulang MP4.",
        });
      }
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Error saat merevisi job",
      });
    } finally {
      setBusyId(null);
    }
  };

  const copyJson = async (job: ContentJob) => {
    if (!job.videoSpec) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(job.videoSpec, null, 2));
      setCopiedJobId(job.id);
      setTimeout(() => setCopiedJobId(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
          open
            ? "border-purple-400/60 bg-purple-500/20 text-purple-100"
            : "border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/10"
        }`}
        title={
          language === "id"
            ? "Studio Control Tower (Multi-Akun Clipper & Code-to-Video)"
            : "Studio Control Tower (Multi-Account Clipper & Code-to-Video)"
        }
      >
        <span>🎬</span>
        <span className="hidden sm:inline">Studio</span>
        <span className="rounded bg-purple-500/25 px-1.5 py-0.5 text-[9.5px] font-bold text-purple-200">
          {channels.length}
        </span>
        {reviewCount > 0 && (
          <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-bold text-slate-950">
            {reviewCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-3 pt-16 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="flex max-h-[82vh] w-[min(96vw,900px)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0c1322] text-white shadow-2xl">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#090e1a] px-4 py-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <span>🎬 Studio Control Tower</span>
                  <span className="rounded-full border border-purple-400/35 bg-purple-500/15 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                    Multi-Akun · Clipper · Code-to-Video
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {language === "id"
                    ? "Kelola banyak akun Personal, Clipper, dan Animasi Code-to-Video dari 1 panel — tersinkron ke Neon DB & anti-ban per akun."
                    : "Manage Personal, Clipper, and Code-to-Video Animation channels from one Neon-synced control panel."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-white/15"
              >
                ✕ Tutup
              </button>
            </div>

            {/* Workspace Filter + Sub-Tab Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0b111f] px-4 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "🌐 Semua Workspace" },
                    { id: "personal", label: "👤 Personal" },
                    { id: "clipper", label: "✂️ Clipper" },
                    { id: "animation", label: "🎞️ Animation · Code-to-Video" },
                  ] as const
                ).map((ws) => (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => {
                      setWorkspaceFilter(ws.id);
                      setChannelFilter("all");
                    }}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      workspaceFilter === ws.id
                        ? "bg-emerald-500 text-slate-950"
                        : "border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    {ws.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-white/5 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setActiveTab("channels")}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                    activeTab === "channels"
                      ? "bg-purple-500/30 text-purple-100"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  📡 Matriks Akun ({filteredChannels.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("pipeline")}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                    activeTab === "pipeline"
                      ? "bg-sky-500/30 text-sky-100"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  🎬 Pipeline ({filteredJobs.length})
                </button>
              </div>
            </div>

            {/* Daily Control Strip */}
            <div className="grid grid-cols-2 gap-2 border-b border-white/10 bg-[#0a101d] px-4 py-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                <div className="text-[10px] text-slate-400">Total Akun</div>
                <div className="text-sm font-bold text-white">
                  {summary.totalAccounts} Akun
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                <div className="text-[10px] text-slate-400">Target Tayang Hari Ini</div>
                <div className="text-sm font-bold text-emerald-300">
                  {summary.doneToday} / {summary.targetToday} Post
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                <div className="text-[10px] text-slate-400">Akun Belum Isi Hari Ini</div>
                <div className="text-sm font-bold text-amber-300">
                  {summary.needsContent} Akun
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                <div className="text-[10px] text-slate-400">Menunggu Review Boss</div>
                <div className="text-sm font-bold text-sky-300">
                  {summary.waitingReview} Video
                </div>
              </div>
            </div>

            {notice && (
              <div
                className={`mx-4 mt-2.5 rounded-xl border px-3 py-2 text-xs ${
                  notice.ok
                    ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                    : "border-rose-400/35 bg-rose-500/15 text-rose-200"
                }`}
              >
                {notice.text}
              </div>
            )}

            {/* Main Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-4">
              {activeTab === "channels" ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-300">
                      Daftar Akun & Status Kuota Harian (Isolasi Anti-Ban per Akun)
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddChannel((v) => !v)}
                      className="cursor-pointer rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                    >
                      {showAddChannel ? "Batal" : "+ Tambah Akun / Channel"}
                    </button>
                  </div>

                  {showAddChannel && (
                    <form
                      onSubmit={handleCreateChannel}
                      className="grid grid-cols-1 gap-2.5 rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.05] p-3.5 text-xs sm:grid-cols-3"
                    >
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Workspace
                        </label>
                        <select
                          value={chWorkspace}
                          onChange={(e) =>
                            handleWorkspaceChangeInForm(e.target.value as WorkspaceId)
                          }
                          className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="clipper">✂️ Clipper Network</option>
                          <option value="animation">🎞️ Animation · Code-to-Video</option>
                          <option value="personal">👤 Personal & Bisnis</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Platform
                        </label>
                        <select
                          value={chPlatform}
                          onChange={(e) =>
                            setChPlatform(e.target.value as ChannelPlatform)
                          }
                          className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="tiktok">🎵 TikTok</option>
                          <option value="youtube">▶️ YouTube Shorts</option>
                          <option value="instagram">📸 Instagram Reels</option>
                          <option value="threads">🧵 Threads</option>
                          <option value="facebook">📘 Facebook Reels</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Engine Produksi
                        </label>
                        <select
                          value={chEngine}
                          onChange={(e) => setChEngine(e.target.value as ContentEngine)}
                          className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="remotion_code2video">
                            Code-to-Video (Remotion JSON)
                          </option>
                          <option value="clipper_ffmpeg">Clipper (FFmpeg 9:16)</option>
                          <option value="manual">Manual / Text Post</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Nama Akun *
                        </label>
                        <input
                          required
                          value={chName}
                          onChange={(e) => setChName(e.target.value)}
                          placeholder="Misal: Clipper Podcast Tech #1"
                          className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Username / Handle
                        </label>
                        <input
                          value={chHandle}
                          onChange={(e) => setChHandle(e.target.value)}
                          placeholder="@cliptech.id"
                          className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Niche / Topik Utama
                        </label>
                        <input
                          value={chNiche}
                          onChange={(e) => setChNiche(e.target.value)}
                          placeholder="Misal: Animasi fakta IT & karir"
                          className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Template Code-to-Video / Clipper
                        </label>
                        <input
                          value={chTemplateId}
                          onChange={(e) => setChTemplateId(e.target.value)}
                          placeholder="anim-explainer-9x16"
                          className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div className="flex items-end gap-2">
                        <div className="flex-1">
                          <label className="mb-1 block text-[10px] text-slate-400">
                            Target Post/Hari
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={6}
                            value={chTargetPerDay}
                            onChange={(e) => setChTargetPerDay(Number(e.target.value) || 1)}
                            className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] text-slate-400">
                            Warna
                          </label>
                          <input
                            type="color"
                            value={chBrandColor}
                            onChange={(e) => setChBrandColor(e.target.value)}
                            className="h-8 w-10 cursor-pointer rounded border border-white/15 bg-slate-950"
                          />
                        </div>
                      </div>
                      <div className="flex flex-col justify-end gap-2">
                        <label
                          className="flex cursor-pointer items-center gap-2 text-[11px] text-amber-200"
                          title="Batasi target tayang jadi 1 hari 1 post untuk akun baru agar aman dari shadowban"
                        >
                          <input
                            type="checkbox"
                            checked={chWarmup}
                            onChange={(e) => setChWarmup(e.target.checked)}
                          />
                          <span>🛡️ 1 hari 1 post (akun baru anti-ban)</span>
                        </label>
                        <button
                          type="submit"
                          disabled={busyId === "create-channel"}
                          className="cursor-pointer rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                        >
                          {busyId === "create-channel"
                            ? "Menyimpan..."
                            : "Simpan Akun ke Neon"}
                        </button>
                      </div>
                    </form>
                  )}

                  {filteredChannels.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center text-xs text-slate-400">
                      Belum ada akun/channel terdaftar di workspace ini. Klik{" "}
                      <strong className="text-emerald-300">+ Tambah Akun / Channel</strong>{" "}
                      di atas — atau cukup suruh <strong>Hidayati</strong> lewat Telegram/Chat
                      (contoh: <em>&quot;Tambahkan akun Clipper TikTok @clipbisnis niche podcast bisnis&quot;</em>).
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {filteredChannels.map((ch) => {
                        const m = matrix[ch.id] ?? {
                          channelId: ch.id,
                          publishedToday: 0,
                          targetPostsPerDay: ch.targetPostsPerDay,
                          inReview: 0,
                          inQueue: 0,
                          needsContentToday: true,
                        };
                        const wsMeta = WORKSPACE_META[ch.workspace];
                        return (
                          <div
                            key={ch.id}
                            className="rounded-2xl border border-white/12 bg-white/[0.03] p-3.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: ch.brandColor }}
                                  />
                                  <span>{PLATFORM_ICON[ch.platform]}</span>
                                  <span className="truncate text-xs font-bold text-white">
                                    {ch.name}
                                  </span>
                                  {ch.handle && (
                                    <span className="truncate text-[10.5px] text-slate-400">
                                      {ch.handle}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                                  <span
                                    className={`rounded-md border px-1.5 py-0.5 font-semibold ${wsMeta.badgeClass}`}
                                  >
                                    {wsMeta.icon} {wsMeta.labelId}
                                  </span>
                                  <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-slate-200">
                                    {ENGINE_LABEL[ch.engine]}
                                  </span>
                                  <span className="rounded-md bg-white/5 px-1.5 py-0.5 font-mono text-slate-400">
                                    {ch.templateId}
                                  </span>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleCycleChannelStatus(ch)}
                                  className={`cursor-pointer rounded-full px-2 py-0.5 text-[9.5px] font-bold ${
                                    ch.status === "active"
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : ch.status === "warmup"
                                        ? "bg-amber-500/20 text-amber-200"
                                        : "bg-slate-600/50 text-slate-300"
                                  }`}
                                  title="Klik untuk ganti status: 1 hari 1 post (akun baru) / Aktif (target penuh) / Paused"
                                >
                                  {ch.status === "warmup"
                                    ? "🛡️ 1 hari 1 post"
                                    : ch.status === "active"
                                      ? "● Aktif"
                                      : "⏸ Paused"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteChannel(ch)}
                                  className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                                  title="Hapus akun"
                                >
                                  🗑
                                </button>
                              </div>
                            </div>

                            {ch.niche && (
                              <p className="mt-2 text-[11px] text-slate-300">
                                🎯 Niche: {ch.niche}
                              </p>
                            )}

                            <div className="mt-2.5 flex items-center justify-between rounded-xl bg-slate-950/60 px-2.5 py-1.5 text-[10.5px]">
                              <span
                                className={
                                  m.needsContentToday
                                    ? "font-semibold text-amber-300"
                                    : "font-semibold text-emerald-300"
                                }
                              >
                                Hari ini: {m.publishedToday}/{m.targetPostsPerDay} tayang
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setChannelFilter(ch.id);
                                  setJobStatusFilter("all");
                                  setActiveTab("pipeline");
                                }}
                                className="cursor-pointer rounded-md bg-white/5 px-2 py-0.5 text-[10.5px] font-semibold text-sky-300 transition hover:bg-sky-500/20"
                                title={`Buka semua video milik channel ${ch.name} di Pipeline`}
                              >
                                Antrean: {m.inQueue} · Review: {m.inReview} → Lihat Video (
                                {jobCountByChannel[ch.id] || 0})
                              </button>
                            </div>

                            {/* Quick AI Script + Code-to-Video JSON Generator */}
                            <div className="mt-2.5 flex items-center gap-1.5">
                              <input
                                type="text"
                                value={topicDrafts[ch.id] || ""}
                                onChange={(e) =>
                                  setTopicDrafts((prev) => ({
                                    ...prev,
                                    [ch.id]: e.target.value,
                                  }))
                                }
                                placeholder="Topik opsional (kosongkan = AI pilih)..."
                                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-950/80 px-2.5 py-1 text-[11px] text-white placeholder-slate-500"
                              />
                              <button
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => handleGenerateAiJob(ch)}
                                className="shrink-0 cursor-pointer rounded-lg bg-purple-500 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-purple-400 disabled:opacity-50"
                              >
                                {busyId === `ai-${ch.id}`
                                  ? "Membuat..."
                                  : "⚡ AI Skrip + JSON"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Per-Channel Filter Bar */}
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] p-2">
                    <span className="mr-1 text-[10px] font-bold tracking-wide text-slate-400 uppercase">
                      Filter Channel:
                    </span>
                    <button
                      type="button"
                      onClick={() => setChannelFilter("all")}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[10.5px] font-semibold transition ${
                        channelFilter === "all"
                          ? "bg-sky-400 text-slate-950"
                          : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                      }`}
                    >
                      Semua Channel ({jobs.length})
                    </button>
                    {filteredChannels.map((ch) => {
                      const active = channelFilter === ch.id;
                      const count = jobCountByChannel[ch.id] || 0;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => setChannelFilter(ch.id)}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10.5px] font-semibold transition ${
                            active
                              ? "border-white/50 bg-white/15 text-white shadow-sm"
                              : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10"
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: ch.brandColor }}
                          />
                          <span>{PLATFORM_ICON[ch.platform]}</span>
                          <span>{ch.name}</span>
                          <span className="rounded bg-black/30 px-1 text-[9.5px] text-slate-300">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Pipeline Status Filters */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setJobStatusFilter("all")}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[10.5px] font-semibold ${
                        jobStatusFilter === "all"
                          ? "bg-white text-slate-950"
                          : "bg-white/5 text-slate-300 hover:bg-white/10"
                      }`}
                    >
                      Semua Status ({filteredJobs.length})
                    </button>
                    {JOB_FLOW.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setJobStatusFilter(st)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[10.5px] font-semibold ${
                          jobStatusFilter === st
                            ? JOB_STATUS_META[st].cls
                            : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                        }`}
                      >
                        {JOB_STATUS_META[st].labelId}
                      </button>
                    ))}
                  </div>

                  {filteredJobs.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center text-xs text-slate-400">
                      Belum ada job konten di filter ini. Buka tab{" "}
                      <strong className="text-purple-200">📡 Matriks Akun</strong> lalu klik{" "}
                      <strong className="text-purple-200">⚡ AI Skrip + JSON</strong> pada salah
                      satu akun untuk langsung menghasilkan skrip + blueprint Code-to-Video!
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredJobs.map((job) => {
                        const ch = channelMap[job.channelId];
                        const stMeta = JOB_STATUS_META[job.status];
                        const nextIdx = JOB_FLOW.indexOf(job.status) + 1;
                        const nextStatus =
                          nextIdx < JOB_FLOW.length ? JOB_FLOW[nextIdx] : undefined;
                        const isExpanded = expandedSpecId === job.id;

                        return (
                          <div
                            key={job.id}
                            style={{
                              borderLeftWidth: 4,
                              borderLeftColor: ch?.brandColor || "#a855f7",
                            }}
                            className="rounded-2xl border border-white/12 bg-white/[0.03] p-3.5 text-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {ch && (
                                    <button
                                      type="button"
                                      onClick={() => setChannelFilter(ch.id)}
                                      style={{
                                        borderColor: `${ch.brandColor}66`,
                                        backgroundColor: `${ch.brandColor}1c`,
                                      }}
                                      className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10.5px] font-bold text-white transition hover:brightness-110"
                                      title={`Filter Pipeline khusus channel ${ch.name}`}
                                    >
                                      <span
                                        className="h-2 w-2 shrink-0 rounded-full"
                                        style={{ backgroundColor: ch.brandColor }}
                                      />
                                      <span>
                                        {PLATFORM_ICON[ch.platform]} {ch.name}
                                      </span>
                                      {ch.niche && (
                                        <span className="font-normal text-slate-300">
                                          · {ch.niche}
                                        </span>
                                      )}
                                    </button>
                                  )}
                                  <span
                                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${stMeta.cls}`}
                                  >
                                    {stMeta.labelId}
                                  </span>
                                  <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400">
                                    {ENGINE_LABEL[job.engine]}
                                  </span>
                                </div>
                                <div className="mt-1.5 text-sm font-bold text-white">
                                  {job.title}
                                </div>
                                {job.hook && (
                                  <div className="mt-1 rounded-lg bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
                                    <strong>Hook 3 detik:</strong> {job.hook}
                                  </div>
                                )}
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                {nextStatus && (
                                  <button
                                    type="button"
                                    disabled={busyId !== null}
                                    onClick={() => handleAdvanceJob(job, nextStatus)}
                                    className="cursor-pointer rounded-lg bg-emerald-500 px-2.5 py-1 text-[10.5px] font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                                  >
                                    Lanjut → {JOB_STATUS_META[nextStatus].labelId}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteJob(job.id)}
                                  className="cursor-pointer rounded-lg border border-white/10 px-2 py-1 text-[10.5px] text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                                >
                                  🗑
                                </button>
                              </div>
                            </div>

                            {job.script && (
                              <p className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-950/60 p-2.5 text-[11px] leading-relaxed text-slate-200">
                                {job.script}
                              </p>
                            )}

                            {/* Remotion Video Render Controls + Live MP4 Preview Player */}
                            <div className="mt-2.5 rounded-xl border border-purple-400/25 bg-purple-500/[0.06] p-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <select
                                    value={voiceChoices[job.id] || "id-ID-ArdiNeural"}
                                    disabled={busyId !== null}
                                    onChange={(e) =>
                                      setVoiceChoices((prev) => ({
                                        ...prev,
                                        [job.id]: e.target.value,
                                      }))
                                    }
                                    className="rounded-lg border border-white/15 bg-slate-950 px-2 py-1 text-[10.5px] text-slate-200"
                                    title="Pilih suara voiceover AI"
                                  >
                                    <option value="id-ID-ArdiNeural">
                                      🎙️ Suara Ardi (Pria ID)
                                    </option>
                                    <option value="id-ID-GadisNeural">
                                      🎙️ Suara Gadis (Wanita ID)
                                    </option>
                                    <option value="none">🔇 Tanpa Suara (Visual)</option>
                                  </select>

                                  <button
                                    type="button"
                                    disabled={busyId !== null}
                                    onClick={() => handleRenderVideo(job)}
                                    className="cursor-pointer rounded-lg bg-purple-500 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-purple-400 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    {busyId === `render-${job.id}`
                                      ? "⏳ Merender MP4 (Remotion)..."
                                      : job.outputUrl
                                        ? "🔄 Render Ulang MP4"
                                        : "🎬 Render Video (.mp4)"}
                                  </button>
                                </div>

                                {job.outputUrl && (
                                  <a
                                    href={`${job.outputUrl}${job.outputUrl.includes("?") ? "&" : "?"}download=1`}
                                    className="rounded-lg border border-emerald-400/35 bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-500/30"
                                  >
                                    ⬇ Download .mp4
                                  </a>
                                )}
                              </div>

                              {job.outputUrl && (
                                <div className="mt-2.5 flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-slate-950/90 p-2.5">
                                  <video
                                    key={job.outputUrl}
                                    src={job.outputUrl}
                                    controls
                                    playsInline
                                    className="max-h-[420px] w-auto rounded-lg border border-white/15 bg-black shadow-xl"
                                  />
                                  {job.notes && (
                                    <div className="text-[10px] text-slate-400">
                                      {job.notes}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Inline Prompt Ulang / Revisi Video per List Item */}
                            <div className="mt-2.5 rounded-xl border border-sky-400/25 bg-sky-500/[0.06] p-2.5">
                              <div className="mb-1.5 flex items-center justify-between gap-2 text-[10.5px] font-semibold text-sky-200">
                                <span>✏️ Prompt Ulang / Revisi Video Ini</span>
                                <span className="text-[9.5px] font-normal text-slate-400">
                                  Ubah narasi, adegan, atau suasana jika kurang cocok
                                </span>
                              </div>
                              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                                <input
                                  type="text"
                                  value={reviseDrafts[job.id] || ""}
                                  disabled={busyId !== null}
                                  onChange={(e) =>
                                    setReviseDrafts((prev) => ({
                                      ...prev,
                                      [job.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (
                                      e.key === "Enter" &&
                                      (reviseDrafts[job.id] || "").trim() &&
                                      busyId === null
                                    ) {
                                      e.preventDefault();
                                      handleReviseJob(job, true);
                                    }
                                  }}
                                  placeholder="Misal: Ubah scene 2 jadi suasana siang cerah, narasi lebih kocak, ganti data grafik..."
                                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-slate-950/80 px-2.5 py-1.5 text-[11px] text-white placeholder-slate-500 focus:border-sky-400/60 focus:outline-none disabled:opacity-50"
                                />
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={
                                      busyId !== null ||
                                      !(reviseDrafts[job.id] || "").trim()
                                    }
                                    onClick={() => handleReviseJob(job, false)}
                                    className="cursor-pointer rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1.5 text-[10.5px] font-semibold text-sky-100 transition hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-45"
                                    title="Revisi naskah & JSON dulu tanpa langsung render"
                                  >
                                    {busyId === `revise-${job.id}`
                                      ? "⏳ Revisi..."
                                      : "📝 Revisi Naskah"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      busyId !== null ||
                                      !(reviseDrafts[job.id] || "").trim()
                                    }
                                    onClick={() => handleReviseJob(job, true)}
                                    className="cursor-pointer rounded-lg bg-sky-500 px-2.5 py-1.5 text-[10.5px] font-bold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-45"
                                    title="Revisi naskah & adegan via AI lalu langsung render ulang MP4"
                                  >
                                    {busyId === `revise-${job.id}`
                                      ? "⏳ Revisi AI..."
                                      : busyId === `render-${job.id}`
                                        ? "⏳ Render..."
                                        : "✨ Revisi & Render"}
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* Code-to-Video JSON Blueprint (Remotion / FFmpeg ready) */}
                            {job.videoSpec && (
                              <div className="mt-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedSpecId(isExpanded ? null : job.id)
                                    }
                                    className="cursor-pointer rounded-lg border border-purple-400/35 bg-purple-500/15 px-2.5 py-1 text-[10.5px] font-semibold text-purple-200 hover:bg-purple-500/25"
                                  >
                                    {isExpanded
                                      ? "▼ Sembunyikan Code-to-Video JSON"
                                      : `▶ Lihat Code-to-Video JSON (${job.videoSpec.scenes?.length ?? 0} scene · ${job.videoSpec.durationSec}s)`}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => copyJson(job)}
                                    className="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[10.5px] font-semibold text-slate-200 hover:bg-white/15"
                                  >
                                    {copiedJobId === job.id ? "✓ Tersalin!" : "📋 Copy JSON"}
                                  </button>
                                </div>
                                {isExpanded && (
                                  <pre className="mt-2 max-h-60 overflow-auto rounded-xl border border-purple-400/25 bg-slate-950 p-3 font-mono text-[10px] text-purple-100">
                                    {JSON.stringify(job.videoSpec, null, 2)}
                                  </pre>
                                )}
                              </div>
                            )}

                            {/* Link Bukti Tayang */}
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <input
                                type="url"
                                value={
                                  publishedUrlDrafts[job.id] ?? job.publishedUrl ?? ""
                                }
                                onChange={(e) =>
                                  setPublishedUrlDrafts((prev) => ({
                                    ...prev,
                                    [job.id]: e.target.value,
                                  }))
                                }
                                placeholder="Tempel link post bukti tayang (https://...) lalu klik Simpan / Tayang"
                                className="min-w-[200px] flex-1 rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1 text-[10.5px] text-white placeholder-slate-500"
                              />
                              <button
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => handleAdvanceJob(job, job.status)}
                                className="cursor-pointer rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-[10.5px] font-semibold text-sky-200 hover:bg-sky-500/25"
                              >
                                💾 Simpan Link
                              </button>
                              {job.publishedUrl && (
                                <a
                                  href={job.publishedUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
                                >
                                  Buka Bukti ↗
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
