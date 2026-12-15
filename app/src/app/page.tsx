"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import IsometricOffice2D from "@/components/office/IsometricOffice2D";
import {
  ChatMessage,
  OfficeTopBar,
  OwnerBriefingCard,
} from "@/components/office/OfficeHUD";
import type { AllIntegrationsStatus } from "@/lib/integrations/status";
import type { ProviderStatusInfo } from "@/lib/llm/types";
import {
  BriefingMetric,
  CameraPresetId,
  EMPLOYEES,
  EMPLOYEE_MAP,
  EmployeeId,
  StationId,
} from "@/lib/officeLayout";
import type {
  MayaChatMessage,
  MayaMemory,
  MayaPlan,
  MayaReminder,
  MayaStoreData,
  MayaTask,
  TaskStatus,
} from "@/lib/store/mayaStore";
import type { ProjectItem } from "@/lib/store/projectStore";
import type {
  ChannelDailyMatrixItem,
  ContentJob,
  StudioChannel,
} from "@/lib/store/studioStore";
import type {
  SpecialistId,
  SpecialistStats,
  TeamStoreData,
} from "@/lib/store/teamStore";

type EmployeeCommand = { station: StationId; seq: number };
type EmployeeLiveState = { station: StationId; moving: boolean };
type BubbleState = { text: string; seq: number };

function createInitialCommands(): Record<EmployeeId, EmployeeCommand> {
  return Object.fromEntries(
    EMPLOYEES.map((e) => [e.id, { station: "desk" as StationId, seq: 0 }]),
  ) as Record<EmployeeId, EmployeeCommand>;
}

function createInitialStates(): Record<EmployeeId, EmployeeLiveState> {
  return Object.fromEntries(
    EMPLOYEES.map((e) => [e.id, { station: "desk" as StationId, moving: false }]),
  ) as Record<EmployeeId, EmployeeLiveState>;
}

function createInitialGreets(): Record<EmployeeId, number> {
  return Object.fromEntries(EMPLOYEES.map((e) => [e.id, 0])) as Record<EmployeeId, number>;
}

function createInitialBubbles(): Record<EmployeeId, BubbleState> {
  return Object.fromEntries(
    EMPLOYEES.map((e) => [e.id, { text: "", seq: 0 }]),
  ) as Record<EmployeeId, BubbleState>;
}

function createInitialChatHistory(): Record<EmployeeId, ChatMessage[]> {
  return Object.fromEntries(
    EMPLOYEES.map((e) => [
      e.id,
      e.id === "assistant"
        ? [
            {
              id: "maya-loading",
              sender: "agent" as const,
              text: "Halo Boss! Saya Hidayati, Owner Assistant kamu. Sedang memuat rencana, task & tim...",
              time: "09:00",
            },
          ]
        : [
            {
              id: `loading-${e.id}`,
              sender: "agent" as const,
              text: e.updateSummaryId,
              time: "--:--",
            },
          ],
    ]),
  ) as Record<EmployeeId, ChatMessage[]>;
}

function mapStoredMessages(messages: MayaChatMessage[]): ChatMessage[] {
  return messages.map((m) => ({
    id: m.id,
    sender: m.sender,
    text: m.text,
    time: m.time,
    provider: m.provider,
    model: m.model,
    toolEvents: m.toolEvents,
    evidences: m.evidences,
    proposal: m.proposal
      ? {
          id: m.proposal.id,
          actionText: m.proposal.actionText,
          status: m.proposal.status,
          resultSummary: m.proposal.resultSummary,
        }
      : undefined,
  }));
}

function formatNowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function Home() {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<EmployeeId>("assistant");
  const [employeeCommands, setEmployeeCommands] = useState(createInitialCommands);
  const [employeeStates, setEmployeeStates] = useState(createInitialStates);
  const [greetSignals, setGreetSignals] = useState(createInitialGreets);
  const [customBubbles, setCustomBubbles] = useState(createInitialBubbles);
  const [chatHistory, setChatHistory] = useState(createInitialChatHistory);
  const [mayaPlans, setMayaPlans] = useState<MayaPlan[]>([]);
  const [mayaTasks, setMayaTasks] = useState<MayaTask[]>([]);
  const [mayaReminders, setMayaReminders] = useState<MayaReminder[]>([]);
  const [mayaMemories, setMayaMemories] = useState<MayaMemory[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [studioChannels, setStudioChannels] = useState<StudioChannel[]>([]);
  const [studioJobs, setStudioJobs] = useState<ContentJob[]>([]);
  const [studioMatrix, setStudioMatrix] = useState<Record<string, ChannelDailyMatrixItem>>({});
  const [teamStats, setTeamStats] = useState<Partial<Record<SpecialistId, SpecialistStats>>>({});
  const [llmProviders, setLlmProviders] = useState<ProviderStatusInfo[]>([]);
  const [integrations, setIntegrations] = useState<AllIntegrationsStatus | null>(null);
  const [thinkingAgentId, setThinkingAgentId] = useState<EmployeeId | null>(null);
  const [autoRoutine, setAutoRoutine] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>("isometric");
  const [language, setLanguage] = useState<"id" | "en">("id");

  const syncMayaStore = useCallback(
    (
      store: MayaStoreData,
      providers?: ProviderStatusInfo[],
      nextIntegrations?: AllIntegrationsStatus,
    ) => {
      setMayaPlans(store.plans ?? []);
      setMayaTasks(store.tasks ?? []);
      setMayaReminders(store.reminders ?? []);
      setMayaMemories(store.memories ?? []);
      if (providers) setLlmProviders(providers);
      if (nextIntegrations) setIntegrations(nextIntegrations);
      setChatHistory((prev) => ({
        ...prev,
        assistant: mapStoredMessages(store.messages ?? []),
      }));
    },
    [],
  );

  const syncTeamStore = useCallback((teamStore: TeamStoreData) => {
    if (teamStore.stats) {
      setTeamStats(teamStore.stats);
    }
    setChatHistory((prev) => {
      const next = { ...prev };
      (Object.keys(teamStore.chats) as SpecialistId[]).forEach((id) => {
        next[id] = mapStoredMessages(teamStore.chats[id] ?? []);
      });
      return next;
    });
  }, []);

  const refreshTeamAndProjects = useCallback(async () => {
    try {
      const [teamRes, projRes, studioRes] = await Promise.all([
        fetch("/api/agents/team", { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/studio", { cache: "no-store" }),
      ]);
      if (teamRes.ok) {
        const teamData = await teamRes.json();
        if (teamData?.ok && teamData.store) {
          syncTeamStore(teamData.store as TeamStoreData);
        }
      }
      if (projRes.ok) {
        const projData = await projRes.json();
        if (projData?.ok && Array.isArray(projData.projects)) {
          setProjects(projData.projects as ProjectItem[]);
        }
      }
      if (studioRes.ok) {
        const studioData = await studioRes.json();
        if (studioData?.ok) {
          setStudioChannels((studioData.channels ?? []) as StudioChannel[]);
          setStudioJobs((studioData.jobs ?? []) as ContentJob[]);
          setStudioMatrix(
            (studioData.matrix ?? {}) as Record<string, ChannelDailyMatrixItem>,
          );
        }
      }
    } catch {
      // Ignore transient refresh failure
    }
  }, [syncTeamStore]);

  // Hydrate Hidayati, all 6 live Marketing specialists, Projects Hub & Studio on load
  useEffect(() => {
    let active = true;

    Promise.all([
      fetch("/api/agents/maya", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/agents/team", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/projects", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/studio", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([mayaData, teamData, projData, studioData]) => {
        if (!active) return;
        if (mayaData?.ok && mayaData.store) {
          syncMayaStore(
            mayaData.store as MayaStoreData,
            mayaData.providers as ProviderStatusInfo[],
            mayaData.integrations as AllIntegrationsStatus | undefined,
          );
        }
        if (teamData?.ok && teamData.store) {
          syncTeamStore(teamData.store as TeamStoreData);
        }
        if (projData?.ok && Array.isArray(projData.projects)) {
          setProjects(projData.projects as ProjectItem[]);
        }
        if (studioData?.ok) {
          setStudioChannels((studioData.channels ?? []) as StudioChannel[]);
          setStudioJobs((studioData.jobs ?? []) as ContentJob[]);
          setStudioMatrix(
            (studioData.matrix ?? {}) as Record<string, ChannelDailyMatrixItem>,
          );
        }
      })
      .catch(() => {
        // Keep graceful fallback state if server is temporarily restarting
      });

    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("connected") || url.searchParams.has("integration_error")) {
        url.searchParams.delete("connected");
        url.searchParams.delete("integration_error");
        window.history.replaceState({}, "", url.pathname);
      }
    }

    return () => {
      active = false;
    };
  }, [syncMayaStore, syncTeamStore]);

  const sendEmployeeTo = useCallback((empId: EmployeeId, station: StationId) => {
    setEmployeeCommands((prev) => ({
      ...prev,
      [empId]: { station, seq: prev[empId].seq + 1 },
    }));
  }, []);

  const handleCallUpdate = useCallback(
    (empId?: EmployeeId) => {
      const targetId = empId ?? selectedEmployeeId;
      setSelectedEmployeeId(targetId);
      setCameraPreset("owner");
      sendEmployeeTo(targetId, "owner_update");
    },
    [selectedEmployeeId, sendEmployeeTo],
  );

  const handleProposalDecision = useCallback(
    async (empId: EmployeeId, decision: "executed" | "done", messageId?: string) => {
      if (empId === "assistant") {
        try {
          const res = await fetch("/api/agents/maya/decision", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ decision, messageId, language }),
          });
          const data = await res.json();
          if (data?.ok && data.store) {
            syncMayaStore(
              data.store as MayaStoreData,
              data.providers as ProviderStatusInfo[],
              data.integrations as AllIntegrationsStatus | undefined,
            );
            const bubbleText =
              data.replyMessage?.text ||
              (decision === "executed"
                ? "Siap Boss! Langsung saya jalankan."
                : "Baik Boss, pengajuan ditandai selesai.");
            setCustomBubbles((prev) => ({
              ...prev,
              assistant: { text: bubbleText.slice(0, 140), seq: prev.assistant.seq + 1 },
            }));
            sendEmployeeTo("assistant", "desk");
            return;
          }
        } catch {
          // Fall through
        }
      } else {
        try {
          const res = await fetch("/api/agents/team", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              agentId: empId,
              action: "decision",
              decision,
              messageId,
              language,
            }),
          });
          const data = await res.json();
          if (data?.ok && data.store) {
            syncTeamStore(data.store as TeamStoreData);
            const bubbleText = String(data.replyMessage?.text ?? "").slice(0, 140);
            if (bubbleText) {
              setCustomBubbles((prev) => ({
                ...prev,
                [empId]: { text: bubbleText, seq: prev[empId].seq + 1 },
              }));
            }
            sendEmployeeTo(empId, "desk");
            if (empId === "threads") {
              fetch("/api/integrations/status", { cache: "no-store" })
                .then((r) => (r.ok ? r.json() : null))
                .then((intData) => {
                  if (intData?.ok && intData.integrations) {
                    setIntegrations(intData.integrations as AllIntegrationsStatus);
                  }
                })
                .catch(() => {});
            }
            return;
          }
        } catch {
          // Fall through
        }
      }
    },
    [language, sendEmployeeTo, syncMayaStore, syncTeamStore],
  );

  const handleGreet = useCallback(() => {
    setGreetSignals((prev) => ({
      ...prev,
      [selectedEmployeeId]: prev[selectedEmployeeId] + 1,
    }));
  }, [selectedEmployeeId]);

  const handleSendMessage = useCallback(
    async (empId: EmployeeId, text: string) => {
      const nowTime = formatNowTime();
      const emp = EMPLOYEE_MAP[empId];
      const optimisticId = `owner-opt-${Date.now()}`;

      setChatHistory((prev) => ({
        ...prev,
        [empId]: [...(prev[empId] ?? []), { id: optimisticId, sender: "owner", text, time: nowTime }],
      }));
      setThinkingAgentId(empId);
      setCustomBubbles((prev) => ({
        ...prev,
        [empId]: {
          text:
            empId === "assistant"
              ? language === "id"
                ? "Sebentar Boss, sedang saya proses..."
                : "One sec Boss, working on it..."
              : language === "id"
                ? `Siap Boss! ${emp.name} sedang kerjakan...`
                : `On it Boss! ${emp.name} is drafting...`,
          seq: prev[empId].seq + 1,
        },
      }));

      // 1. HIDAYATI (Super Owner Assistant)
      if (empId === "assistant") {
        try {
          const res = await fetch("/api/agents/maya", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: text, language }),
          });
          const data = await res.json();
          if (data?.ok && data.store) {
            syncMayaStore(
              data.store as MayaStoreData,
              data.providers as ProviderStatusInfo[],
              data.integrations as AllIntegrationsStatus | undefined,
            );
            const bubbleLine = String(data.replyMessage?.text ?? "")
              .split("\n")[0]
              .slice(0, 140);
            if (bubbleLine) {
              setCustomBubbles((prev) => ({
                ...prev,
                assistant: { text: bubbleLine, seq: prev.assistant.seq + 1 },
              }));
            }

            // If Hidayati delegated tasks to other avatars or created a project, animate & refresh!
            if (Array.isArray(data.delegatedAgents) && data.delegatedAgents.length > 0) {
              for (const d of data.delegatedAgents as Array<{
                agentId: EmployeeId;
                summary: string;
              }>) {
                sendEmployeeTo(d.agentId, "desk");
                setCustomBubbles((prev) => ({
                  ...prev,
                  [d.agentId]: {
                    text: `Siap Hidayati! ${d.summary.slice(0, 110)}`,
                    seq: (prev[d.agentId]?.seq ?? 0) + 1,
                  },
                }));
              }
            }
            void refreshTeamAndProjects();
          } else {
            throw new Error(data?.error || "Request failed");
          }
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : "Connection error";
          setChatHistory((prev) => ({
            ...prev,
            assistant: [
              ...(prev.assistant ?? []),
              {
                id: `err-${Date.now()}`,
                sender: "agent",
                text: `Maaf Boss, gagal menghubungi server Hidayati (${errMsg}).`,
                time: formatNowTime(),
              },
            ],
          }));
        } finally {
          setThinkingAgentId(null);
        }
        return;
      }

      // 2. LIVE AI EXECUTION FOR ALL 6 MARKETING SPECIALISTS
      try {
        const res = await fetch("/api/agents/team", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            agentId: empId,
            action: "chat",
            message: text,
            language,
          }),
        });
        const data = await res.json();
        if (data?.ok && data.store) {
          syncTeamStore(data.store as TeamStoreData);
          const bubbleLine = String(data.replyMessage?.text ?? "")
            .split("\n")[0]
            .slice(0, 140);
          if (bubbleLine) {
            setCustomBubbles((prev) => ({
              ...prev,
              [empId]: { text: bubbleLine, seq: prev[empId].seq + 1 },
            }));
          }
        } else {
          throw new Error(data?.error || "Specialist error");
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : "Connection error";
        setChatHistory((prev) => ({
          ...prev,
          [empId]: [
            ...(prev[empId] ?? []),
            {
              id: `err-${Date.now()}`,
              sender: "agent",
              text: `Maaf Boss, gagal menghubungi ${emp.name} (${errMsg}).`,
              time: formatNowTime(),
            },
          ],
        }));
      } finally {
        setThinkingAgentId(null);
      }
    },
    [language, refreshTeamAndProjects, sendEmployeeTo, syncMayaStore, syncTeamStore],
  );

  const handleToggleMayaTask = useCallback(
    async (taskId: string, nextStatus: TaskStatus) => {
      try {
        const res = await fetch("/api/agents/maya/tasks", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ taskId, status: nextStatus }),
        });
        const data = await res.json();
        if (data?.ok && data.store) {
          syncMayaStore(data.store as MayaStoreData);
        }
      } catch {
        // Ignore transient failure
      }
    },
    [syncMayaStore],
  );

  const handleEmployeeStateChange = useCallback(
    (info: { id: EmployeeId; station: StationId; moving: boolean }) => {
      setEmployeeStates((prev) => ({
        ...prev,
        [info.id]: { station: info.station, moving: info.moving },
      }));
    },
    [],
  );

  const liveBriefingProps = useMemo(() => {
    if (selectedEmployeeId === "assistant") {
      const openTasks = mayaTasks.filter((t) => t.status !== "done").length;
      const activePlans = mayaPlans.filter((p) => p.status !== "completed").length;
      const activeReminders = mayaReminders.filter((r) => r.status === "scheduled").length;
      const mayaMessages = chatHistory.assistant ?? [];
      const latestPending = [...mayaMessages]
        .reverse()
        .find((m) => m.proposal?.status === "pending");

      const metrics: BriefingMetric[] = [
        {
          labelId: "Project Aktif",
          labelEn: "Projects",
          value: `${projects.length} Project`,
          colorClass: "text-amber-300",
        },
        {
          labelId: "Task Terbuka",
          labelEn: "Open Tasks",
          value: `${openTasks} Task`,
          colorClass: "text-emerald-300",
        },
        {
          labelId: "Pengingat Aktif",
          labelEn: "Reminders",
          value: `${activeReminders} Jadwal`,
          colorClass: "text-sky-300",
        },
        {
          labelId: "Rencana",
          labelEn: "Plans",
          value: `${activePlans} Plan`,
          colorClass: "text-slate-200",
        },
      ];

      return {
        customSummary:
          language === "id"
            ? `Halo Boss! Saat ini ada ${projects.length} project, ${openTasks} task terbuka, dan ${activeReminders} pengingat otomatis aktif.`
            : `Hi Boss! You have ${projects.length} projects, ${openTasks} open tasks, and ${activeReminders} scheduled reminders.`,
        customProposal: latestPending?.proposal?.actionText,
        customMetrics: metrics,
      };
    }

    const specId = selectedEmployeeId as SpecialistId;
    const specMessages = chatHistory[specId] ?? [];
    const latestPending = [...specMessages]
      .reverse()
      .find((m) => m.proposal?.status === "pending");
    const latestAgentMsg = [...specMessages]
      .reverse()
      .find((m) => m.sender === "agent");
    const stat = teamStats[specId] ?? {
      tasksCompleted: 0,
      evidencesCaptured: 0,
      leadsFound: 0,
      postsPublished: 0,
    };

    if (specId === "threads") {
      const tg = integrations?.threads;
      const apiLabel = tg?.connected
        ? `@${tg.username || "aktif"}`
        : tg?.configured
          ? "Token Error"
          : "Belum Aktif";
      const quotaText = tg
        ? `${tg.safety.postsToday}/${tg.safety.maxPostsPerDay} hari ini`
        : `${stat.postsPublished}`;

      const metrics: BriefingMetric[] = [
        {
          labelId: "Post Live (Aman)",
          labelEn: "Live Posts",
          value: quotaText,
          colorClass: "text-emerald-300",
        },
        {
          labelId: "Prospek Ditemukan",
          labelEn: "Leads Found",
          value: `${stat.leadsFound}`,
          colorClass: "text-amber-300",
        },
        {
          labelId: "Bukti Link/Gambar",
          labelEn: "Evidences",
          value: `${stat.evidencesCaptured}`,
          colorClass: "text-sky-300",
        },
        {
          labelId: "Threads API",
          labelEn: "Threads API",
          value: apiLabel,
          colorClass: tg?.connected ? "text-emerald-300" : "text-slate-300",
        },
      ];

      return {
        customSummary: latestAgentMsg?.text.slice(0, 220),
        customProposal: latestPending?.proposal?.actionText,
        customMetrics: metrics,
      };
    }

    const metrics: BriefingMetric[] = [
      {
        labelId: "Task Selesai",
        labelEn: "Tasks Done",
        value: `${stat.tasksCompleted}`,
        colorClass: "text-emerald-300",
      },
      {
        labelId: "Bukti Sumber",
        labelEn: "Evidences",
        value: `${stat.evidencesCaptured}`,
        colorClass: "text-sky-300",
      },
      {
        labelId: "Prospek",
        labelEn: "Leads",
        value: `${stat.leadsFound}`,
        colorClass: "text-amber-300",
      },
      {
        labelId: "Status",
        labelEn: "Status",
        value: stat.tasksCompleted > 0 ? "Aktif" : "Standby",
        colorClass: "text-slate-200",
      },
    ];

    return {
      customSummary: latestAgentMsg?.text.slice(0, 220),
      customProposal: latestPending?.proposal?.actionText,
      customMetrics: metrics,
    };
  }, [
    chatHistory,
    integrations?.threads,
    language,
    mayaPlans,
    mayaReminders,
    mayaTasks,
    projects.length,
    selectedEmployeeId,
    teamStats,
  ]);

  const selectedLive = employeeStates[selectedEmployeeId];
  const showBriefing =
    selectedLive.station === "owner_update" && !selectedLive.moving;

  return (
    <main className="fixed inset-0 flex h-full w-full flex-col overflow-hidden bg-[#0b1019] text-white">
      <OfficeTopBar
        selectedEmployeeId={selectedEmployeeId}
        employeeStates={employeeStates}
        chatHistory={chatHistory}
        thinkingAgentId={thinkingAgentId}
        mayaPlans={mayaPlans}
        mayaTasks={mayaTasks}
        mayaReminders={mayaReminders}
        mayaMemories={mayaMemories}
        projects={projects}
        studioChannels={studioChannels}
        studioJobs={studioJobs}
        studioMatrix={studioMatrix}
        llmProviders={llmProviders}
        integrations={integrations}
        autoRoutine={autoRoutine}
        cameraPreset={cameraPreset}
        language={language}
        onSelectEmployee={setSelectedEmployeeId}
        onCallUpdate={handleCallUpdate}
        onSendMessage={handleSendMessage}
        onProposalDecision={handleProposalDecision}
        onToggleMayaTask={handleToggleMayaTask}
        onProjectsChange={setProjects}
        onStudioChange={(next) => {
          setStudioChannels(next.channels);
          setStudioJobs(next.jobs);
          setStudioMatrix(next.matrix);
        }}
        onIntegrationsUpdated={setIntegrations}
        onToggleAuto={() => setAutoRoutine((v) => !v)}
        onSelectCamera={setCameraPreset}
        onGreet={handleGreet}
        onToggleLanguage={() => setLanguage((l) => (l === "id" ? "en" : "id"))}
      />

      <section className="relative min-h-0 flex-1 w-full overflow-hidden">
        <IsometricOffice2D
          cameraPreset={cameraPreset}
          selectedEmployeeId={selectedEmployeeId}
          employeeCommands={employeeCommands}
          greetSignals={greetSignals}
          customBubbles={customBubbles}
          autoRoutine={autoRoutine}
          language={language}
          onSelectEmployee={setSelectedEmployeeId}
          onFocusRoom={setCameraPreset}
          onEmployeeStateChange={handleEmployeeStateChange}
        />

        {showBriefing && (
          <OwnerBriefingCard
            employeeId={selectedEmployeeId}
            language={language}
            customSummary={liveBriefingProps.customSummary}
            customProposal={liveBriefingProps.customProposal}
            customMetrics={liveBriefingProps.customMetrics}
            onExecute={() => handleProposalDecision(selectedEmployeeId, "executed")}
            onFinish={() => handleProposalDecision(selectedEmployeeId, "done")}
          />
        )}
      </section>
    </main>
  );
}
