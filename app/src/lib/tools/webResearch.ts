import dns from "node:dns";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore
}

export type WebSearchResult = {
  title: string;
  url: string;
  snippet: string;
  source: string;
};

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractRupiahPrices(text: string): string[] {
  const matches = text.match(/Rp\.?\s?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?/gi) ?? [];
  return Array.from(new Set(matches.map((m) => m.replace(/\s+/g, " ").trim()))).slice(
    0,
    20,
  );
}

async function searchWithTavily(
  query: string,
  maxResults: number,
): Promise<WebSearchResult[] | null> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) return null;
  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        max_results: maxResults,
        search_depth: "basic",
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };
    return (data.results ?? []).map((r) => ({
      title: r.title || "",
      url: r.url || "",
      snippet: (r.content || "").slice(0, 320),
      source: "tavily",
    }));
  } catch {
    return null;
  }
}

async function searchWithSerper(
  query: string,
  maxResults: number,
): Promise<WebSearchResult[] | null> {
  const apiKey = process.env.SERPER_API_KEY?.trim();
  if (!apiKey) return null;
  try {
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify({ q: query, gl: "id", hl: "id", num: maxResults }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      organic?: Array<{ title?: string; link?: string; snippet?: string }>;
    };
    return (data.organic ?? []).slice(0, maxResults).map((r) => ({
      title: r.title || "",
      url: r.link || "",
      snippet: (r.snippet || "").slice(0, 320),
      source: "serper",
    }));
  } catch {
    return null;
  }
}

async function searchWithDuckDuckGo(
  query: string,
  maxResults: number,
): Promise<WebSearchResult[]> {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=id-id`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(18000),
    });
    if (!res.ok) return [];
    const html = await res.text();

    const results: WebSearchResult[] = [];
    const linkRegex =
      /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const snippetRegex =
      /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/div>/gi;

    const links: Array<{ href: string; title: string }> = [];
    let m: RegExpExecArray | null;
    while ((m = linkRegex.exec(html)) !== null && links.length < maxResults) {
      let href = m[1];
      const uddg = href.match(/uddg=([^&]+)/);
      if (uddg) {
        try {
          href = decodeURIComponent(uddg[1]);
        } catch {
          // Keep raw
        }
      }
      links.push({ href, title: stripHtml(m[2]) });
    }

    const snippets: string[] = [];
    while ((m = snippetRegex.exec(html)) !== null && snippets.length < maxResults) {
      snippets.push(stripHtml(m[1] || m[2] || ""));
    }

    links.forEach((item, idx) => {
      if (!item.title && !item.href) return;
      results.push({
        title: item.title,
        url: item.href,
        snippet: (snippets[idx] || "").slice(0, 320),
        source: "duckduckgo",
      });
    });

    return results;
  } catch {
    return [];
  }
}

export async function searchWebLive(
  query: string,
  maxResults = 6,
): Promise<{
  ok: boolean;
  query: string;
  provider: string;
  results: WebSearchResult[];
  detectedPrices: string[];
}> {
  const limit = Math.min(Math.max(maxResults, 1), 10);

  const tavily = await searchWithTavily(query, limit);
  if (tavily && tavily.length > 0) {
    const joined = tavily.map((r) => `${r.title} ${r.snippet}`).join(" ");
    return {
      ok: true,
      query,
      provider: "tavily",
      results: tavily,
      detectedPrices: extractRupiahPrices(joined),
    };
  }

  const serper = await searchWithSerper(query, limit);
  if (serper && serper.length > 0) {
    const joined = serper.map((r) => `${r.title} ${r.snippet}`).join(" ");
    return {
      ok: true,
      query,
      provider: "serper",
      results: serper,
      detectedPrices: extractRupiahPrices(joined),
    };
  }

  const ddg = await searchWithDuckDuckGo(query, limit);
  const joined = ddg.map((r) => `${r.title} ${r.snippet}`).join(" ");
  return {
    ok: ddg.length > 0,
    query,
    provider: "duckduckgo",
    results: ddg,
    detectedPrices: extractRupiahPrices(joined),
  };
}

export async function fetchWebpageText(url: string): Promise<{
  ok: boolean;
  url: string;
  title?: string;
  textExcerpt?: string;
  detectedPrices?: string[];
  error?: string;
}> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, url, error: "Only http/https URLs are supported." };
    }

    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(18000),
    });

    if (!res.ok) {
      return { ok: false, url, error: `HTTP ${res.status}` };
    }

    const html = await res.text();
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? stripHtml(titleMatch[1]) : undefined;
    const cleanText = stripHtml(html);

    return {
      ok: true,
      url,
      title,
      textExcerpt: cleanText.slice(0, 3500),
      detectedPrices: extractRupiahPrices(cleanText),
    };
  } catch (err) {
    return {
      ok: false,
      url,
      error: err instanceof Error ? err.message : "Failed to fetch webpage",
    };
  }
}

export async function compareRetailPrices(params: {
  product: string;
  stores?: string[];
}): Promise<{
  ok: boolean;
  product: string;
  comparisons: Array<{
    store: string;
    detectedPrices: string[];
    topResults: WebSearchResult[];
  }>;
}> {
  const stores =
    params.stores && params.stores.length > 0
      ? params.stores.slice(0, 5)
      : ["Astro", "KlikIndomaret", "Alfagift Alfamidi"];

  const comparisons = await Promise.all(
    stores.map(async (store) => {
      const q = `harga "${params.product}" ${store} rupiah`;
      const res = await searchWebLive(q, 4);
      return {
        store,
        detectedPrices: res.detectedPrices,
        topResults: res.results,
      };
    }),
  );

  return {
    ok: true,
    product: params.product,
    comparisons,
  };
}
