import crypto from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  isPostgresConfigured,
  readPgDocument,
  writePgDocument,
} from "@/lib/db/postgres";

const THREADS_API_BASE = "https://graph.threads.net/v1.0";
const DATA_DIR = path.join(process.cwd(), "data");
const SAFETY_LOG_PATH = path.join(DATA_DIR, "threads-safety.json");

export type ThreadsPublishRecord = {
  id: string;
  kind: "post" | "reply";
  permalink?: string;
  textHash: string;
  textPreview: string;
  topicTag?: string;
  publishedAt: string;
};

type ThreadsSafetyStore = {
  version: 1;
  records: ThreadsPublishRecord[];
  updatedAt: string;
};

export type ThreadsSafetyQuota = {
  postsToday: number;
  maxPostsPerDay: number;
  repliesToday: number;
  maxRepliesPerDay: number;
  minPostCooldownMinutes: number;
  nextSafePostAt?: string;
  canPostNow: boolean;
  canReplyNow: boolean;
};

export type ThreadsStatus = {
  configured: boolean;
  connected: boolean;
  userId?: string;
  username?: string;
  name?: string;
  biography?: string;
  error?: string;
  safety: ThreadsSafetyQuota;
};

export type ThreadsPostAnalyticsItem = {
  id: string;
  text: string;
  timestamp?: string;
  permalink?: string;
  mediaType?: string;
  topicTag?: string;
  views: number;
  likes: number;
  replies: number;
  reposts: number;
  quotes: number;
  engagementRatePct: number;
};

export type ThreadsAnalyticsResult = {
  ok: boolean;
  username?: string;
  followersCount?: number;
  accountViews?: number;
  accountLikes?: number;
  accountReplies?: number;
  posts: ThreadsPostAnalyticsItem[];
  algorithmInsights: string[];
  error?: string;
};

function getThreadsToken(): string | undefined {
  return process.env.THREADS_ACCESS_TOKEN?.trim() || undefined;
}

function getMaxPostsPerDay(): number {
  const n = Number(process.env.THREADS_MAX_POSTS_PER_DAY);
  return Number.isFinite(n) && n >= 1 && n <= 20 ? Math.floor(n) : 4;
}

function getMaxRepliesPerDay(): number {
  const n = Number(process.env.THREADS_MAX_REPLIES_PER_DAY);
  return Number.isFinite(n) && n >= 1 && n <= 40 ? Math.floor(n) : 12;
}

function getMinPostCooldownMinutes(): number {
  const n = Number(process.env.THREADS_MIN_COOLDOWN_MINUTES);
  return Number.isFinite(n) && n >= 15 && n <= 720 ? Math.floor(n) : 90;
}

function normalizeTextHash(text: string): string {
  const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
  return crypto.createHash("sha256").update(normalized).digest("hex").slice(0, 16);
}

function getTodayWibDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

async function readSafetyStore(): Promise<ThreadsSafetyStore> {
  if (isPostgresConfigured()) {
    try {
      const pgDoc = await readPgDocument<Partial<ThreadsSafetyStore>>(
        "threads_safety",
      );
      if (pgDoc && Array.isArray(pgDoc.records)) {
        return {
          version: 1,
          records: pgDoc.records,
          updatedAt: pgDoc.updatedAt || new Date().toISOString(),
        };
      }
    } catch {
      // Fallback to local
    }
  }
  try {
    const raw = await fs.readFile(SAFETY_LOG_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<ThreadsSafetyStore>;
    return {
      version: 1,
      records: Array.isArray(parsed.records) ? parsed.records : [],
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return {
      version: 1,
      records: [],
      updatedAt: new Date().toISOString(),
    };
  }
}

async function writeSafetyStore(store: ThreadsSafetyStore): Promise<void> {
  const payload: ThreadsSafetyStore = {
    version: 1,
    records: store.records.slice(-100),
    updatedAt: new Date().toISOString(),
  };
  if (isPostgresConfigured()) {
    await writePgDocument("threads_safety", payload).catch(() => {});
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${SAFETY_LOG_PATH}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(payload, null, 2), "utf-8");
  await fs.rename(tmp, SAFETY_LOG_PATH);
}

export async function getThreadsSafetyQuota(): Promise<ThreadsSafetyQuota> {
  const store = await readSafetyStore();
  const todayKey = getTodayWibDateKey();
  const maxPostsPerDay = getMaxPostsPerDay();
  const maxRepliesPerDay = getMaxRepliesPerDay();
  const minPostCooldownMinutes = getMinPostCooldownMinutes();

  const todayRecords = store.records.filter(
    (r) => getTodayWibDateKey(new Date(r.publishedAt)) === todayKey,
  );
  const postsToday = todayRecords.filter((r) => r.kind === "post").length;
  const repliesToday = todayRecords.filter((r) => r.kind === "reply").length;

  const lastPost = [...store.records].reverse().find((r) => r.kind === "post");
  const lastReply = [...store.records].reverse().find((r) => r.kind === "reply");

  let nextSafePostAt: string | undefined;
  let postCooldownOk = true;
  if (lastPost) {
    const nextMs = Date.parse(lastPost.publishedAt) + minPostCooldownMinutes * 60_000;
    if (Date.now() < nextMs) {
      postCooldownOk = false;
      nextSafePostAt = new Date(nextMs).toISOString();
    }
  }

  let replyCooldownOk = true;
  if (lastReply) {
    const nextMs = Date.parse(lastReply.publishedAt) + 10 * 60_000;
    if (Date.now() < nextMs) {
      replyCooldownOk = false;
    }
  }

  return {
    postsToday,
    maxPostsPerDay,
    repliesToday,
    maxRepliesPerDay,
    minPostCooldownMinutes,
    nextSafePostAt,
    canPostNow: postsToday < maxPostsPerDay && postCooldownOk,
    canReplyNow: repliesToday < maxRepliesPerDay && replyCooldownOk,
  };
}

export async function evaluateThreadsAntiBan(params: {
  text: string;
  kind: "post" | "reply";
}): Promise<{
  allowed: boolean;
  warnings: string[];
  blockReason?: string;
  quota: ThreadsSafetyQuota;
}> {
  const text = params.text.trim();
  const warnings: string[] = [];
  const quota = await getThreadsSafetyQuota();

  if (!text) {
    return { allowed: false, warnings, blockReason: "Teks post kosong.", quota };
  }
  if (text.length > 500) {
    return {
      allowed: false,
      warnings,
      blockReason: `Teks terlalu panjang (${text.length}/500 karakter batas Threads).`,
      quota,
    };
  }

  // Check hashtag & spam hygiene
  const hashtags = text.match(/#\w+/g) ?? [];
  if (hashtags.length > 3) {
    warnings.push(
      `Terdeteksi ${hashtags.length} hashtag. Di Threads, gunakan maksimal 1 topic tag agar tidak dianggap spam oleh algoritma.`,
    );
  }
  if (params.kind === "post" && /https?:\/\//i.test(text)) {
    warnings.push(
      "Ada link eksternal di post utama. Algoritma Threads menurunkan jangkauan link keluar — lebih aman taruh link di komentar pertama.",
    );
  }

  // Check duplicate text across recent 30 records
  const store = await readSafetyStore();
  const hash = normalizeTextHash(text);
  const isDuplicate = store.records.slice(-30).some((r) => r.textHash === hash);
  if (isDuplicate) {
    return {
      allowed: false,
      warnings,
      blockReason:
        "Anti-Ban Guard: Teks identik sudah pernah dipublish sebelumnya. Ubah angle/kalimat agar tidak terdeteksi spam duplikat.",
      quota,
    };
  }

  if (params.kind === "post") {
    if (quota.postsToday >= quota.maxPostsPerDay) {
      return {
        allowed: false,
        warnings,
        blockReason: `Anti-Ban Guard: Batas aman harian (${quota.maxPostsPerDay} post/hari) sudah tercapai. Lanjutkan besok agar akun tetap organik & bebas shadowban.`,
        quota,
      };
    }
    if (!quota.canPostNow && quota.nextSafePostAt) {
      return {
        allowed: false,
        warnings,
        blockReason: `Anti-Ban Guard: Cooldown minimal ${quota.minPostCooldownMinutes} menit antar post masih aktif (aman lagi pada ${quota.nextSafePostAt}).`,
        quota,
      };
    }
  } else {
    if (quota.repliesToday >= quota.maxRepliesPerDay) {
      return {
        allowed: false,
        warnings,
        blockReason: `Anti-Ban Guard: Batas aman harian (${quota.maxRepliesPerDay} reply/hari) sudah tercapai.`,
        quota,
      };
    }
    if (!quota.canReplyNow) {
      return {
        allowed: false,
        warnings,
        blockReason:
          "Anti-Ban Guard: Cooldown minimal 10 menit antar balasan otomatis masih aktif untuk menjaga pola organik.",
        quota,
      };
    }
  }

  return { allowed: true, warnings, quota };
}

async function fetchThreadsProfile(token: string): Promise<{
  ok: boolean;
  userId?: string;
  username?: string;
  name?: string;
  biography?: string;
  error?: string;
}> {
  try {
    const url = `${THREADS_API_BASE}/me?fields=id,username,name,threads_biography&access_token=${encodeURIComponent(
      token,
    )}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    const data = (await res.json()) as {
      id?: string;
      username?: string;
      name?: string;
      threads_biography?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.id) {
      return {
        ok: false,
        error: data.error?.message || `Threads API HTTP ${res.status}`,
      };
    }
    return {
      ok: true,
      userId: data.id,
      username: data.username,
      name: data.name,
      biography: data.threads_biography,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal menghubungi Threads Graph API",
    };
  }
}

export async function getThreadsStatus(): Promise<ThreadsStatus> {
  const token = getThreadsToken();
  const safety = await getThreadsSafetyQuota();

  if (!token) {
    return {
      configured: false,
      connected: false,
      safety,
    };
  }

  const profile = await fetchThreadsProfile(token);
  if (!profile.ok) {
    return {
      configured: true,
      connected: false,
      error: profile.error,
      safety,
    };
  }

  return {
    configured: true,
    connected: true,
    userId: profile.userId,
    username: profile.username,
    name: profile.name,
    biography: profile.biography,
    safety,
  };
}

export async function getThreadsAccountAnalytics(
  limit = 10,
): Promise<ThreadsAnalyticsResult> {
  const token = getThreadsToken();
  if (!token) {
    return {
      ok: false,
      posts: [],
      algorithmInsights: [],
      error:
        "THREADS_ACCESS_TOKEN belum diisi di app/.env.local. Hubungkan Meta Threads Graph API resmi untuk membaca insight asli akun.",
    };
  }

  const profile = await fetchThreadsProfile(token);
  if (!profile.ok || !profile.userId) {
    return {
      ok: false,
      posts: [],
      algorithmInsights: [],
      error: profile.error || "Gagal memverifikasi profil Threads.",
    };
  }

  const userId = process.env.THREADS_USER_ID?.trim() || profile.userId;
  const clampedLimit = Math.min(Math.max(limit, 1), 20);

  try {
    const [postsRes, acctInsightsRes] = await Promise.all([
      fetch(
        `${THREADS_API_BASE}/${encodeURIComponent(
          userId,
        )}/threads?fields=id,media_type,text,timestamp,permalink,topic_tag&limit=${clampedLimit}&access_token=${encodeURIComponent(
          token,
        )}`,
        { signal: AbortSignal.timeout(15000) },
      ),
      fetch(
        `${THREADS_API_BASE}/${encodeURIComponent(
          userId,
        )}/threads_insights?metric=views,likes,replies,reposts,quotes,followers_count&access_token=${encodeURIComponent(
          token,
        )}`,
        { signal: AbortSignal.timeout(15000) },
      ).catch(() => null),
    ]);

    const postsJson = (await postsRes.json()) as {
      data?: Array<{
        id: string;
        text?: string;
        timestamp?: string;
        permalink?: string;
        media_type?: string;
        topic_tag?: string;
      }>;
      error?: { message?: string };
    };

    if (!postsRes.ok) {
      return {
        ok: false,
        username: profile.username,
        posts: [],
        algorithmInsights: [],
        error: postsJson.error?.message || `HTTP ${postsRes.status}`,
      };
    }

    let followersCount: number | undefined;
    let accountViews: number | undefined;
    let accountLikes: number | undefined;
    let accountReplies: number | undefined;

    if (acctInsightsRes && acctInsightsRes.ok) {
      const insJson = (await acctInsightsRes.json()) as {
        data?: Array<{
          name?: string;
          total_value?: { value?: number };
          values?: Array<{ value?: number }>;
        }>;
      };
      for (const metric of insJson.data ?? []) {
        const val =
          metric.total_value?.value ??
          metric.values?.reduce((acc, v) => acc + (Number(v.value) || 0), 0);
        if (metric.name === "followers_count") followersCount = val;
        if (metric.name === "views") accountViews = val;
        if (metric.name === "likes") accountLikes = val;
        if (metric.name === "replies") accountReplies = val;
      }
    }

    const rawPosts = postsJson.data ?? [];
    const posts: ThreadsPostAnalyticsItem[] = await Promise.all(
      rawPosts.map(async (p) => {
        let views = 0;
        let likes = 0;
        let replies = 0;
        let reposts = 0;
        let quotes = 0;

        try {
          const r = await fetch(
            `${THREADS_API_BASE}/${encodeURIComponent(
              p.id,
            )}/insights?metric=views,likes,replies,reposts,quotes&access_token=${encodeURIComponent(
              token,
            )}`,
            { signal: AbortSignal.timeout(10000) },
          );
          if (r.ok) {
            const j = (await r.json()) as {
              data?: Array<{ name?: string; values?: Array<{ value?: number }> }>;
            };
            for (const m of j.data ?? []) {
              const v = Number(m.values?.[0]?.value ?? 0);
              if (m.name === "views") views = v;
              if (m.name === "likes") likes = v;
              if (m.name === "replies") replies = v;
              if (m.name === "reposts") reposts = v;
              if (m.name === "quotes") quotes = v;
            }
          }
        } catch {
          // Keep zeros if post is too new for insights
        }

        const interactions = likes + replies + reposts + quotes;
        const engagementRatePct =
          views > 0 ? Number(((interactions / views) * 100).toFixed(2)) : 0;

        return {
          id: p.id,
          text: p.text || "",
          timestamp: p.timestamp,
          permalink: p.permalink,
          mediaType: p.media_type,
          topicTag: p.topic_tag,
          views,
          likes,
          replies,
          reposts,
          quotes,
          engagementRatePct,
        };
      }),
    );

    // Derive real data-backed algorithm insights from the account's own posts
    const algorithmInsights: string[] = [];
    if (posts.length > 0) {
      const sortedByReplies = [...posts].sort((a, b) => b.replies - a.replies);
      const sortedByViews = [...posts].sort((a, b) => b.views - a.views);
      const avgViews = Math.round(
        posts.reduce((acc, p) => acc + p.views, 0) / posts.length,
      );
      algorithmInsights.push(
        `Rata-rata views ${posts.length} post terakhir: ${avgViews.toLocaleString("id-ID")} views.`,
      );
      if (sortedByViews[0] && sortedByViews[0].views > 0) {
        algorithmInsights.push(
          `Post jangkauan tertinggi (${sortedByViews[0].views.toLocaleString("id-ID")} views, ${sortedByViews[0].replies} balasan): "${sortedByViews[0].text.slice(0, 90)}..."`,
        );
      }
      if (sortedByReplies[0] && sortedByReplies[0].replies > 0) {
        algorithmInsights.push(
          `Post paling memicu diskusi (${sortedByReplies[0].replies} balasan): "${sortedByReplies[0].text.slice(0, 90)}..." — ulangi pola hook interaktif serupa.`,
        );
      }
    } else {
      algorithmInsights.push("Akun terhubung namun belum memiliki riwayat post Threads.");
    }

    return {
      ok: true,
      username: profile.username,
      followersCount,
      accountViews,
      accountLikes,
      accountReplies,
      posts,
      algorithmInsights,
    };
  } catch (err) {
    return {
      ok: false,
      username: profile.username,
      posts: [],
      algorithmInsights: [],
      error: err instanceof Error ? err.message : "Gagal memuat analitik Threads",
    };
  }
}

/**
 * Attempts official Meta Threads Keyword Search API if token has threads_keyword_search scope.
 * Returns null gracefully when scope isn't enabled so caller can fall back to public web search.
 */
export async function searchThreadsOfficialKeyword(params: {
  query: string;
  limit?: number;
}): Promise<
  Array<{
    id: string;
    username?: string;
    text: string;
    permalink?: string;
    timestamp?: string;
  }> | null
> {
  const token = getThreadsToken();
  if (!token) return null;

  try {
    const url = `${THREADS_API_BASE}/keyword_search?q=${encodeURIComponent(
      params.query,
    )}&search_type=TOP&fields=id,text,username,permalink,timestamp&limit=${Math.min(
      Math.max(params.limit ?? 8, 1),
      20,
    )}&access_token=${encodeURIComponent(token)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      data?: Array<{
        id: string;
        username?: string;
        text?: string;
        permalink?: string;
        timestamp?: string;
      }>;
    };
    if (!Array.isArray(data.data) || data.data.length === 0) return null;
    return data.data
      .filter((d) => d.text || d.permalink)
      .map((d) => ({
        id: d.id,
        username: d.username,
        text: d.text || "",
        permalink: d.permalink,
        timestamp: d.timestamp,
      }));
  } catch {
    return null;
  }
}

/**
 * Publishes a post or reply via official Meta Threads Graph API v1.0,
 * strictly gated by the Anti-Ban Safety Guard.
 */
export async function publishThreadsPost(params: {
  text: string;
  topicTag?: string;
  replyToId?: string;
}): Promise<{
  ok: boolean;
  postId?: string;
  permalink?: string;
  warnings: string[];
  quota: ThreadsSafetyQuota;
  error?: string;
}> {
  const kind: "post" | "reply" = params.replyToId ? "reply" : "post";
  const guard = await evaluateThreadsAntiBan({ text: params.text, kind });
  if (!guard.allowed) {
    return {
      ok: false,
      warnings: guard.warnings,
      quota: guard.quota,
      error: guard.blockReason,
    };
  }

  const token = getThreadsToken();
  if (!token) {
    return {
      ok: false,
      warnings: guard.warnings,
      quota: guard.quota,
      error:
        "THREADS_ACCESS_TOKEN belum diisi di app/.env.local. Isi token resmi Meta Threads Graph API agar Nadia bisa publish secara aman & legal.",
    };
  }

  const profile = await fetchThreadsProfile(token);
  if (!profile.ok || !profile.userId) {
    return {
      ok: false,
      warnings: guard.warnings,
      quota: guard.quota,
      error: profile.error || "Gagal memverifikasi akun Threads.",
    };
  }

  const userId = process.env.THREADS_USER_ID?.trim() || profile.userId;

  try {
    // Step 1: Create media container
    const createParams = new URLSearchParams({
      media_type: "TEXT",
      text: params.text.trim(),
      access_token: token,
    });
    if (params.topicTag?.trim()) {
      createParams.set("topic_tag", params.topicTag.trim().replace(/^#/, ""));
    }
    if (params.replyToId?.trim()) {
      createParams.set("reply_to_id", params.replyToId.trim());
    }

    const createRes = await fetch(
      `${THREADS_API_BASE}/${encodeURIComponent(userId)}/threads`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: createParams.toString(),
        signal: AbortSignal.timeout(15000),
      },
    );
    const createData = (await createRes.json()) as {
      id?: string;
      error?: { message?: string };
    };
    if (!createRes.ok || !createData.id) {
      return {
        ok: false,
        warnings: guard.warnings,
        quota: guard.quota,
        error:
          createData.error?.message ||
          `Gagal membuat container Threads (HTTP ${createRes.status})`,
      };
    }

    // Brief official wait so container finishes processing cleanly
    await new Promise((r) => setTimeout(r, 1200));

    // Step 2: Publish container
    const pubParams = new URLSearchParams({
      creation_id: createData.id,
      access_token: token,
    });
    const pubRes = await fetch(
      `${THREADS_API_BASE}/${encodeURIComponent(userId)}/threads_publish`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: pubParams.toString(),
        signal: AbortSignal.timeout(15000),
      },
    );
    const pubData = (await pubRes.json()) as {
      id?: string;
      error?: { message?: string };
    };
    if (!pubRes.ok || !pubData.id) {
      return {
        ok: false,
        warnings: guard.warnings,
        quota: guard.quota,
        error:
          pubData.error?.message ||
          `Gagal mempublikasikan post Threads (HTTP ${pubRes.status})`,
      };
    }

    // Step 3: Fetch real permalink as verifiable proof
    let permalink: string | undefined;
    try {
      const metaRes = await fetch(
        `${THREADS_API_BASE}/${encodeURIComponent(
          pubData.id,
        )}?fields=id,permalink,timestamp&access_token=${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(10000) },
      );
      if (metaRes.ok) {
        const metaJson = (await metaRes.json()) as { permalink?: string };
        permalink = metaJson.permalink;
      }
    } catch {
      // Fallback to profile URL if permalink lookup briefly lags
    }

    if (!permalink && profile.username) {
      permalink = `https://www.threads.net/@${profile.username}`;
    }

    const store = await readSafetyStore();
    store.records.push({
      id: pubData.id,
      kind,
      permalink,
      textHash: normalizeTextHash(params.text),
      textPreview: params.text.trim().slice(0, 100),
      topicTag: params.topicTag?.trim(),
      publishedAt: new Date().toISOString(),
    });
    await writeSafetyStore(store);

    return {
      ok: true,
      postId: pubData.id,
      permalink,
      warnings: guard.warnings,
      quota: await getThreadsSafetyQuota(),
    };
  } catch (err) {
    return {
      ok: false,
      warnings: guard.warnings,
      quota: guard.quota,
      error: err instanceof Error ? err.message : "Gagal publish ke Threads Graph API",
    };
  }
}
