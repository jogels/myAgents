"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { EMPLOYEES, EmployeeId } from "@/lib/officeLayout";
import type {
  ProjectCategory,
  ProjectItem,
  ProjectStatus,
} from "@/lib/store/projectStore";

type ProjectsDropdownProps = {
  projects: ProjectItem[];
  language: "id" | "en";
  onProjectsChange: (projects: ProjectItem[]) => void;
  onDiscussWithHidayati: (project: ProjectItem) => void;
};

const STATUS_ORDER: ProjectStatus[] = [
  "planning",
  "active",
  "paused",
  "completed",
];

const STATUS_STYLE: Record<ProjectStatus, string> = {
  planning: "bg-sky-500/20 text-sky-200 border-sky-400/30",
  active: "bg-emerald-500/20 text-emerald-200 border-emerald-400/35",
  paused: "bg-amber-500/20 text-amber-200 border-amber-400/30",
  completed: "bg-slate-600/40 text-slate-200 border-white/15",
};

const CATEGORY_LABELS: Record<ProjectCategory, { id: string; en: string }> = {
  business: { id: "Bisnis", en: "Business" },
  marketing: { id: "Marketing", en: "Marketing" },
  product: { id: "Produk", en: "Product" },
  research: { id: "Riset", en: "Research" },
  personal: { id: "Pribadi", en: "Personal" },
};

export function ProjectsDropdown({
  projects,
  language,
  onProjectsChange,
  onDiscussWithHidayati,
}: ProjectsDropdownProps) {
  const [open, setOpen] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<ProjectCategory>("business");
  const [targetDate, setTargetDate] = useState("");
  const [milestonesText, setMilestonesText] = useState("");
  const [assignedAgents, setAssignedAgents] = useState<EmployeeId[]>(["assistant"]);
  const [milestoneDrafts, setMilestoneDrafts] = useState<Record<string, string>>({});
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const toggleAgent = (id: EmployeeId) => {
    setAssignedAgents((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((x) => x !== id)
          : prev
        : [...prev, id],
    );
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const milestones = milestonesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          category,
          targetDate: targetDate.trim() || undefined,
          assignedAgents,
          milestones,
        }),
      });
      const data = await res.json();
      if (data?.ok && Array.isArray(data.projects)) {
        onProjectsChange(data.projects as ProjectItem[]);
        setName("");
        setDescription("");
        setTargetDate("");
        setMilestonesText("");
        setAssignedAgents(["assistant"]);
        setShowAddForm(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCycleStatus = async (proj: ProjectItem) => {
    const nextIdx = (STATUS_ORDER.indexOf(proj.status) + 1) % STATUS_ORDER.length;
    const nextStatus = STATUS_ORDER[nextIdx];
    const res = await fetch("/api/projects", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: proj.id, status: nextStatus }),
    });
    const data = await res.json();
    if (data?.ok && Array.isArray(data.projects)) {
      onProjectsChange(data.projects as ProjectItem[]);
    }
  };

  const handleToggleMilestone = async (projId: string, msId: string) => {
    const res = await fetch("/api/projects", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: projId, toggleMilestoneId: msId }),
    });
    const data = await res.json();
    if (data?.ok && Array.isArray(data.projects)) {
      onProjectsChange(data.projects as ProjectItem[]);
    }
  };

  const handleAddMilestone = async (projId: string) => {
    const title = (milestoneDrafts[projId] ?? "").trim();
    if (!title) return;
    const res = await fetch("/api/projects", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: projId, addMilestoneTitle: title }),
    });
    const data = await res.json();
    if (data?.ok && Array.isArray(data.projects)) {
      onProjectsChange(data.projects as ProjectItem[]);
      setMilestoneDrafts((prev) => ({ ...prev, [projId]: "" }));
    }
  };

  const handleDelete = async (projId: string) => {
    const res = await fetch(`/api/projects?id=${encodeURIComponent(projId)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (data?.ok && Array.isArray(data.projects)) {
      onProjectsChange(data.projects as ProjectItem[]);
    }
  };

  return (
    <div className="relative flex items-center" ref={containerRef}>
      <div className="flex items-center overflow-hidden rounded-xl border border-white/15 bg-white/[0.06]">
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            setShowAddForm(false);
          }}
          className={`flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold transition ${
            open
              ? "bg-amber-400/20 text-amber-200"
              : "text-slate-100 hover:bg-white/10"
          }`}
        >
          <span>📁</span>
          <span>{language === "id" ? "Projects" : "Projects"}</span>
          <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200">
            {projects.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setShowAddForm(true);
          }}
          title={language === "id" ? "Tambah Project Baru" : "Add New Project"}
          className="flex h-full cursor-pointer items-center justify-center border-l border-white/15 bg-emerald-500/20 px-2 py-1.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500 hover:text-slate-950"
        >
          +
        </button>
      </div>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 flex w-[min(94vw,430px)] max-h-[520px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0e1524]/98 shadow-2xl backdrop-blur-xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 bg-[#0a0f1a] px-3.5 py-2.5">
            <div>
              <div className="text-xs font-bold text-white">
                📁 {language === "id" ? "Kumpulan Project Saya" : "My Projects"}
              </div>
              <div className="text-[10px] text-slate-400">
                {language === "id"
                  ? "Terhubung otomatis ke Hidayati & tim divisi"
                  : "Synced with Hidayati & specialist divisions"}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              <span className="text-sm leading-none">{showAddForm ? "×" : "+"}</span>
              <span>
                {showAddForm
                  ? language === "id"
                    ? "Tutup"
                    : "Close"
                  : language === "id"
                    ? "Tambah"
                    : "Add"}
              </span>
            </button>
          </div>

          {/* Inline Add Project Form */}
          {showAddForm && (
            <form
              onSubmit={handleCreate}
              className="space-y-2 border-b border-white/10 bg-[#0b1220] p-3 text-xs"
            >
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  language === "id"
                    ? "Nama project (misal: Launching Produk Q4)"
                    : "Project name..."
                }
                className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400/60"
              />
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  language === "id"
                    ? "Tujuan / catatan singkat project..."
                    : "Brief goal or notes..."
                }
                className="w-full resize-none rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400/60"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProjectCategory)}
                  className="rounded-xl border border-white/15 bg-[#0e1524] px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-400/60"
                >
                  {(Object.keys(CATEGORY_LABELS) as ProjectCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {language === "id" ? CATEGORY_LABELS[k].id : CATEGORY_LABELS[k].en}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  placeholder={language === "id" ? "Target (misal: Des 2026)" : "Target date"}
                  className="rounded-xl border border-white/15 bg-white/[0.06] px-2.5 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400/60"
                />
              </div>
              <input
                type="text"
                value={milestonesText}
                onChange={(e) => setMilestonesText(e.target.value)}
                placeholder={
                  language === "id"
                    ? "Milestone awal (pisahkan koma, opsional)"
                    : "Initial milestones (comma-separated)"
                }
                className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400/60"
              />
              <div>
                <div className="mb-1 text-[10px] text-slate-400">
                  {language === "id" ? "Libatkan Avatar:" : "Assign Agents:"}
                </div>
                <div className="flex flex-wrap gap-1">
                  {EMPLOYEES.map((e) => {
                    const active = assignedAgents.includes(e.id);
                    return (
                      <button
                        type="button"
                        key={e.id}
                        onClick={() => toggleAgent(e.id)}
                        className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[10px] transition ${
                          active
                            ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                            : "border-white/10 bg-white/5 text-slate-400 hover:text-white"
                        }`}
                      >
                        {e.icon} {e.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="submit"
                disabled={busy || !name.trim()}
                className="w-full cursor-pointer rounded-xl bg-emerald-500 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {busy
                  ? "Menyimpan..."
                  : language === "id"
                    ? "Simpan Project Baru"
                    : "Save Project"}
              </button>
            </form>
          )}

          {/* Project Cards List */}
          <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
            {projects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-4 text-center text-[11px] text-slate-400">
                {language === "id"
                  ? "Belum ada project. Klik tombol + di atas untuk menambah project pertama kamu!"
                  : "No projects yet. Click + above to create one!"}
              </div>
            ) : (
              projects.map((proj) => (
                <div
                  key={proj.id}
                  className="rounded-xl border border-white/10 bg-white/[0.04] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">
                        {proj.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[9.5px] text-slate-400">
                        <span className="rounded bg-white/10 px-1.5 py-0.5">
                          {language === "id"
                            ? CATEGORY_LABELS[proj.category]?.id ?? proj.category
                            : CATEGORY_LABELS[proj.category]?.en ?? proj.category}
                        </span>
                        {proj.targetDate && (
                          <span className="text-amber-300/90">🎯 {proj.targetDate}</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCycleStatus(proj)}
                      title="Klik untuk ubah status"
                      className={`shrink-0 cursor-pointer rounded-full border px-2 py-0.5 text-[9.5px] font-semibold uppercase ${STATUS_STYLE[proj.status]}`}
                    >
                      {proj.status}
                    </button>
                  </div>

                  {proj.description && (
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                      {proj.description}
                    </p>
                  )}

                  {/* Progress bar */}
                  <div className="mt-2">
                    <div className="mb-1 flex items-center justify-between text-[9.5px] text-slate-400">
                      <span>Progress</span>
                      <span className="font-semibold text-emerald-300">
                        {proj.progress}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all"
                        style={{ width: `${proj.progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Milestones */}
                  {proj.milestones.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {proj.milestones.map((ms) => (
                        <button
                          key={ms.id}
                          type="button"
                          onClick={() => handleToggleMilestone(proj.id, ms.id)}
                          className="flex w-full cursor-pointer items-center gap-1.5 text-left text-[10.5px] text-slate-300 hover:text-white"
                        >
                          <span
                            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px] ${
                              ms.done
                                ? "border-emerald-400 bg-emerald-500 text-slate-950"
                                : "border-white/30 text-transparent"
                            }`}
                          >
                            ✓
                          </span>
                          <span className={ms.done ? "text-slate-500 line-through" : ""}>
                            {ms.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Quick add milestone */}
                  <div className="mt-2 flex items-center gap-1">
                    <input
                      type="text"
                      value={milestoneDrafts[proj.id] ?? ""}
                      onChange={(e) =>
                        setMilestoneDrafts((prev) => ({
                          ...prev,
                          [proj.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleAddMilestone(proj.id);
                        }
                      }}
                      placeholder="+ Tambah milestone..."
                      className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[10px] text-white placeholder-slate-500 outline-none focus:border-emerald-400/50"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddMilestone(proj.id)}
                      className="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/15"
                    >
                      +
                    </button>
                  </div>

                  {/* Footer: Assigned agents + Discuss with Hidayati + Delete */}
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                    <div className="flex items-center gap-1">
                      {proj.assignedAgents.map((aid) => {
                        const emp = EMPLOYEES.find((e) => e.id === aid);
                        if (!emp) return null;
                        return (
                          <span
                            key={aid}
                            title={`${emp.name} (${emp.role})`}
                            className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[10px]"
                          >
                            {emp.icon}
                          </span>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onDiscussWithHidayati(proj);
                        }}
                        className="cursor-pointer rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
                      >
                        💬 Bahas ke Hidayati
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(proj.id)}
                        title="Hapus project"
                        className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-1.5 py-1 text-[10px] text-slate-400 hover:border-rose-400/40 hover:text-rose-300"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
