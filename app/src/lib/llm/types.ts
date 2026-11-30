export type LlmProviderId =
  | "gemini"
  | "groq"
  | "nvidia"
  | "openrouter"
  | "cerebras"
  | "github"
  | "ollama";

export type LlmToolParameterSchema = {
  type: "object";
  properties: Record<
    string,
    {
      type: "string" | "number" | "boolean" | "array" | "object";
      description?: string;
      enum?: string[];
      items?: { type: "string" | "number" | "boolean" | "object" };
    }
  >;
  required?: string[];
};

export type LlmToolDefinition = {
  name: string;
  description: string;
  parameters: LlmToolParameterSchema;
};

export type LlmToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  thoughtSignature?: string;
};

export type LlmMessage =
  | {
      role: "system";
      content: string;
    }
  | {
      role: "user";
      content: string;
    }
  | {
      role: "assistant";
      content: string;
      toolCalls?: LlmToolCall[];
    }
  | {
      role: "tool";
      toolCallId: string;
      name: string;
      content: string;
    };

export type LlmCompletionResult = {
  text: string;
  toolCalls: LlmToolCall[];
  provider: LlmProviderId;
  providerLabel: string;
  model: string;
  attempts: Array<{
    provider: LlmProviderId;
    model: string;
    ok: boolean;
    error?: string;
  }>;
};

export type ProviderStatusInfo = {
  id: LlmProviderId;
  label: string;
  model: string;
  configured: boolean;
  coolingDown: boolean;
  envVar: string;
};
