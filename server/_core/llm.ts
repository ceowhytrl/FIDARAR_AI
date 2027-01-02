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
  /** FIDARAR model variant chosen by the user (never a provider name). */
  variant?: string;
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

export type RecentAiError = {
  at: string;
  providerId: string;
  providerName: string;
  detail: string;
};

const recentAiErrors: RecentAiError[] = [];

export function getRecentAiErrors(): RecentAiError[] {
  return [...recentAiErrors];
}

function recordProviderOutcome(id: string, ok: boolean, detail?: string) {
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
  if (!ok) {
    const entry = PROVIDER_CATALOG.find(item => item.id === id);
    recentAiErrors.unshift({
      at: now,
      providerId: id,
      providerName: entry?.name ?? id,
      detail: detail ?? "request failed",
    });
    recentAiErrors.splice(20);
  }
}

export type ProviderStatus = {
  id: ProviderId;
  name: string;
  model: string;
  configured: boolean;
  /** Admin toggle: a disabled provider is never called. */
  enabled: boolean;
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
      enabled: isProviderEnabled(entry.id),
      state,
      lastSuccessAt,
      lastFailureAt,
    };
  });
}


/**
 * FIDARAR model variants — the only model names users ever see.
 * Each variant maps server-side to a real provider/model; provider
 * names and model ids are admin-only information and never leave
 * the server in a user-facing response.
 */
export type ModelVariantId = "fidarar-fast" | "fidarar-smart" | "fidarar-pro";

type VariantDef = {
  id: ModelVariantId;
  name: string;
  descriptionEn: string;
  descriptionBn: string;
  comingSoon: boolean;
  /** Providers tried in order for this variant. */
  providerOrder: ProviderId[];
  maxTokens: number;
  systemNote?: string;
};

const VARIANT_DEFS: VariantDef[] = [
  {
    id: "fidarar-fast",
    name: "FIDARAR Fast",
    descriptionEn: "Fast answers for everyday questions",
    descriptionBn: "প্রতিদিনের প্রশ্নের দ্রুত উত্তর",
    comingSoon: false,
    providerOrder: ["gemini", "groq", "openai", "huggingface"],
    maxTokens: 1024,
  },
  {
    id: "fidarar-smart",
    name: "FIDARAR Smart",
    descriptionEn: "Deeper, more careful answers",
    descriptionBn: "গভীর ও যত্নশীল উত্তর",
    comingSoon: false,
    providerOrder: ["openai", "gemini", "groq", "huggingface"],
    maxTokens: 2048,
    systemNote:
      "Think carefully before answering. Give a deeper, well-structured answer, check your reasoning, and mention important caveats.",
  },
  {
    id: "fidarar-pro",
    name: "FIDARAR Pro",
    descriptionEn: "Our most powerful model",
    descriptionBn: "আমাদের সবচেয়ে শক্তিশালী মডেল",
    comingSoon: true,
    providerOrder: [],
    maxTokens: 2048,
  },
];

/**
 * Admin control state. In-memory for now (no database yet): provider
 * toggles and the default variant reset when the server restarts.
 * The admin panel says this honestly.
 */
const providerEnabled = new Map<string, boolean>();
let defaultVariantId: ModelVariantId = "fidarar-fast";

export function isProviderEnabled(id: string): boolean {
  return providerEnabled.get(id) !== false;
}

export function setProviderEnabled(id: string, enabled: boolean): boolean {
  const known =
    PROVIDER_CATALOG.some(entry => entry.id === id) || id === "forge";
  if (!known) return false;
  providerEnabled.set(id, enabled);
  return true;
}

export function getDefaultVariant(): ModelVariantId {
  return defaultVariantId;
}

export function setDefaultVariant(id: string): boolean {
  const def = VARIANT_DEFS.find(variant => variant.id === id);
  if (!def || def.comingSoon) return false;
  defaultVariantId = def.id;
  return true;
}

export function isModelVariantId(value: unknown): value is ModelVariantId {
  return VARIANT_DEFS.some(variant => variant.id === value);
}

function variantDef(id: string | undefined): VariantDef {
  return (
    VARIANT_DEFS.find(variant => variant.id === id) ??
    VARIANT_DEFS.find(variant => variant.id === defaultVariantId) ??
    VARIANT_DEFS[0]
  );
}

function forgeProvider(): AiProvider | null {
  if (!ENV.forgeApiKey || !isProviderEnabled("forge")) return null;
  const base = (ENV.forgeApiUrl || "https://forge.manus.im").replace(/\/$/, "");
  return {
    id: "forge",
    url: `${base}/v1/chat/completions`,
    apiKey: ENV.forgeApiKey,
    model: ENV.aiModel || "gemini-2.5-flash",
    name: "Forge",
  };
}

/** The real provider a variant would call right now, or null. */
function resolveVariantProvider(def: VariantDef): AiProvider | null {
  if (def.comingSoon) return null;
  for (const id of def.providerOrder) {
    if (!isProviderEnabled(id)) continue;
    const provider = providerById(id);
    if (provider) return provider;
  }
  // Legacy proxy only when no first-class provider is configured at all.
  const anyConfigured = PROVIDER_CATALOG.some(entry => entry.apiKey());
  return anyConfigured ? null : forgeProvider();
}

export type PublicModelVariant = {
  id: ModelVariantId;
  name: string;
  descriptionEn: string;
  descriptionBn: string;
  state: "available" | "coming-soon" | "demo" | "unavailable";
  isDefault: boolean;
};

/** User-facing variant list. Contains no provider name or model id. */
export function getPublicModelVariants(): PublicModelVariant[] {
  const anyConfigured = isAiConfigured();
  return VARIANT_DEFS.map(def => {
    let state: PublicModelVariant["state"];
    if (def.comingSoon) state = "coming-soon";
    else if (resolveVariantProvider(def)) state = "available";
    else if (!anyConfigured) state = "demo";
    else state = "unavailable";
    return {
      id: def.id,
      name: def.name,
      descriptionEn: def.descriptionEn,
      descriptionBn: def.descriptionBn,
      state,
      isDefault: def.id === defaultVariantId,
    };
  });
}

export type AdminModelOverview = {
  providers: ProviderStatus[];
  variants: Array<{
    id: ModelVariantId;
    name: string;
    comingSoon: boolean;
    isDefault: boolean;
    providerId: string | null;
    providerName: string | null;
    model: string | null;
    maxTokens: number;
  }>;
  defaultVariant: ModelVariantId;
  recentErrors: RecentAiError[];
};

/** Admin-only overview: real provider names, models and mapping. */
export function getAdminModelOverview(): AdminModelOverview {
  const providers = getProviderStatuses();
  if (ENV.forgeApiKey) {
    const outcome = providerOutcomes.get("forge");
    providers.push({
      id: "forge" as ProviderId,
      name: "Forge (legacy)",
      model: ENV.aiModel || "gemini-2.5-flash",
      configured: true,
      enabled: isProviderEnabled("forge"),
      state:
        outcome?.lastSuccessAt &&
        (!outcome.lastFailureAt ||
          outcome.lastSuccessAt >= outcome.lastFailureAt)
          ? "live"
          : outcome?.lastFailureAt
            ? "error"
            : "unknown",
      lastSuccessAt: outcome?.lastSuccessAt ?? null,
      lastFailureAt: outcome?.lastFailureAt ?? null,
    });
  }
  return {
    providers,
    variants: VARIANT_DEFS.map(def => {
      const provider = resolveVariantProvider(def);
      return {
        id: def.id,
        name: def.name,
        comingSoon: def.comingSoon,
        isDefault: def.id === defaultVariantId,
        providerId: provider?.id ?? null,
        providerName: provider?.name ?? null,
        model: provider?.model ?? null,
        maxTokens: def.maxTokens,
      };
    }),
    defaultVariant: defaultVariantId,
    recentErrors: getRecentAiErrors(),
  };
}

/** Apply a variant's behaviour (system note + token cap) to a call. */
function applyVariant(
  def: VariantDef,
  params: InvokeParams
): { messages: Message[]; maxTokens: number } {
  const messages = def.systemNote
    ? [{ role: "system" as const, content: def.systemNote }, ...params.messages]
    : params.messages;
  const requested = params.maxTokens ?? params.max_tokens ?? def.maxTokens;
  // Cost guard: never above 2048, whatever the caller asked for.
  return { messages, maxTokens: Math.min(requested, 2048) };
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
  return resolveVariantProvider(variantDef(undefined));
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
      "**Demo mode** — এটা আসল AI উত্তর নয়।",
      "",
      `তুমি লিখেছ: "${userText.slice(0, 200)}"`,
      "",
      "আসল FIDARAR AI শীঘ্রই চালু হচ্ছে।",
    ].join("\n");
  }
  return [
    "**Demo mode** — this is not a real AI answer yet.",
    "",
    `You wrote: "${userText.slice(0, 200)}"`,
    "",
    "Live FIDARAR AI is being switched on soon.",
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
  const def = variantDef(params.variant);
  if (params.variant && def.comingSoon) {
    throw new Error("This FIDARAR model is coming soon.");
  }
  const provider = resolveVariantProvider(def);
  if (!provider) {
    throw new Error(
      isAiConfigured()
        ? "This FIDARAR model is not available right now."
        : "AI is not configured yet"
    );
  }
  const applied = applyVariant(def, params);
  return invokeWithProvider(provider, {
    ...params,
    messages: applied.messages,
    maxTokens: applied.maxTokens,
  });
}

/**
 * Call one specific configured provider (multi-AI comparison). Throws a
 * user-safe error when that provider has no key or the call fails.
 */
export async function invokeLLMWithProvider(
  id: ProviderId,
  params: InvokeParams
): Promise<InvokeResult> {
  const provider = isProviderEnabled(id) ? providerById(id) : null;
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
    recordProviderOutcome(provider.id, false, `HTTP ${response.status}`);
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
  const def = variantDef(params.variant);
  if (params.variant && def.comingSoon) {
    throw new Error("This FIDARAR model is coming soon.");
  }
  const provider = resolveVariantProvider(def);
  if (!provider) {
    throw new Error(
      isAiConfigured()
        ? "This FIDARAR model is not available right now."
        : "AI is not configured yet"
    );
  }
  const applied = applyVariant(def, params);
  const payload: Record<string, unknown> = {
    model: provider.model,
    messages: applied.messages.map(normalizeMessage),
    stream: true,
    // Cost guard: variant token cap, never above 2048.
    max_tokens: applied.maxTokens,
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
    recordProviderOutcome(provider.id, false, `HTTP ${response.status}`);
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
