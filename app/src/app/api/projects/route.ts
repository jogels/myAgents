import { NextResponse } from "next/server";
import type { EmployeeId } from "@/lib/officeLayout";
import {
  makeProjectId,
  ProjectCategory,
  ProjectItem,
  ProjectStatus,
  readProjectStore,
  writeProjectStore,
} from "@/lib/store/projectStore";

export async function GET() {
  const store = await readProjectStore();
  return NextResponse.json({ ok: true, projects: store.projects });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      name?: string;
      description?: string;
      category?: ProjectCategory;
      status?: ProjectStatus;
      targetDate?: string;
      assignedAgents?: EmployeeId[];
      milestones?: string[];
    };

    const name = (body.name ?? "").trim();
    if (!name) {
      return NextResponse.json(
        { ok: false, error: "Nama project wajib diisi." },
        { status: 400 },
      );
    }

    const store = await readProjectStore();
    const nowIso = new Date().toISOString();
    const milestones = (body.milestones ?? [])
      .map((t) => t.trim())
      .filter(Boolean)
      .map((title, idx) => ({
        id: `ms-${Date.now()}-${idx}`,
        title,
        done: false,
      }));

    const item: ProjectItem = {
      id: makeProjectId(),
      name,
      description: (body.description ?? "").trim(),
      category: body.category ?? "business",
      status: body.status ?? "active",
      progress: 0,
      targetDate: body.targetDate?.trim() || undefined,
      assignedAgents:
        body.assignedAgents && body.assignedAgents.length > 0
          ? body.assignedAgents
          : ["assistant"],
      milestones,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    store.projects.unshift(item);
    await writeProjectStore(store);
    return NextResponse.json({ ok: true, project: item, projects: store.projects });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to create project" },
      { status: 500 },
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      id?: string;
      name?: string;
      description?: string;
      status?: ProjectStatus;
      progress?: number;
      targetDate?: string;
      assignedAgents?: EmployeeId[];
      toggleMilestoneId?: string;
      addMilestoneTitle?: string;
    };

    if (!body.id) {
      return NextResponse.json({ ok: false, error: "id required" }, { status: 400 });
    }

    const store = await readProjectStore();
    const proj = store.projects.find((p) => p.id === body.id);
    if (!proj) {
      return NextResponse.json({ ok: false, error: "Project not found" }, { status: 404 });
    }

    if (body.name !== undefined) proj.name = body.name.trim() || proj.name;
    if (body.description !== undefined) proj.description = body.description.trim();
    if (body.status) proj.status = body.status;
    if (body.targetDate !== undefined) proj.targetDate = body.targetDate.trim() || undefined;
    if (body.assignedAgents) proj.assignedAgents = body.assignedAgents;

    if (body.addMilestoneTitle?.trim()) {
      proj.milestones.push({
        id: `ms-${Date.now()}`,
        title: body.addMilestoneTitle.trim(),
        done: false,
      });
    }

    if (body.toggleMilestoneId) {
      const ms = proj.milestones.find((m) => m.id === body.toggleMilestoneId);
      if (ms) ms.done = !ms.done;
    }

    if (proj.milestones.length > 0 && (body.toggleMilestoneId || body.addMilestoneTitle)) {
      const doneCount = proj.milestones.filter((m) => m.done).length;
      proj.progress = Math.round((doneCount / proj.milestones.length) * 100);
      if (proj.progress === 100) proj.status = "completed";
    } else if (typeof body.progress === "number") {
      proj.progress = Math.min(100, Math.max(0, Math.round(body.progress)));
    }

    proj.updatedAt = new Date().toISOString();
    await writeProjectStore(store);
    return NextResponse.json({ ok: true, project: proj, projects: store.projects });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to update project" },
      { status: 500 },
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ ok: false, error: "id required" }, { status: 400 });
    }
    const store = await readProjectStore();
    store.projects = store.projects.filter((p) => p.id !== id);
    await writeProjectStore(store);
    return NextResponse.json({ ok: true, projects: store.projects });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to delete project" },
      { status: 500 },
    );
  }
}
