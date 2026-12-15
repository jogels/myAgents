import { createReadStream, statSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";

const RENDERS_DIR = path.join(process.cwd(), "data", "renders");
const SAFE_VIDEO_RE = /^[a-zA-Z0-9._-]+\.(mp4|webm|mov)$/i;

export async function GET(
  req: Request,
  context: { params: Promise<{ filename: string }> },
) {
  try {
    const { filename } = await context.params;
    if (!filename || !SAFE_VIDEO_RE.test(filename)) {
      return NextResponse.json({ ok: false, error: "Invalid filename" }, { status: 400 });
    }

    const fullPath = path.resolve(path.join(RENDERS_DIR, filename));
    if (!fullPath.startsWith(path.resolve(RENDERS_DIR))) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const stat = statSync(fullPath);
    const fileSize = stat.size;
    const { searchParams } = new URL(req.url);
    const forceDownload = searchParams.get("download") === "1";

    const range = req.headers.get("range");
    if (range && !forceDownload) {
      const match = range.match(/bytes=(\d+)-(\d*)/);
      const start = match ? Number(match[1]) : 0;
      const end =
        match && match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;

      if (start >= fileSize || end >= fileSize || start > end) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${fileSize}` },
        });
      }

      const chunkSize = end - start + 1;
      const nodeStream = createReadStream(fullPath, { start, end });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;

      return new NextResponse(webStream, {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunkSize),
          "Content-Type": "video/mp4",
          "Cache-Control": "no-store",
        },
      });
    }

    const nodeStream = createReadStream(fullPath);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;
    const headers: Record<string, string> = {
      "Content-Type": "video/mp4",
      "Content-Length": String(fileSize),
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-store",
    };
    if (forceDownload) {
      headers["Content-Disposition"] = `attachment; filename="${filename}"`;
    }

    return new NextResponse(webStream, { status: 200, headers });
  } catch {
    return NextResponse.json({ ok: false, error: "Render file not found" }, { status: 404 });
  }
}
