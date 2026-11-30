import { NextResponse } from "next/server";
import { readMayaStore, TaskStatus, writeMayaStore } from "@/lib/store/mayaStore";

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      taskId?: string;
      status?: TaskStatus;
    };
    if (!body.taskId || !body.status) {
      return NextResponse.json(
        { ok: false, error: "taskId and status are required" },
        { status: 400 },
      );
    }
    const store = await readMayaStore();
    const task = store.tasks.find((t) => t.id === body.taskId);
    if (!task) {
      return NextResponse.json(
        { ok: false, error: "Task not found" },
        { status: 404 },
      );
    }
    task.status = body.status;
    task.updatedAt = new Date().toISOString();
    await writeMayaStore(store);
    return NextResponse.json({ ok: true, store });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update task";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const taskId = searchParams.get("taskId");
    if (!taskId) {
      return NextResponse.json(
        { ok: false, error: "taskId is required" },
        { status: 400 },
      );
    }
    const store = await readMayaStore();
    store.tasks = store.tasks.filter((t) => t.id !== taskId);
    await writeMayaStore(store);
    return NextResponse.json({ ok: true, store });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to delete task";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
