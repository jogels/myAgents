import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

const EVIDENCE_DIR = path.join(process.cwd(), "data", "evidence");
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp)$/i;

const MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> },
) {
  try {
    const { filename } = await context.params;
    if (!filename || !SAFE_FILENAME_RE.test(filename)) {
      return NextResponse.json({ ok: false, error: "Invalid filename" }, { status: 400 });
    }

    const fullPath = path.join(EVIDENCE_DIR, filename);
    const resolved = path.resolve(fullPath);
    if (!resolved.startsWith(path.resolve(EVIDENCE_DIR))) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const data = await fs.readFile(resolved);
    const ext = path.extname(filename).toLowerCase();
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": MIME_MAP[ext] || "image/png",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Evidence not found" }, { status: 404 });
  }
}
