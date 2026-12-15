"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { ProjectsDropdown } from "@/components/office/ProjectsDropdown";
import { StudioControlTower } from "@/components/office/StudioControlTower";
import type { AllIntegrationsStatus } from "@/lib/integrations/status";
import type { ProviderStatusInfo } from "@/lib/llm/types";
import type {
  MayaMemory,
  MayaPlan,
  MayaReminder,
  MayaTask,
  TaskEvidence,
  TaskStatus,
} from "@/lib/store/mayaStore";
import type { ProjectItem } from "@/lib/store/projectStore";
import type {
  ChannelDailyMatrixItem,
  ContentJob,
  StudioChannel,
} from "@/lib/store/studioStore";
import {
  BriefingMetric,
  CAMERA_PRESETS,
  CameraPresetId,
  EMPLOYEES,
  EMPLOYEE_MAP,
  EmployeeId,
  STATION_META,
  StationId,
} from "@/lib/officeLayout";

export type ProposalStatus = "pending" | "executed" | "done";

export type ChatMessage = {
  id: string;
  sender: "owner" | "agent";
  text: string;
  time: string;
  provider?: string;
  model?: string;
  toolEvents?: string[];
  evidences?: TaskEvidence[];
  proposal?: {
    id?: string;
    actionText: string;
    status: ProposalStatus;
    resultSummary?: string;
  };
};

function renderTextWithLinks(text: string, isOwner: boolean) {
  const urlRegex = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;
  const parts = text.split(urlRegex);
  return parts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={`url-${idx}`}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className={`underline decoration-dotted underline-offset-2 break-all ${
            isOwner
              ? "text-slate-950 hover:text-slate-800"
              : "text-sky-300 hover:text-sky-200"
          }`}
        >
          {part}
        </a>
      );
    }
    return <span key={`txt-${idx}`}>{part}</span>;
  });
}

type EmployeeLiveState = {
  station: StationId;
  moving: boolean;
};

type TopBarProps = {
  selectedEmployeeId: EmployeeId;
  employeeStates: Record<EmployeeId, EmployeeLiveState>;
  chatHistory: Record<EmployeeId, ChatMessage[]>;
  thinkingAgentId?: EmployeeId | null;
  mayaPlans?: MayaPlan[];
  mayaTasks?: MayaTask[];
  mayaReminders?: MayaReminder[];
  mayaMemories?: MayaMemory[];
  projects?: ProjectItem[];
  studioChannels?: StudioChannel[];
  studioJobs?: ContentJob[];
  studioMatrix?: Record<string, ChannelDailyMatrixItem>;
  llmProviders?: ProviderStatusInfo[];
  integrations?: AllIntegrationsStatus | null;
  autoRoutine: boolean;
  cameraPreset: CameraPresetId;
  language: "id" | "en";
  onSelectEmployee: (id: EmployeeId) => void;
  onCallUpdate: (empId?: EmployeeId) => void;
  onSendMessage: (empId: EmployeeId, text: string) => void;
  onProposalDecision: (
    empId: EmployeeId,
    decision: "executed" | "done",
    messageId?: string,
  ) => void;
  onToggleMayaTask?: (taskId: string, nextStatus: TaskStatus) => void;
  onProjectsChange?: (projects: ProjectItem[]) => void;
  onStudioChange?: (next: {
    channels: StudioChannel[];
    jobs: ContentJob[];
    matrix: Record<string, ChannelDailyMatrixItem>;
  }) => void;
  onIntegrationsUpdated?: (next: AllIntegrationsStatus) => void;
  onToggleAuto: () => void;
  onSelectCamera: (preset: CameraPresetId) => void;
  onGreet: () => void;
  onToggleLanguage: () => void;
};

export function OfficeTopBar({
  selectedEmployeeId,
  employeeStates,
  chatHistory,
  thinkingAgentId = null,
  mayaPlans = [],
  mayaTasks = [],
  mayaReminders = [],
  mayaMemories = [],
  projects = [],
  studioChannels = [],
  studioJobs = [],
  studioMatrix = {},
  llmProviders = [],
  integrations = null,
  autoRoutine,
  cameraPreset,
  language,
  onSelectEmployee,
  onCallUpdate,
  onSendMessage,
  onProposalDecision,
  onToggleMayaTask,
  onProjectsChange,
  onStudioChange,
  onIntegrationsUpdated,
  onToggleAuto,
  onSelectCamera,
  onGreet,
  onToggleLanguage,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [mayaTab, setMayaTab] = useState<"chat" | "board" | "connections">("chat");
  const [connBusy, setConnBusy] = useState<string | null>(null);
  const [connNotice, setConnNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [calendarPreview, setCalendarPreview] = useState<
    Array<{ id: string; summary: string; start: string }>
  >([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = chatInputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [draft]);

  const emp = EMPLOYEE_MAP[selectedEmployeeId] ?? EMPLOYEES[0];
  const isMayaSelected = selectedEmployeeId === "assistant";
  const isSelectedThinking = thinkingAgentId === selectedEmployeeId;
  const activeProviders = llmProviders.filter((p) => p.configured);
  const openMayaTaskCount = mayaTasks.filter((t) => t.status !== "done").length;
  const scheduledReminders = mayaReminders.filter((r) => r.status === "scheduled");
  const connectedPlatformCount = integrations
    ? Number(integrations.database?.connected) +
      Number(integrations.googleCalendar.connected) +
      Number(integrations.telegram.configured) +
      Number(integrations.whatsapp.configured) +
      Number(integrations.threads?.connected) +
      Number(integrations.browserAutomation?.available) +
      Number(integrations.webhook.configured)
    : 0;

  const runIntegrationAction = async (
    action:
      | "detect_telegram"
      | "test_telegram"
      | "test_whatsapp"
      | "test_webhook"
      | "test_threads"
      | "test_database"
      | "send_proactive_checkin"
      | "disconnect_google"
      | "list_calendar"
      | "open_login_browser",
    url?: string,
  ) => {
    setConnBusy(url ? `${action}:${url}` : action);
    setConnNotice(null);
    try {
      const res = await fetch("/api/integrations/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, url }),
      });
      const data = await res.json();
      if (data?.integrations) {
        onIntegrationsUpdated?.(data.integrations as AllIntegrationsStatus);
      }
      if (action === "list_calendar" && data?.ok && Array.isArray(data.events)) {
        setCalendarPreview(data.events);
        setConnNotice({
          ok: true,
          text: `Berhasil memuat ${data.events.length} jadwal dari Google Calendar.`,
        });
      } else if (data?.ok) {
        setConnNotice({
          ok: true,
          text:
            action === "open_login_browser"
              ? data.message || "Browser login berhasil dibuka!"
              : action === "test_threads"
                ? data.message || "Koneksi Meta Threads API aktif!"
                : action === "test_database"
                  ? data.message || "Koneksi Cloud PostgreSQL aktif!"
                  : action === "send_proactive_checkin"
                  ? data.message || "Check-in proaktif project terkirim ke Telegram!"
                  : action === "detect_telegram"
                  ? `Chat ID Telegram terdeteksi: ${data.chatId}`
                  : action === "test_telegram"
                    ? "Pesan tes berhasil terkirim ke Telegram kamu!"
                    : action === "test_whatsapp"
                      ? `Pesan tes WhatsApp terkirim ke ${data.to}`
                      : action === "test_webhook"
                        ? data.detail || "Webhook test berhasil!"
                        : "Koneksi Google Calendar diputus.",
        });
      } else {
        setConnNotice({
          ok: false,
          text: data?.error || "Gagal menjalankan aksi koneksi.",
        });
      }
    } catch (err) {
      setConnNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Network error",
      });
    } finally {
      setConnBusy(null);
    }
  };
  const activeLive = employeeStates?.[selectedEmployeeId] ?? {
    station: "desk" as StationId,
    moving: false,
  };
  const activeStation = activeLive.station;
  const messages = chatHistory?.[selectedEmployeeId] ?? [];
  const activePresetMeta = CAMERA_PRESETS.find((c) => c.id === cameraPreset);

  const countPendingFor = (id: EmployeeId) =>
    (chatHistory?.[id] ?? []).filter((m) => m.proposal?.status === "pending").length;

  const totalPending = EMPLOYEES.reduce((sum, e) => sum + countPendingFor(e.id), 0);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  useEffect(() => {
    if (menuOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [menuOpen, selectedEmployeeId, messages.length]);

  const getLiveStatusText = (id: EmployeeId) => {
    const st = employeeStates?.[id] ?? { station: "desk" as StationId, moving: false };
    const meta = STATION_META[st.station] ?? STATION_META.desk;
    if (st.moving) {
      return language === "id"
        ? `Berjalan ke ${meta.labelId}...`
        : `Walking to ${meta.labelEn}...`;
    }
    return language === "id" ? meta.statusId : meta.statusEn;
  };

  const submitDraft = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (isSelectedThinking) return;
    if (isMayaSelected && mayaTab !== "chat") setMayaTab("chat");
    onSendMessage(selectedEmployeeId, trimmed);
    setDraft("");
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitDraft();
  };

  const executiveList = EMPLOYEES.filter((e) => e.division === "Executive");
  const marketingList = EMPLOYEES.filter((e) => e.division === "Marketing");
  const salesList = EMPLOYEES.filter((e) => e.division === "Sales");

  const renderMemberButton = (
    member: (typeof EMPLOYEES)[number],
    roleColorClass: string,
    compactRole: string,
  ) => {
    const selected = member.id === selectedEmployeeId;
    const lastMsg = chatHistory?.[member.id]?.at(-1);
    const pendingCount = countPendingFor(member.id);

    return (
      <button
        key={member.id}
        onClick={() => onSelectEmployee(member.id)}
        className={`mb-1 flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
          selected
            ? "bg-emerald-500/20 ring-1 ring-emerald-400/50"
            : "hover:bg-white/[0.06]"
        }`}
      >
        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm">
          <span>{member.icon}</span>
          <span
            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0a0f1a]"
            style={{ backgroundColor: member.accent }}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 text-xs font-semibold text-white">
                {member.name}
              </span>
              <span
                className={`truncate rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] font-medium ${roleColorClass}`}
                title={member.role}
              >
                {compactRole}
              </span>
            </div>
            {pendingCount > 0 && (
              <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                {pendingCount}
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-[10px] text-slate-400">
            {lastMsg ? lastMsg.text : getLiveStatusText(member.id)}
          </div>
        </div>
      </button>
    );
  };

  return (
    <header className="relative z-50 w-full shrink-0 border-b border-white/10 bg-[#0d1320] px-4 py-2 text-white shadow-lg">
      <div className="flex items-center justify-between gap-3">
        {/* LEFT: Minimal Brand + Back to Isometric (only shown when focused inside a room) */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
            <div className="leading-tight">
              <div className="text-xs font-bold tracking-wide text-white">
                MyAgents HQ
              </div>
              <div className="text-[10px] text-emerald-300/80">
                Marketing · Sales · Executive
              </div>
            </div>
          </div>

          {cameraPreset !== "isometric" ? (
            <button
              onClick={() => onSelectCamera("isometric")}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              <span>←</span>
              <span>
                {language === "id" ? "Kembali ke Denah" : "Back to Isometric"}
              </span>
              {activePresetMeta && (
                <span className="text-emerald-300/70">
                  · {activePresetMeta.label}
                </span>
              )}
            </button>
          ) : (
            <span className="hidden text-[11px] text-slate-400 md:inline">
              {language === "id"
                ? "Klik ruangan di denah untuk fokus ke ruangan tersebut"
                : "Click any room on the floorplan to focus inside"}
            </span>
          )}
        </div>

        {/* RIGHT: Studio Control Tower + Projects Hub + Language + Team & Room Chat */}
        <div className="flex items-center gap-2">
          <StudioControlTower
            channels={studioChannels}
            jobs={studioJobs}
            matrix={studioMatrix}
            language={language}
            onStudioChange={(next) => onStudioChange?.(next)}
          />

          <ProjectsDropdown
            projects={projects}
            language={language}
            onProjectsChange={(next) => onProjectsChange?.(next)}
            onDiscussWithHidayati={(proj) => {
              onSelectEmployee("assistant");
              setMayaTab("chat");
              setMenuOpen(true);
              onSendMessage(
                "assistant",
                `Hidayati, tolong review project "${proj.name}" (${proj.description || "tanpa deskripsi"}) dan susun langkah prioritas serta delegasi tim jika perlu.`,
              );
            }}
          />

          <div className="relative flex items-center gap-2" ref={dropdownRef}>
          <button
            onClick={onToggleLanguage}
            title="Switch language ID / EN"
            className="cursor-pointer rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 transition hover:bg-white/15"
          >
            {language.toUpperCase()}
          </button>

          <button
            onClick={() => setMenuOpen((v) => !v)}
            className={`relative flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-left transition ${
              menuOpen
                ? "border-emerald-400/60 bg-emerald-500/20 text-white"
                : "border-white/15 bg-white/[0.06] text-white hover:bg-white/10"
            }`}
          >
            <span className="text-sm">{emp.icon}</span>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <span>{emp.name}</span>
                {totalPending > 0 ? (
                  <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                    {totalPending} {language === "id" ? "Update" : "Pending"}
                  </span>
                ) : (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-300">
                    {EMPLOYEES.length} Tim
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-300">{emp.role}</div>
            </div>
            <span className="ml-1 text-[10px] text-slate-400">
              {menuOpen ? "▲" : "▼"}
            </span>
          </button>

          {/* RIGHT-ALIGNED DROPDOWN: TEAM ROOM LIST + LIVE PROPOSAL CHAT */}
          {menuOpen && (
            <div className="absolute right-0 top-full mt-2 flex w-[min(95vw,750px)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0e1524]/98 shadow-2xl backdrop-blur-xl sm:h-[500px] sm:flex-row">
              {/* Left Column: Chat-Room-Style Team List (Executive, Marketing, Sales) */}
              <div className="flex w-full shrink-0 flex-col border-b border-white/10 bg-[#0a0f1a] sm:w-[275px] sm:border-b-0 sm:border-r">
                <div className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    {language === "id" ? "Room Chat Tim" : "Team Chat Rooms"}
                  </span>
                  <button
                    onClick={onToggleAuto}
                    className={`flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                      autoRoutine
                        ? "bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40"
                        : "bg-white/10 text-slate-400"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        autoRoutine ? "bg-amber-400" : "bg-slate-500"
                      }`}
                    />
                    <span>Auto {autoRoutine ? "ON" : "OFF"}</span>
                  </button>
                </div>

                <div className="max-h-[200px] flex-1 overflow-y-auto p-1.5 sm:max-h-none">
                  {/* 1. Executive Staff */}
                  <div className="flex items-center justify-between px-2 pb-1 pt-1 text-[9.5px] font-semibold uppercase tracking-widest text-amber-300/80">
                    <span>Executive</span>
                    <span className="text-slate-500">{executiveList.length}</span>
                  </div>
                  {executiveList.map((m) =>
                    renderMemberButton(m, "text-amber-300", m.role),
                  )}

                  {/* 2. Marketing Division */}
                  <div className="mt-2 flex items-center justify-between px-2 pb-1 text-[9.5px] font-semibold uppercase tracking-widest text-emerald-300/80">
                    <span>Marketing</span>
                    <span className="text-slate-500">{marketingList.length}</span>
                  </div>
                  {marketingList.map((m) =>
                    renderMemberButton(m, "text-emerald-200/90", m.role),
                  )}

                  {/* 3. Sales Division (empty) */}
                  <div className="mt-2 flex items-center justify-between px-2 pb-1 text-[9.5px] font-semibold uppercase tracking-widest text-sky-300/80">
                    <span>Sales</span>
                    <span className="text-slate-500">{salesList.length}</span>
                  </div>
                  {salesList.length === 0 ? (
                    <div className="mx-1.5 mb-2 rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-3 py-2.5 text-center text-[10.5px] text-slate-500">
                      {language === "id"
                        ? "Belum ada avatar di divisi Sales"
                        : "No agents in Sales yet"}
                    </div>
                  ) : (
                    salesList.map((m) =>
                      renderMemberButton(m, "text-sky-300", m.role),
                    )
                  )}
                </div>
              </div>

              {/* Right Column: Live Room Chat + Proposal Approval Controls */}
              <div className="flex min-h-[270px] flex-1 flex-col bg-[#0e1524]">
                {/* Chat Header with single clean chip row: Meja Owner, Follow, Sapa */}
                <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <span>{emp.icon}</span>
                      <span>{emp.name}</span>
                      <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">
                        {emp.role}
                      </span>
                    </div>
                    <div className="truncate text-[10px] text-emerald-300/90">
                      {getLiveStatusText(selectedEmployeeId)}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      onClick={() => {
                        onCallUpdate(selectedEmployeeId);
                        setMenuOpen(false);
                      }}
                      className={`cursor-pointer rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                        activeStation === "owner_update"
                          ? "bg-emerald-500/30 text-emerald-200 ring-1 ring-emerald-400/60"
                          : "border border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                      }`}
                    >
                      📋 {language === "id" ? "Meja Owner" : "Owner Desk"}
                    </button>
                    <button
                      onClick={() => {
                        onSelectCamera("follow");
                        setMenuOpen(false);
                      }}
                      className="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-medium text-slate-200 transition hover:bg-white/15"
                    >
                      🎯 Follow
                    </button>
                    <button
                      onClick={onGreet}
                      className="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-medium text-slate-200 transition hover:bg-white/15"
                    >
                      👋 {language === "id" ? "Sapa" : "Wave"}
                    </button>
                  </div>
                </div>

                {/* Maya Live LLM Status + Plans/Tasks Switcher (only shown for Maya) */}
                {isMayaSelected && (
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0b111e] px-3.5 py-1.5 text-[10px]">
                    <div className="flex min-w-0 items-center gap-1.5 truncate">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          activeProviders.length > 0 ? "bg-emerald-400" : "bg-amber-400"
                        }`}
                      />
                      <span className="truncate text-slate-300">
                        {activeProviders.length > 0
                          ? `AI Free Router: ${activeProviders.map((p) => p.label).join(" → ")}`
                          : language === "id"
                            ? "Belum ada API key di app/.env.local"
                            : "No API key in app/.env.local"}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 rounded-lg bg-white/5 p-0.5">
                      <button
                        type="button"
                        onClick={() => setMayaTab("chat")}
                        className={`cursor-pointer rounded-md px-2 py-0.5 font-semibold transition ${
                          mayaTab === "chat"
                            ? "bg-emerald-500/25 text-emerald-200"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        💬 Chat
                      </button>
                      <button
                        type="button"
                        onClick={() => setMayaTab("board")}
                        className={`cursor-pointer rounded-md px-2 py-0.5 font-semibold transition ${
                          mayaTab === "board"
                            ? "bg-amber-400/25 text-amber-200"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        📝 {language === "id" ? "Task" : "Tasks"} ({openMayaTaskCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setMayaTab("connections")}
                        className={`cursor-pointer rounded-md px-2 py-0.5 font-semibold transition ${
                          mayaTab === "connections"
                            ? "bg-sky-500/25 text-sky-200"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        🔌 {language === "id" ? "Koneksi" : "Apps"} ({connectedPlatformCount})
                      </button>
                    </div>
                  </div>
                )}

                {/* Chat Messages OR Hidayati Plans/Tasks OR Connected Platforms */}
                {isMayaSelected && mayaTab === "connections" ? (
                  <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
                    {connNotice && (
                      <div
                        className={`rounded-xl border px-3 py-2 text-[11px] ${
                          connNotice.ok
                            ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                            : "border-rose-400/35 bg-rose-500/15 text-rose-200"
                        }`}
                      >
                        {connNotice.text}
                      </div>
                    )}

                    {/* 1. Google Calendar */}
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-white">
                          📅 Google Calendar
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${
                            integrations?.googleCalendar.connected
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-700/70 text-slate-300"
                          }`}
                        >
                          {integrations?.googleCalendar.connected
                            ? `Terhubung${integrations.googleCalendar.email ? ` (${integrations.googleCalendar.email})` : ""}`
                            : "Belum Terhubung"}
                        </span>
                      </div>
                      <p className="mt-1 text-[10.5px] text-slate-400">
                        {integrations?.googleCalendar.connected
                          ? "Hidayati bisa membaca jadwal & membuat event Google Calendar langsung saat kamu klik Lakukan."
                          : "Isi GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET di app/.env.local (Redirect URI: http://localhost:3000/api/integrations/google/callback), lalu klik Hubungkan."}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {integrations?.googleCalendar.connected ? (
                          <>
                            <button
                              type="button"
                              disabled={connBusy !== null}
                              onClick={() => runIntegrationAction("list_calendar")}
                              className="cursor-pointer rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50"
                            >
                              {connBusy === "list_calendar"
                                ? "Memuat..."
                                : "🔍 Cek Jadwal 7 Hari"}
                            </button>
                            <button
                              type="button"
                              disabled={connBusy !== null}
                              onClick={() => runIntegrationAction("disconnect_google")}
                              className="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[10.5px] text-slate-300 hover:bg-white/10"
                            >
                              Putuskan
                            </button>
                          </>
                        ) : (
                          <a
                            href="/api/integrations/google/auth"
                            className={`inline-flex items-center rounded-lg px-2.5 py-1 text-[10.5px] font-bold transition ${
                              integrations?.googleCalendar.oauthConfigured
                                ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                                : "pointer-events-none bg-white/10 text-slate-500"
                            }`}
                          >
                            🔗 Hubungkan Google Calendar
                          </a>
                        )}
                      </div>
                      {calendarPreview.length > 0 && (
                        <div className="mt-2 space-y-1 rounded-lg bg-slate-950/60 p-2 text-[10px]">
                          {calendarPreview.map((ev) => (
                            <div key={ev.id} className="truncate text-slate-200">
                              • <span className="font-semibold">{ev.summary}</span>{" "}
                              <span className="text-slate-400">({ev.start})</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 0. Cloud Database (Neon / Supabase PostgreSQL) */}
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-white">
                          🐘 Cloud Database ({integrations?.database?.provider || "PostgreSQL"})
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${
                            integrations?.database?.connected
                              ? "bg-emerald-500/20 text-emerald-300"
                              : integrations?.database?.configured
                                ? "bg-rose-500/20 text-rose-200"
                                : "bg-amber-400/20 text-amber-200"
                          }`}
                        >
                          {integrations?.database?.connected
                            ? "Cloud Sync Aktif"
                            : integrations?.database?.configured
                              ? "Koneksi Error"
                              : "Mode JSON Lokal"}
                        </span>
                      </div>
                      <p className="mt-1 text-[10.5px] text-slate-400">
                        {integrations?.database?.connected
                          ? "Seluruh project, task, memori, riwayat chat & koneksi tersimpan di Cloud PostgreSQL — otomatis sinkron saat pindah laptop!"
                          : "Isi DATABASE_URL (gratis dari Neon / Supabase) di app/.env.local agar seluruh data tersinkronisasi otomatis lintas laptop."}
                      </p>
                      <div className="mt-2">
                        <button
                          type="button"
                          disabled={connBusy !== null || !integrations?.database?.configured}
                          onClick={() => runIntegrationAction("test_database")}
                          className="cursor-pointer rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {connBusy === "test_database"
                            ? "Mengecek..."
                            : "🐘 Tes Koneksi Database"}
                        </button>
                      </div>
                    </div>

                    {/* 2. Telegram Bot */}
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-white">
                          ✈️ Telegram Bot
                          {integrations?.telegram.botUsername
                            ? ` (@${integrations.telegram.botUsername})`
                            : ""}
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${
                            integrations?.telegram.configured
                              ? "bg-emerald-500/20 text-emerald-300"
                              : integrations?.telegram.tokenValid === false
                                ? "bg-rose-500/20 text-rose-200"
                                : integrations?.telegram.hasBotToken
                                  ? "bg-amber-400/20 text-amber-200"
                                  : "bg-slate-700/70 text-slate-300"
                          }`}
                        >
                          {integrations?.telegram.configured
                            ? `Aktif (ID: ${integrations.telegram.chatId})`
                            : integrations?.telegram.tokenValid === false
                              ? "Token Tidak Valid"
                              : integrations?.telegram.hasBotToken
                                ? "Perlu Kirim /start"
                                : "Belum Terpasang"}
                        </span>
                      </div>
                      <p className="mt-1 text-[10.5px] text-slate-400">
                        {integrations?.telegram.configured
                          ? "Terhubung 2-arah! Hidayati juga otomatis check-in proaktif mengingatkan project & task kamu tiap 09:00, 14:00, dan 19:00 WIB."
                          : "100% gratis! Buat bot di @BotFather, isi TELEGRAM_BOT_TOKEN di app/.env.local, kirim /start ke bot kamu, lalu klik Deteksi Chat ID."}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={connBusy !== null || !integrations?.telegram.hasBotToken}
                          onClick={() => runIntegrationAction("detect_telegram")}
                          className="cursor-pointer rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[10.5px] font-semibold text-sky-200 hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {connBusy === "detect_telegram"
                            ? "Mendeteksi..."
                            : "🔎 Deteksi Chat ID"}
                        </button>
                        <button
                          type="button"
                          disabled={connBusy !== null || !integrations?.telegram.configured}
                          onClick={() => runIntegrationAction("test_telegram")}
                          className="cursor-pointer rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {connBusy === "test_telegram" ? "Mengirim..." : "📨 Tes Kirim"}
                        </button>
                        <button
                          type="button"
                          disabled={connBusy !== null || !integrations?.telegram.configured}
                          onClick={() => runIntegrationAction("send_proactive_checkin")}
                          className="cursor-pointer rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[10.5px] font-semibold text-amber-200 hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {connBusy === "send_proactive_checkin"
                            ? "Mengirim..."
                            : "📢 Check-In Project Sekarang"}
                        </button>
                      </div>
                    </div>

                    {/* 3. WhatsApp */}
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-white">💬 WhatsApp</div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${
                            integrations?.whatsapp.configured
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-700/70 text-slate-300"
                          }`}
                        >
                          {integrations?.whatsapp.configured
                            ? `Aktif (${integrations.whatsapp.mode})`
                            : "Belum Terpasang"}
                        </span>
                      </div>
                      <p className="mt-1 text-[10.5px] text-slate-400">
                        Mendukung Fonnte (FONNTE_TOKEN), Meta Cloud API, atau WAHA Gateway + WHATSAPP_DEFAULT_TO di app/.env.local.
                      </p>
                      <div className="mt-2">
                        <button
                          type="button"
                          disabled={connBusy !== null || !integrations?.whatsapp.configured}
                          onClick={() => runIntegrationAction("test_whatsapp")}
                          className="cursor-pointer rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {connBusy === "test_whatsapp" ? "Mengirim..." : "📨 Tes Kirim WA"}
                        </button>
                      </div>
                    </div>

                    {/* 4. Browser Automation (Astro / KlikIndomaret / Alfagift Login Session) */}
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-white">
                          🌐 Browser Automation (Cek Harga Member)
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${
                            integrations?.browserAutomation?.available
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-700/70 text-slate-300"
                          }`}
                        >
                          {integrations?.browserAutomation?.available
                            ? `${integrations.browserAutomation.browserName}${integrations.browserAutomation.profileExists ? " · Sesi Siap" : ""}`
                            : "Tidak Tersedia"}
                        </span>
                      </div>
                      <p className="mt-1 text-[10.5px] text-slate-400">
                        Klik salah satu situs di bawah untuk membuka browser login. Login sekali saja lalu tutup jendelanya — sesi tersimpan untuk cek harga live Hidayati!
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {[
                          { label: "KlikIndomaret", url: "https://www.klikindomaret.com" },
                          { label: "Alfagift", url: "https://alfagift.id" },
                          { label: "Astro", url: "https://www.astronauts.id" },
                        ].map((site) => (
                          <button
                            key={site.label}
                            type="button"
                            disabled={
                              connBusy !== null ||
                              !integrations?.browserAutomation?.available
                            }
                            onClick={() =>
                              runIntegrationAction("open_login_browser", site.url)
                            }
                            className="cursor-pointer rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {connBusy === `open_login_browser:${site.url}`
                              ? "Membuka..."
                              : `🔐 Login ${site.label}`}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 4b. Meta Threads Graph API (Resmi + Anti-Ban Guard) */}
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-white">
                          🧵 Threads (Meta Graph API · Anti-Ban)
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${
                            integrations?.threads?.connected
                              ? "bg-emerald-500/20 text-emerald-300"
                              : integrations?.threads?.configured
                                ? "bg-amber-500/20 text-amber-200"
                                : "bg-slate-700/70 text-slate-300"
                          }`}
                        >
                          {integrations?.threads?.connected
                            ? `@${integrations.threads.username || "terhubung"}`
                            : integrations?.threads?.configured
                              ? "Token Error"
                              : "Belum Diisi"}
                        </span>
                      </div>
                      <p className="mt-1 text-[10.5px] text-slate-400">
                        {integrations?.threads?.connected
                          ? `Kuota aman hari ini: ${integrations.threads.safety.postsToday}/${integrations.threads.safety.maxPostsPerDay} post · ${integrations.threads.safety.repliesToday}/${integrations.threads.safety.maxRepliesPerDay} reply (jeda ${integrations.threads.safety.minPostCooldownMinutes} menit).`
                          : "Isi THREADS_ACCESS_TOKEN di app/.env.local untuk baca insight asli & publish post Threads aman via Meta API resmi (dilindungi Anti-Ban Guard)."}
                      </p>
                      <div className="mt-2">
                        <button
                          type="button"
                          disabled={connBusy !== null || !integrations?.threads?.configured}
                          onClick={() => runIntegrationAction("test_threads")}
                          className="cursor-pointer rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {connBusy === "test_threads"
                            ? "Mengecek..."
                            : "🧵 Tes Koneksi Threads"}
                        </button>
                      </div>
                    </div>

                    {/* 5. Universal Webhook (n8n / Make / Zapier) */}
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-white">
                          🔗 Webhook Universal (n8n / Make / Zapier)
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${
                            integrations?.webhook.configured
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-700/70 text-slate-300"
                          }`}
                        >
                          {integrations?.webhook.configured ? "Aktif" : "Opsional"}
                        </span>
                      </div>
                      <p className="mt-1 text-[10.5px] text-slate-400">
                        Isi CUSTOM_WEBHOOK_URL di app/.env.local untuk menyambungkan Hidayati ke Notion, Gmail, Sheets, Slack, atau alur n8n kamu.
                      </p>
                      <div className="mt-2">
                        <button
                          type="button"
                          disabled={connBusy !== null || !integrations?.webhook.configured}
                          onClick={() => runIntegrationAction("test_webhook")}
                          className="cursor-pointer rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {connBusy === "test_webhook" ? "Mengirim..." : "⚡ Tes Webhook"}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : isMayaSelected && mayaTab === "board" ? (
                  <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
                    <div>
                      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        {language === "id"
                          ? `Rencana Tersimpan (${mayaPlans.length})`
                          : `Saved Plans (${mayaPlans.length})`}
                      </div>
                      {mayaPlans.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-3 text-[11px] text-slate-400">
                          {language === "id"
                            ? "Belum ada rencana. Chat Hidayati untuk menyusun rencana harian, proyek, atau jadwal."
                            : "No plans yet. Chat with Hidayati to draft a plan."}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {mayaPlans.map((plan) => (
                            <div
                              key={plan.id}
                              className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-white">
                                  {plan.title}
                                </span>
                                <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[9.5px] font-semibold text-amber-200">
                                  {plan.status} · {plan.timeframe}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] text-slate-300">
                                {plan.goal}
                              </p>
                              <ol className="mt-1.5 list-decimal space-y-0.5 pl-4 text-[10.5px] text-slate-400">
                                {plan.steps.map((step, i) => (
                                  <li key={`${plan.id}-s-${i}`}>{step}</li>
                                ))}
                              </ol>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        {language === "id"
                          ? `Daftar Task (${openMayaTaskCount} aktif / ${mayaTasks.length} total)`
                          : `Tasks (${openMayaTaskCount} open / ${mayaTasks.length} total)`}
                      </div>
                      {mayaTasks.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-3 text-[11px] text-slate-400">
                          {language === "id"
                            ? "Belum ada task tercatat. Minta Hidayati mencatat task kamu di tab Chat."
                            : "No tasks yet. Ask Hidayati to add tasks in the Chat tab."}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {mayaTasks.map((task) => {
                            const isDone = task.status === "done";
                            return (
                              <div
                                key={task.id}
                                className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    onToggleMayaTask?.(
                                      task.id,
                                      isDone ? "pending" : "done",
                                    )
                                  }
                                  className={`mt-0.5 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded border text-[10px] transition ${
                                    isDone
                                      ? "border-emerald-400 bg-emerald-500 text-slate-950"
                                      : "border-white/30 bg-white/5 text-transparent hover:border-emerald-400"
                                  }`}
                                  title="Toggle selesai"
                                >
                                  ✓
                                </button>
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`text-[11.5px] font-medium ${
                                      isDone
                                        ? "text-slate-500 line-through"
                                        : "text-white"
                                    }`}
                                  >
                                    {task.title}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[9.5px] text-slate-400">
                                    <span className="rounded bg-white/10 px-1.5 py-0.5 uppercase">
                                      {task.priority}
                                    </span>
                                    <span className="rounded bg-white/5 px-1.5 py-0.5">
                                      {task.category}
                                    </span>
                                    {task.dueDate && (
                                      <span className="text-amber-300/90">
                                        ⏰ {task.dueDate}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                        ⏰ {language === "id" ? `Pengingat Otomatis (${scheduledReminders.length})` : `Scheduled Reminders (${scheduledReminders.length})`}
                      </div>
                      {scheduledReminders.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-2.5 text-[10.5px] text-slate-400">
                          {language === "id"
                            ? "Belum ada pengingat otomatis. Coba chat: 'Ingatkan saya jam 15.00 bayar tagihan'."
                            : "No scheduled reminders yet."}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {scheduledReminders.map((rem) => (
                            <div
                              key={rem.id}
                              className="rounded-xl border border-sky-400/20 bg-sky-500/10 px-2.5 py-2"
                            >
                              <div className="font-semibold text-white">{rem.title}</div>
                              <div className="text-[10px] text-sky-200/80">
                                ⏰ {rem.triggerAtIso} · {rem.repeat} · {rem.channel}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-purple-300">
                        🧠 {language === "id" ? `Memori Hidayati (${mayaMemories.length})` : `Long-Term Memory (${mayaMemories.length})`}
                      </div>
                      {mayaMemories.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-2.5 text-[10.5px] text-slate-400">
                          {language === "id"
                            ? "Belum ada memori tersimpan. Hidayati otomatis mengingat preferensi & info penting kamu."
                            : "No saved memories yet."}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {mayaMemories.map((mem) => (
                            <span
                              key={mem.id}
                              className="rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-[10px] text-slate-200"
                            >
                              <strong className="text-purple-200">{mem.key}:</strong> {mem.value}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          msg.sender === "owner" ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`max-w-[90%] rounded-2xl px-3 py-2.5 text-xs leading-relaxed ${
                            msg.sender === "owner"
                              ? "rounded-br-sm bg-emerald-500 font-medium text-slate-950"
                              : "rounded-bl-sm border border-white/10 bg-white/[0.06] text-slate-100"
                          }`}
                        >
                          <p className="whitespace-pre-wrap">
                            {renderTextWithLinks(msg.text, msg.sender === "owner")}
                          </p>

                          {msg.toolEvents && msg.toolEvents.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {msg.toolEvents.map((ev, idx) => (
                                <span
                                  key={`${msg.id}-ev-${idx}`}
                                  className="rounded-md border border-emerald-400/25 bg-emerald-500/10 px-1.5 py-0.5 text-[9.5px] font-medium text-emerald-200"
                                >
                                  ✓ {ev}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Verified Task Evidences: Screenshots & Clickable Links */}
                          {msg.evidences && msg.evidences.length > 0 && (
                            <div className="mt-2.5 space-y-2 rounded-xl border border-sky-400/25 bg-slate-950/75 p-2.5">
                              <div className="text-[9.5px] font-bold uppercase tracking-wider text-sky-300">
                                📎 {language === "id" ? `Bukti Tugas (${msg.evidences.length})` : `Task Evidence (${msg.evidences.length})`}
                              </div>
                              <div className="space-y-1.5">
                                {msg.evidences.map((ev) => (
                                  <div
                                    key={ev.id}
                                    className="rounded-lg border border-white/10 bg-white/[0.04] p-2"
                                  >
                                    {ev.imageUrl && (
                                      <a
                                        href={ev.imageUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mb-1.5 block overflow-hidden rounded-md border border-white/10"
                                        title="Klik untuk buka bukti gambar ukuran penuh"
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={ev.imageUrl}
                                          alt={ev.label}
                                          className="max-h-40 w-full object-cover object-top transition hover:opacity-90"
                                        />
                                      </a>
                                    )}
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-white">
                                          <span>
                                            {ev.type === "screenshot"
                                              ? "📸"
                                              : ev.type === "post"
                                                ? "🧵"
                                                : ev.type === "lead"
                                                  ? "🎯"
                                                  : "🔗"}
                                          </span>
                                          <span className="truncate">{ev.label}</span>
                                        </div>
                                        {ev.meta && (
                                          <div className="mt-0.5 text-[9.5px] text-slate-400">
                                            {ev.meta}
                                          </div>
                                        )}
                                      </div>
                                      {ev.url && (
                                        <a
                                          href={ev.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="shrink-0 rounded-md border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-[9.5px] font-semibold text-sky-200 transition hover:bg-sky-500/25"
                                        >
                                          {language === "id" ? "Buka Link ↗" : "Open ↗"}
                                        </a>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Specialist Action Proposal Box inside Room Chat */}
                          {msg.proposal && (
                            <div className="mt-2.5 rounded-xl border border-white/12 bg-slate-950/70 p-2.5">
                              <div className="text-[9.5px] font-bold uppercase tracking-wider text-amber-300">
                                {language === "id"
                                  ? "Pengajuan Aksi · Menunggu Kendali Owner"
                                  : "Action Proposal · Owner Approval"}
                              </div>
                              <p className="mt-1 text-[11px] leading-snug text-slate-200">
                                {msg.proposal.actionText}
                              </p>

                              {msg.proposal.status === "pending" ? (
                                <div className="mt-2.5 flex items-center gap-2">
                                  <button
                                    onClick={() =>
                                      onProposalDecision(
                                        selectedEmployeeId,
                                        "executed",
                                        msg.id,
                                      )
                                    }
                                    className="flex-1 cursor-pointer rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 transition hover:bg-emerald-400"
                                  >
                                    ✅ {language === "id" ? "Lakukan" : "Execute"}
                                  </button>
                                  <button
                                    onClick={() =>
                                      onProposalDecision(
                                        selectedEmployeeId,
                                        "done",
                                        msg.id,
                                      )
                                    }
                                    className="flex-1 cursor-pointer rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/20"
                                  >
                                    ✔ {language === "id" ? "Selesai" : "Done"}
                                  </button>
                                </div>
                              ) : msg.proposal.status === "executed" ? (
                                <div className="mt-2 space-y-1">
                                  <div className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/20 px-2 py-1 text-[10px] font-semibold text-emerald-300">
                                    <span>✓</span>
                                    <span>
                                      {language === "id"
                                        ? "Disetujui Owner · Dijalankan"
                                        : "Approved by Owner · Executed"}
                                    </span>
                                  </div>
                                  {msg.proposal.resultSummary && (
                                    <div className="text-[10px] text-emerald-200/80">
                                      {msg.proposal.resultSummary}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-slate-700/60 px-2 py-1 text-[10px] font-semibold text-slate-300">
                                  <span>✔</span>
                                  <span>
                                    {language === "id"
                                      ? "Ditandai Selesai oleh Owner"
                                      : "Marked Done by Owner"}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                        <span className="mt-0.5 flex items-center gap-1.5 px-1 text-[9px] text-slate-500">
                          <span>
                            {msg.sender === "owner"
                              ? "Owner"
                              : `${emp.name} · ${emp.role}`}{" "}
                            · {msg.time}
                          </span>
                          {msg.provider && (
                            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[8.5px] text-slate-400">
                              ⚡ {msg.provider}
                              {msg.model ? ` (${msg.model})` : ""}
                            </span>
                          )}
                        </span>
                      </div>
                    ))}

                    {isSelectedThinking && (
                      <div className="flex flex-col items-start">
                        <div className="rounded-2xl rounded-bl-sm border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                          <span className="animate-pulse">
                            {isMayaSelected
                              ? language === "id"
                                ? "Hidayati sedang berpikir, riset & berkoordinasi..."
                                : "Hidayati is thinking, researching & coordinating..."
                              : language === "id"
                                ? `${emp.name} sedang mengerjakan tugas (${emp.role})...`
                                : `${emp.name} is working on your request (${emp.role})...`}
                          </span>
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>
                )}

                {/* Chat Input */}
                <form
                  onSubmit={handleSubmit}
                  className="flex items-end gap-2 border-t border-white/10 bg-[#0a0f1a] p-2.5"
                >
                  <textarea
                    ref={chatInputRef}
                    rows={1}
                    value={draft}
                    disabled={isSelectedThinking}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        submitDraft();
                      }
                    }}
                    placeholder={
                      isMayaSelected
                        ? language === "id"
                          ? "Chat Hidayati... (Shift+Enter baris baru)"
                          : "Ask Hidayati... (Shift+Enter for new line)"
                        : language === "id"
                          ? `Beri tugas ke ${emp.name}... (Shift+Enter baris baru)`
                          : `Assign task to ${emp.name}... (Shift+Enter for new line)`
                    }
                    className="max-h-28 min-h-[32px] min-w-0 flex-1 resize-none overflow-y-auto rounded-xl border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs leading-relaxed text-white placeholder-slate-500 outline-none focus:border-emerald-400/60 disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={isSelectedThinking}
                    className="shrink-0 cursor-pointer rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSelectedThinking
                      ? "..."
                      : language === "id"
                        ? "Kirim"
                        : "Send"}
                  </button>
                </form>
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </header>
  );
}

export function OwnerBriefingCard({
  employeeId,
  language,
  customSummary,
  customProposal,
  customMetrics,
  onExecute,
  onFinish,
}: {
  employeeId: EmployeeId;
  language: "id" | "en";
  customSummary?: string;
  customProposal?: string;
  customMetrics?: BriefingMetric[];
  onExecute: () => void;
  onFinish: () => void;
}) {
  const emp = EMPLOYEE_MAP[employeeId] ?? EMPLOYEES[0];
  const summaryText =
    customSummary || (language === "id" ? emp.updateSummaryId : emp.updateSummaryEn);
  const proposalText =
    customProposal || (language === "id" ? emp.proposalId : emp.proposalEn);
  const metrics = customMetrics ?? emp.metrics;

  return (
    <div className="pointer-events-auto absolute right-4 top-4 z-20 w-[330px] rounded-2xl border border-emerald-400/35 bg-slate-950/90 p-4 text-left shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300">
          {language === "id" ? "Laporan Progress" : "Progress Briefing"}
        </span>
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white">
          {emp.icon} {emp.role}
        </span>
      </div>
      <div className="mt-1.5 text-sm font-semibold text-white">{emp.name}</div>
      <p className="mt-1 text-xs leading-relaxed text-slate-200">{summaryText}</p>

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        {metrics.map((m) => (
          <div key={m.labelEn} className="rounded-xl bg-white/5 p-2.5">
            <div className="text-[10px] text-slate-400">
              {language === "id" ? m.labelId : m.labelEn}
            </div>
            <div className={`mt-0.5 text-sm font-bold ${m.colorClass}`}>
              {m.value}
            </div>
          </div>
        ))}
      </div>

      {/* Specialist Proposal Box awaiting Owner decision */}
      <div className="mt-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] p-2.5">
        <div className="text-[9.5px] font-bold uppercase tracking-wider text-amber-300">
          {language === "id" ? "Pengajuan Selanjutnya" : "Proposed Next Action"}
        </div>
        <p className="mt-1 text-[11px] leading-snug text-slate-200">
          {proposalText}
        </p>
      </div>

      {/* Owner Decision Controls: Lakukan & Selesai */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          onClick={onExecute}
          className="cursor-pointer rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
        >
          ✅ {language === "id" ? "Lakukan" : "Execute"}
        </button>
        <button
          onClick={onFinish}
          className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
        >
          ✔ {language === "id" ? "Selesai" : "Done"}
        </button>
      </div>
    </div>
  );
}
