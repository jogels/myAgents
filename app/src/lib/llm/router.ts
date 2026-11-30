import dns from "node:dns";
import {
  LlmCompletionResult,
  LlmMessage,
  LlmProviderId,
  LlmToolCall,
  LlmToolDefinition,
  ProviderStatusInfo,
} from "./types";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore
}

type ProviderRuntimeConfig = {
  id: LlmProviderId;
  label: string;
  envVar: string;
  apiKey?: string;
  baseUrl?: string;
  models: string[];
};

const DEFAULT_ORDER: LlmProviderId[] = [
  "gemini",
  "groq",
  "nvidia",
  "openrouter",
  "cerebras",
  "github",
  "ollama",
];

// In-memory cooldown map so rate-limited or 404 providers/models are skipped
const cooldownUntil = new Map<string, number>();

// Cached live Gemini models discovered from GET /v1beta/models
let cachedGeminiModels: { expiresAt: number; models: string[] } | null = null;

function isCoolingDown(key: string): boolean {
  const until = cooldownUntil.get(key);
  if (!until) return false;
  if (Date.now() >= until) {
    cooldownUntil.delete(key);
    return false;
  }
  return true;
}

function setCooldown(key: string, ms: number) {
  cooldownUntil.set(key, Date.now() + ms);
}

function scoreGeminiModel(id: string): number {
  const lower = id.toLowerCase();
  // Exclude specialized / non-general-chat models
  if (
    /embedding|imagen|veo|tts|audio|live|aqa|bison|gecko|robotics|computer-use|image|gemma|deep-research|nano/i.test(
      lower,
    )
  ) {
    return -1;
  }
  if (!lower.startsWith("gemini-")) return -1;

  let score = 0;
  // Extract version number like 3.8, 3.5, 2.5, 2.0
  const verMatch = lower.match(/^gemini-(\d+)(?:\.(\d+))?/);
  if (verMatch) {
    const major = Number(verMatch[1] ?? 0);
    const minor = Number(verMatch[2] ?? 0);
    score += major * 1000 + minor * 100;
  } else if (lower.includes("flash-latest")) {
    score += 2900;
  }

  // Strongly prefer Flash family (generous free tier + fast tool calling)
  if (lower.includes("flash") && !lower.includes("lite")) {
    score += 500;
  } else if (lower.includes("flash-lite")) {
    score += 420;
  } else if (lower.includes("pro")) {
    score += 150;
  }

  // Prefer stable releases over preview/exp/dated snapshots
  if (lower.includes("preview") || lower.includes("exp")) score -= 35;
  if (/-\d{3,4}$/.test(lower)) score -= 20;

  return score;
}

async function discoverGeminiModels(apiKey: string): Promise<string[]> {
  if (cachedGeminiModels && Date.now() < cachedGeminiModels.expiresAt) {
    return cachedGeminiModels.models;
  }

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        apiKey,
      )}&pageSize=100`,
      { signal: AbortSignal.timeout(10000) },
    );
    if (!res.ok) return [];

    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        supportedGenerationMethods?: string[];
      }>;
    };

    const ranked = (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => (m.name ?? "").replace(/^models\//, "").trim())
      .filter(Boolean)
      .map((id) => ({ id, score: scoreGeminiModel(id) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.id);

    const uniqueTop = Array.from(new Set(ranked));
    // Pick best standard Flash + best Flash-Lite (max 2 Gemini attempts per call to avoid long hangs)
    const bestFlash = uniqueTop.find((id) => id.includes("flash") && !id.includes("lite"));
    const bestLite = uniqueTop.find((id) => id.includes("flash-lite"));
    const picked: string[] = [];
    if (bestFlash) picked.push(bestFlash);
    if (bestLite && !picked.includes(bestLite)) picked.push(bestLite);
    for (const id of uniqueTop) {
      if (picked.length >= 2) break;
      if (!picked.includes(id)) picked.push(id);
    }

    if (picked.length > 0) {
      cachedGeminiModels = {
        expiresAt: Date.now() + 30 * 60_000,
        models: picked,
      };
    }
    return picked;
  } catch {
    return [];
  }
}

function parseProviderOrder(): LlmProviderId[] {
  const raw = process.env.LLM_PROVIDER_ORDER?.trim();
  if (!raw) return DEFAULT_ORDER;
  const valid = new Set<LlmProviderId>(DEFAULT_ORDER);
  const parsed = raw
    .split(",")
    .map((s) => s.trim().toLowerCase() as LlmProviderId)
    .filter((s) => valid.has(s));
  for (const fallback of DEFAULT_ORDER) {
    if (!parsed.includes(fallback)) parsed.push(fallback);
  }
  return parsed;
}

function getAllProviderConfigs(): Record<LlmProviderId, ProviderRuntimeConfig> {
  const envGeminiModel = process.env.GEMINI_MODEL?.trim();
  const envGeminiFallback = process.env.GEMINI_FALLBACK_MODEL?.trim();
  const geminiModels: string[] = [];
  if (envGeminiModel && envGeminiModel.toLowerCase() !== "auto") {
    geminiModels.push(envGeminiModel);
  }
  if (
    envGeminiFallback &&
    envGeminiFallback.toLowerCase() !== "auto" &&
    !geminiModels.includes(envGeminiFallback)
  ) {
    geminiModels.push(envGeminiFallback);
  }
  if (geminiModels.length === 0) {
    geminiModels.push("auto");
  }

  return {
    gemini: {
      id: "gemini",
      label: "Google Gemini",
      envVar: "GEMINI_API_KEY",
      apiKey: process.env.GEMINI_API_KEY?.trim(),
      models: geminiModels,
    },
    groq: {
      id: "groq",
      label: "Groq",
      envVar: "GROQ_API_KEY",
      apiKey: process.env.GROQ_API_KEY?.trim(),
      baseUrl: "https://api.groq.com/openai/v1",
      models: [
        process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
        "llama-3.1-8b-instant",
      ],
    },
    nvidia: {
      id: "nvidia",
      label: "NVIDIA NIM",
      envVar: "NVIDIA_API_KEY",
      apiKey: process.env.NVIDIA_API_KEY?.trim(),
      baseUrl:
        process.env.NVIDIA_BASE_URL?.trim() ||
        "https://integrate.api.nvidia.com/v1",
      models: [
        process.env.NVIDIA_MODEL?.trim() || "meta/llama-3.3-70b-instruct",
        process.env.NVIDIA_FALLBACK_MODEL?.trim() || "meta/llama-3.1-70b-instruct",
      ],
    },
    openrouter: {
      id: "openrouter",
      label: "OpenRouter",
      envVar: "OPENROUTER_API_KEY",
      apiKey: process.env.OPENROUTER_API_KEY?.trim(),
      baseUrl: "https://openrouter.ai/api/v1",
      models: [process.env.OPENROUTER_MODEL?.trim() || "openrouter/free"],
    },
    cerebras: {
      id: "cerebras",
      label: "Cerebras",
      envVar: "CEREBRAS_API_KEY",
      apiKey: process.env.CEREBRAS_API_KEY?.trim(),
      baseUrl: "https://api.cerebras.ai/v1",
      models: [process.env.CEREBRAS_MODEL?.trim() || "llama-3.3-70b"],
    },
    github: {
      id: "github",
      label: "GitHub Models",
      envVar: "GITHUB_MODELS_TOKEN",
      apiKey: process.env.GITHUB_MODELS_TOKEN?.trim(),
      baseUrl: "https://models.github.ai/inference",
      models: [process.env.GITHUB_MODELS_MODEL?.trim() || "openai/gpt-4o-mini"],
    },
    ollama: {
      id: "ollama",
      label: "Ollama Local",
      envVar: "OLLAMA_BASE_URL",
      apiKey: process.env.OLLAMA_BASE_URL?.trim() ? "ollama" : undefined,
      baseUrl: process.env.OLLAMA_BASE_URL?.trim()
        ? `${process.env.OLLAMA_BASE_URL.trim().replace(/\/+$/, "")}/v1`
        : undefined,
      models: [process.env.OLLAMA_MODEL?.trim() || "qwen2.5:7b"],
    },
  };
}

export function getProviderStatuses(): ProviderStatusInfo[] {
  const configs = getAllProviderConfigs();
  const order = parseProviderOrder();
  return order.map((id) => {
    const cfg = configs[id];
    const configured = Boolean(cfg.apiKey && (id === "gemini" || cfg.baseUrl));
    const primaryKey = `${id}:${cfg.models[0]}`;
    return {
      id,
      label: cfg.label,
      model: cfg.models[0],
      configured,
      coolingDown: isCoolingDown(primaryKey),
      envVar: cfg.envVar,
    };
  });
}

export function hasAnyConfiguredProvider(): boolean {
  return getProviderStatuses().some((p) => p.configured);
}

// --- GEMINI NATIVE REST ADAPTER ---
async function callGemini(
  apiKey: string,
  model: string,
  messages: LlmMessage[],
  tools: LlmToolDefinition[],
): Promise<{ text: string; toolCalls: LlmToolCall[] }> {
  const systemParts: Array<{ text: string }> = [];
  const contents: Array<{
    role: "user" | "model";
    parts: Array<Record<string, unknown>>;
  }> = [];

  for (const msg of messages) {
    if (msg.role === "system") {
      systemParts.push({ text: msg.content });
    } else if (msg.role === "user") {
      contents.push({ role: "user", parts: [{ text: msg.content }] });
    } else if (msg.role === "assistant") {
      const parts: Array<Record<string, unknown>> = [];
      if (msg.content) parts.push({ text: msg.content });
      if (msg.toolCalls && msg.toolCalls.length > 0) {
        for (const tc of msg.toolCalls) {
          const fcPart: Record<string, unknown> = {
            functionCall: {
              name: tc.name,
              args: tc.arguments,
            },
          };
          if (tc.thoughtSignature) {
            fcPart.thoughtSignature = tc.thoughtSignature;
          }
          parts.push(fcPart);
        }
      }
      if (parts.length > 0) {
        contents.push({ role: "model", parts });
      }
    } else if (msg.role === "tool") {
      let parsedResponse: Record<string, unknown>;
      try {
        const parsed = JSON.parse(msg.content);
        parsedResponse =
          typeof parsed === "object" && parsed !== null
            ? (parsed as Record<string, unknown>)
            : { result: parsed };
      } catch {
        parsedResponse = { result: msg.content };
      }
      // Merge consecutive tool responses into a single user turn for Gemini spec
      const prev = contents[contents.length - 1];
      const part = {
        functionResponse: {
          name: msg.name,
          response: parsedResponse,
        },
      };
      if (prev && prev.role === "user" && prev.parts.every((p) => "functionResponse" in p)) {
        prev.parts.push(part);
      } else {
        contents.push({ role: "user", parts: [part] });
      }
    }
  }

  const isGemini3 = /^gemini-3/i.test(model);
  const generationConfig: Record<string, unknown> = {
    temperature: 0.4,
    maxOutputTokens: 2048,
  };
  if (isGemini3) {
    // Gemini 3.x Flash defaults to heavy internal thinking; use "low" for snappy chat & tool calling
    generationConfig.thinkingConfig = {
      thinkingLevel: "low",
    };
  }

  const body: Record<string, unknown> = {
    contents,
    generationConfig,
  };

  if (systemParts.length > 0) {
    body.systemInstruction = { parts: systemParts };
  }

  if (tools.length > 0) {
    body.tools = [
      {
        functionDeclarations: tools.map((t) => ({
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        })),
      },
    ];
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(55000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw Object.assign(
      new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 260)}`),
      { status: res.status },
    );
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          thought?: boolean;
          thoughtSignature?: string;
          functionCall?: { name: string; args?: Record<string, unknown> };
        }>;
      };
    }>;
  };

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const textChunks: string[] = [];
  const toolCalls: LlmToolCall[] = [];

  parts.forEach((part, idx) => {
    if (part.text && !part.thought) textChunks.push(part.text);
    if (part.functionCall?.name) {
      toolCalls.push({
        id: `gemini-tc-${Date.now()}-${idx}`,
        name: part.functionCall.name,
        arguments: part.functionCall.args ?? {},
        thoughtSignature: part.thoughtSignature,
      });
    }
  });

  return {
    text: textChunks.join("\n").trim(),
    toolCalls,
  };
}

// --- OPENAI-COMPATIBLE ADAPTER (Groq, OpenRouter, Cerebras, GitHub Models, Ollama) ---
async function callOpenAiCompatible(
  cfg: ProviderRuntimeConfig,
  model: string,
  messages: LlmMessage[],
  tools: LlmToolDefinition[],
): Promise<{ text: string; toolCalls: LlmToolCall[] }> {
  const formattedMessages = messages.map((msg) => {
    if (msg.role === "assistant" && msg.toolCalls && msg.toolCalls.length > 0) {
      return {
        role: "assistant",
        content: msg.content || null,
        tool_calls: msg.toolCalls.map((tc) => ({
          id: tc.id,
          type: "function",
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.arguments ?? {}),
          },
        })),
      };
    }
    if (msg.role === "tool") {
      return {
        role: "tool",
        tool_call_id: msg.toolCallId,
        name: msg.name,
        content: msg.content,
      };
    }
    return {
      role: msg.role,
      content: msg.content,
    };
  });

  const payload: Record<string, unknown> = {
    model,
    messages: formattedMessages,
    temperature: 0.4,
    max_tokens: 1200,
  };

  if (tools.length > 0) {
    payload.tools = tools.map((t) => ({
      type: "function",
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));
    payload.tool_choice = "auto";
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${cfg.apiKey}`,
  };

  if (cfg.id === "openrouter") {
    headers["HTTP-Referer"] = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    headers["X-Title"] = "MyAgents HQ";
  }

  const endpoint = `${cfg.baseUrl?.replace(/\/+$/, "")}/chat/completions`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw Object.assign(
      new Error(`${cfg.label} HTTP ${res.status}: ${errText.slice(0, 260)}`),
      { status: res.status },
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{
          id?: string;
          function?: { name?: string; arguments?: string };
        }>;
      };
    }>;
  };

  const message = data.choices?.[0]?.message;
  const text = (message?.content ?? "").trim();
  const toolCalls: LlmToolCall[] = [];

  if (message?.tool_calls) {
    message.tool_calls.forEach((tc, idx) => {
      if (!tc.function?.name) return;
      let parsedArgs: Record<string, unknown> = {};
      if (tc.function.arguments) {
        try {
          const parsed = JSON.parse(tc.function.arguments);
          if (typeof parsed === "object" && parsed !== null) {
            parsedArgs = parsed as Record<string, unknown>;
          }
        } catch {
          parsedArgs = {};
        }
      }
      toolCalls.push({
        id: tc.id || `${cfg.id}-tc-${Date.now()}-${idx}`,
        name: tc.function.name,
        arguments: parsedArgs,
      });
    });
  }

  return { text, toolCalls };
}

/**
 * Unified Multi-LLM Free Router with automatic failover.
 * Tries every configured provider & model in priority order, skipping temporarily rate-limited entries.
 */
export async function completeWithFreeRouter(params: {
  messages: LlmMessage[];
  tools?: LlmToolDefinition[];
  preferredProvider?: LlmProviderId;
}): Promise<LlmCompletionResult> {
  const { messages, tools = [], preferredProvider } = params;
  const configs = getAllProviderConfigs();
  const order = parseProviderOrder();

  if (preferredProvider && order.includes(preferredProvider)) {
    const idx = order.indexOf(preferredProvider);
    order.splice(idx, 1);
    order.unshift(preferredProvider);
  }

  const candidates: Array<{ cfg: ProviderRuntimeConfig; model: string }> = [];
  for (const id of order) {
    const cfg = configs[id];
    const configured = Boolean(cfg.apiKey && (id === "gemini" || cfg.baseUrl));
    if (!configured) continue;

    if (id === "gemini" && cfg.apiKey) {
      // Discover live authorized Gemini Flash models so deprecated env IDs auto-heal
      const discovered = await discoverGeminiModels(cfg.apiKey);
      const merged: string[] = [];
      for (const m of cfg.models) {
        if (m && m !== "auto" && (discovered.length === 0 || discovered.includes(m))) {
          merged.push(m);
        }
      }
      for (const m of discovered) {
        if (!merged.includes(m)) merged.push(m);
      }
      if (merged.length === 0) {
        merged.push("gemini-flash-latest", "gemini-2.5-flash");
      }
      for (const model of merged) {
        candidates.push({ cfg, model });
      }
      continue;
    }

    for (const model of cfg.models) {
      if (model) candidates.push({ cfg, model });
    }
  }

  if (candidates.length === 0) {
    throw new Error("NO_LLM_PROVIDER_CONFIGURED");
  }

  // Try non-cooling-down candidates first, then cooling-down ones as last resort
  const activeCandidates = candidates.filter(
    (c) => !isCoolingDown(`${c.cfg.id}:${c.model}`),
  );
  const orderedQueue =
    activeCandidates.length > 0
      ? [...activeCandidates, ...candidates.filter((c) => isCoolingDown(`${c.cfg.id}:${c.model}`))]
      : candidates;

  const attempts: LlmCompletionResult["attempts"] = [];

  for (const { cfg, model } of orderedQueue) {
    const key = `${cfg.id}:${model}`;
    try {
      const result =
        cfg.id === "gemini"
          ? await callGemini(cfg.apiKey!, model, messages, tools)
          : await callOpenAiCompatible(cfg, model, messages, tools);

      attempts.push({ provider: cfg.id, model, ok: true });
      return {
        text: result.text,
        toolCalls: result.toolCalls,
        provider: cfg.id,
        providerLabel: cfg.label,
        model,
        attempts,
      };
    } catch (err) {
      const errorObj = err as Error & { status?: number };
      const msg = errorObj?.message || "Unknown LLM error";
      attempts.push({ provider: cfg.id, model, ok: false, error: msg });

      // Put rate-limited / quota-exhausted / 404-deprecated models in cooldown
      if (errorObj?.status === 404) {
        setCooldown(key, 30 * 60_000);
      } else if (errorObj?.status === 429 || errorObj?.status === 402) {
        setCooldown(key, 60_000);
      } else if (errorObj?.status === 401 || errorObj?.status === 403) {
        setCooldown(key, 300_000);
      }
    }
  }

  // Final graceful retry without tools ONLY when a provider rejected the tool schema (not timeouts/rate limits)
  const hadSchemaError = attempts.some(
    (a) =>
      !a.ok &&
      a.error &&
      /HTTP 400|tool|function/i.test(a.error) &&
      !/timeout|aborted/i.test(a.error),
  );
  if (tools.length > 0 && hadSchemaError) {
    for (const { cfg, model } of orderedQueue.slice(0, 2)) {
      try {
        const result =
          cfg.id === "gemini"
            ? await callGemini(cfg.apiKey!, model, messages, [])
            : await callOpenAiCompatible(cfg, model, messages, []);
        attempts.push({ provider: cfg.id, model: `${model} (no-tools)`, ok: true });
        return {
          text: result.text,
          toolCalls: [],
          provider: cfg.id,
          providerLabel: cfg.label,
          model,
          attempts,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        attempts.push({
          provider: cfg.id,
          model: `${model} (no-tools)`,
          ok: false,
          error: msg,
        });
      }
    }
  }

  const summary = attempts
    .map((a) => `${a.provider}/${a.model}: ${a.error ?? "failed"}`)
    .join(" | ");
  throw new Error(`ALL_LLM_PROVIDERS_FAILED: ${summary}`);
}
