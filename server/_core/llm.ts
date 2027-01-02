import { ENV, isAiConfigured } from "./env.js";

export type Role = "system" | "user" | "assistant" | "tool" | "function";

export type TextContent = {
  type: "text";
  text: string;
};

export type ImageContent = {
  type: "image_url";
  image_url: {
    url: string;
    detail?: "auto" | "low" | "high";
  };
};

export type FileContent = {
  type: "file_url";
  file_url: {
    url: string;
    mime_type?: "audio/mpeg" | "audio/wav" | "application/pdf" | "audio/mp4" | "video/mp4" ;
  };
};

export type MessageContent = string | TextContent | ImageContent | FileContent;

export type Message = {
  role: Role;
  content: MessageContent | MessageContent[];
  name?: string;
  tool_call_id?: string;
};

export type Tool = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
};

export type ToolChoicePrimitive = "none" | "auto" | "required";
export type ToolChoiceByName = { name: string };
export type ToolChoiceExplicit = {
  type: "function";
  function: {
    name: string;
  };
};

export type ToolChoice =
  | ToolChoicePrimitive
  | ToolChoiceByName
  | ToolChoiceExplicit;

export type InvokeParams = {
  messages: Message[];
  tools?: Tool[];
  toolChoice?: ToolChoice;
  tool_choice?: ToolChoice;
  maxTokens?: number;
  max_tokens?: number;
  outputSchema?: OutputSchema;
  output_schema?: OutputSchema;
  responseFormat?: ResponseFormat;
  response_format?: ResponseFormat;
};

export type ToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

export type InvokeResult = {
  id: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: Role;
      content: string | Array<TextContent | ImageContent | FileContent>;
      tool_calls?: ToolCall[];
    };
    finish_reason: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
};

export type JsonSchema = {
  name: string;
  schema: Record<string, unknown>;
  strict?: boolean;
};

export type OutputSchema = JsonSchema;

export type ResponseFormat =
  | { type: "text" }
  | { type: "json_object" }
  | { type: "json_schema"; json_schema: JsonSchema };

const ensureArray = (
  value: MessageContent | MessageContent[]
): MessageContent[] => (Array.isArray(value) ? value : [value]);

const normalizeContentPart = (
  part: MessageContent
): TextContent | ImageContent | FileContent => {
  if (typeof part === "string") {
    return { type: "text", text: part };
  }

  if (part.type === "text") {
    return part;
  }

  if (part.type === "image_url") {
    return part;
  }

  if (part.type === "file_url") {
    return part;
  }

  throw new Error("Unsupported message content part");
};

const normalizeMessage = (message: Message) => {
  const { role, name, tool_call_id } = message;

  if (role === "tool" || role === "function") {
    const content = ensureArray(message.content)
      .map(part => (typeof part === "string" ? part : JSON.stringify(part)))
      .join("\n");

    return {
      role,
      name,
      tool_call_id,
      content,
    };
  }

  const contentParts = ensureArray(message.content).map(normalizeContentPart);

  // If there's only text content, collapse to a single string for compatibility
  if (contentParts.length === 1 && contentParts[0].type === "text") {
    return {
      role,
      name,
      content: contentParts[0].text,
    };
  }

  return {
    role,
    name,
    content: contentParts,
  };
};

const normalizeToolChoice = (
  toolChoice: ToolChoice | undefined,
  tools: Tool[] | undefined
): "none" | "auto" | ToolChoiceExplicit | undefined => {
  if (!toolChoice) return undefined;

  if (toolChoice === "none" || toolChoice === "auto") {
    return toolChoice;
  }

  if (toolChoice === "required") {
    if (!tools || tools.length === 0) {
      throw new Error(
        "tool_choice 'required' was provided but no tools were configured"
      );
    }

    if (tools.length > 1) {
      throw new Error(
        "tool_choice 'required' needs a single tool or specify the tool name explicitly"
      );
    }

    return {
      type: "function",
      function: { name: tools[0].function.name },
    };
  }

  if ("name" in toolChoice) {
    return {
      type: "function",
      function: { name: toolChoice.name },
    };
  }

  return toolChoice;
};

export type ProviderId = "openai" | "gemini" | "groq" | "huggingface";

type AiProvider = {
  id: ProviderId | "forge";
  url: string;
  apiKey: string;
  model: string;
  name: string;
};

/**
 * Every first-class provider FIDARAR AI can use, with the model it would
 * run. `configured` only says whether a key exists on the server — the
 * key itself never leaves this module.
 */
const PROVIDER_CATALOG: Array<{
  id: ProviderId;
  name: string;
  url: string;
  apiKey: () => string;
  model: () => string;
}> = [
  {
    id: "openai",
    name: "OpenAI",
    url: "https://api.openai.com/v1/chat/completions",
    apiKey: () => ENV.openAiApiKey,
    model: () => ENV.aiModel || "gpt-4o-mini",
  },
  {
    id: "gemini",
    name: "Google Gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    apiKey: () => ENV.geminiApiKey,
    model: () => ENV.aiModel || "gemini-3.5-flash-lite",
  },
  {
    id: "groq",
    name: "Groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    apiKey: () => ENV.groqApiKey,
    model: () => ENV.aiModel || "llama-3.3-70b-versatile",
  },
  {
    id: "huggingface",
    name: "Hugging Face",
    url: "https://router.huggingface.co/v1/chat/completions",
    apiKey: () =>
      ENV.huggingFaceToken,
    model: () =>
      ENV.huggingFaceModel || "meta-llama/Llama-3.3-70B-Instruct:cheapest",
  },
];

/**
 * Last known outcome per provider, remembered in memory from real calls
 * (chat, multi-AI, agent, website builder). Status pages read this
 * instead of spending a paid call on every view. On serverless this is
 * per-instance and resets on cold start — "unknown" is reported then,
 * never a guessed "live".
 */
const providerOutcomes = new Map<
  string,
  { lastSuccessAt: string | null; lastFailureAt: string | null }
>();

function recordProviderOutcome(id: string, ok: boolean) {
  const prev = providerOutcomes.get(id) ?? {
    lastSuccessAt: null,
    lastFailureAt: null,
  };
  const now = new Date().toISOString();
  providerOutcomes.set(
    id,
    ok
      ? { ...prev, lastSuccessAt: now }
      : { ...prev, lastFailureAt: now }
  );
}

export type ProviderStatus = {
  id: ProviderId;
  name: string;
  model: string;
  configured: boolean;
  /** not-configured: no key. unknown: key set, no call yet this instance.
   *  live: last real call succeeded. error: last real call failed. */
  state: "not-configured" | "unknown" | "live" | "error";
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
};

export function getProviderStatuses(): ProviderStatus[] {
  return PROVIDER_CATALOG.map(entry => {
    const configured = entry.apiKey().length > 0;
    const outcome = providerOutcomes.get(entry.id);
    const lastSuccessAt = outcome?.lastSuccessAt ?? null;
    const lastFailureAt = outcome?.lastFailureAt ?? null;
    let state: ProviderStatus["state"] = "not-configured";
    if (configured) {
      if (!lastSuccessAt && !lastFailureAt) state = "unknown";
      else if (
        lastSuccessAt &&
        (!lastFailureAt || lastSuccessAt >= lastFailureAt)
      )
        state = "live";
      else state = "error";
    }
    return {
      id: entry.id,
      name: entry.name,
      model: entry.model(),
      configured,
      state,
      lastSuccessAt,
      lastFailureAt,
    };
  });
}

function providerById(id: ProviderId): AiProvider | null {
  const entry = PROVIDER_CATALOG.find(item => item.id === id);
  if (!entry || !entry.apiKey()) return null;
  return {
    id: entry.id,
    url: entry.url,
    apiKey: entry.apiKey(),
    model: entry.model(),
    name: entry.name,
  };
}

/**
 * Pick a live AI provider from env keys, in order:
 * OpenAI -> Google Gemini -> Groq -> Hugging Face Inference Providers
 * (OpenAI-compatible router) -> legacy Forge proxy.
 * Returns null when no key is configured (demo mode).
 */
const resolveProvider = (): AiProvider | null => {
  for (const entry of PROVIDER_CATALOG) {
    const provider = providerById(entry.id);
    if (provider) return provider;
  }
  if (ENV.forgeApiKey) {
    const base = (ENV.forgeApiUrl || "https://forge.manus.im").replace(/\/$/, "");
    return {
      id: "forge",
      url: `${base}/v1/chat/completions`,
      apiKey: ENV.forgeApiKey,
      model: ENV.aiModel || "gemini-2.5-flash",
      name: "Forge",
    };
  }
  return null;
};

export { isAiConfigured };

/**
 * Clearly-labelled local demo reply, used only when no AI key is set.
 * It never pretends to be a real AI answer.
 */
export function demoReply(userText: string): string {
  const isBangla = /[\u0980-\u09FF]/.test(userText);
  if (isBangla) {
    return [
      "**Demo mode** — এখনো কোনো AI key বসানো হয়নি, তাই এটা আসল AI উত্তর নয়।",
      "",
      `তুমি লিখেছ: "${userText.slice(0, 200)}"`,
      "",
      "আসল FIDARAR AI চালু করতে server-এ `OPENAI_API_KEY`, `GOOGLE_GEMINI_API_KEY` অথবা `HF_TOKEN` বসালেই হবে — code বদলাতে হবে না।",
    ].join("\n");
  }
  return [
    "**Demo mode** — no AI key is configured yet, so this is not a real AI answer.",
    "",
    `You wrote: "${userText.slice(0, 200)}"`,
    "",
    "To turn on live FIDARAR AI, set `OPENAI_API_KEY`, `GOOGLE_GEMINI_API_KEY` or `HF_TOKEN` on the server — no code change needed.",
  ].join("\n");
}

const normalizeResponseFormat = ({
  responseFormat,
  response_format,
  outputSchema,
  output_schema,
}: {
  responseFormat?: ResponseFormat;
  response_format?: ResponseFormat;
  outputSchema?: OutputSchema;
  output_schema?: OutputSchema;
}):
  | { type: "json_schema"; json_schema: JsonSchema }
  | { type: "text" }
  | { type: "json_object" }
  | undefined => {
  const explicitFormat = responseFormat || response_format;
  if (explicitFormat) {
    if (
      explicitFormat.type === "json_schema" &&
      !explicitFormat.json_schema?.schema
    ) {
      throw new Error(
        "responseFormat json_schema requires a defined schema object"
      );
    }
    return explicitFormat;
  }

  const schema = outputSchema || output_schema;
  if (!schema) return undefined;

  if (!schema.name || !schema.schema) {
    throw new Error("outputSchema requires both name and schema");
  }

  return {
    type: "json_schema",
    json_schema: {
      name: schema.name,
      schema: schema.schema,
      ...(typeof schema.strict === "boolean" ? { strict: schema.strict } : {}),
    },
  };
};

export async function invokeLLM(params: InvokeParams): Promise<InvokeResult> {
  const provider = resolveProvider();
  if (!provider) {
    throw new Error("AI is not configured yet");
  }
  return invokeWithProvider(provider, params);
}

/**
 * Call one specific configured provider (multi-AI comparison). Throws a
 * user-safe error when that provider has no key or the call fails.
 */
export async function invokeLLMWithProvider(
  id: ProviderId,
  params: InvokeParams
): Promise<InvokeResult> {
  const provider = providerById(id);
  if (!provider) {
    throw new Error("AI provider is not configured");
  }
  return invokeWithProvider(provider, params);
}

async function invokeWithProvider(
  provider: AiProvider,
  params: InvokeParams
): Promise<InvokeResult> {

  const {
    messages,
    tools,
    toolChoice,
    tool_choice,
    outputSchema,
    output_schema,
    responseFormat,
    response_format,
  } = params;

  const payload: Record<string, unknown> = {
    model: provider.model,
    messages: messages.map(normalizeMessage),
  };

  if (tools && tools.length > 0) {
    payload.tools = tools;
  }

  const normalizedToolChoice = normalizeToolChoice(
    toolChoice || tool_choice,
    tools
  );
  if (normalizedToolChoice) {
    payload.tool_choice = normalizedToolChoice;
  }

  // Cost guard: cap default answer length so plan pricing stays profitable.
  payload.max_tokens = params.maxTokens ?? params.max_tokens ?? 2048;

  const normalizedResponseFormat = normalizeResponseFormat({
    responseFormat,
    response_format,
    outputSchema,
    output_schema,
  });

  if (normalizedResponseFormat) {
    payload.response_format = normalizedResponseFormat;
  }

  const response = await fetch(provider.url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    // Log the provider detail server-side only; never show it to users.
    const errorText = await response.text().catch(() => "");
    console.error(
      `[AI] ${provider.name} request failed: ${response.status} ${errorText.slice(0, 500)}`
    );
    recordProviderOutcome(provider.id, false);
    throw new Error("The AI service could not answer right now. Please try again.");
  }

  recordProviderOutcome(provider.id, true);
  return (await response.json()) as InvokeResult;
}

/**
 * Streaming variant of invokeLLM: yields text deltas as the provider
 * produces them (OpenAI-compatible SSE). Same provider order and the
 * same 2048 max_tokens cost guard. Throws a user-safe error message;
 * provider detail stays in server logs.
 */
export async function* streamLLM(
  params: InvokeParams,
  signal?: AbortSignal
): AsyncGenerator<string> {
  const provider = resolveProvider();
  if (!provider) {
    throw new Error("AI is not configured yet");
  }
  const payload: Record<string, unknown> = {
    model: provider.model,
    messages: params.messages.map(normalizeMessage),
    stream: true,
    // Cost guard: cap default answer length so plan pricing stays profitable.
    max_tokens: params.maxTokens ?? params.max_tokens ?? 2048,
  };
  const response = await fetch(provider.url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify(payload),
    signal,
  });
  if (!response.ok || !response.body) {
    const errorText = await response.text().catch(() => "");
    console.error(
      `[AI] ${provider.name} stream failed: ${response.status} ${errorText.slice(0, 500)}`
    );
    recordProviderOutcome(provider.id, false);
    throw new Error("The AI service could not answer right now. Please try again.");
  }
  recordProviderOutcome(provider.id, true);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (data === "[DONE]") return;
      try {
        const parsed = JSON.parse(data) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const delta = parsed.choices?.[0]?.delta?.content;
        if (delta) yield delta;
      } catch {
        // Ignore keep-alive / partial frames.
      }
    }
  }
}
