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

type AiProvider = { url: string; apiKey: string; model: string; name: string };

/**
 * Pick a live AI provider from env keys, in order:
 * OpenAI -> Google Gemini -> Groq -> Hugging Face Inference Providers
 * (OpenAI-compatible router) -> legacy Forge proxy.
 * Returns null when no key is configured (demo mode).
 */
const resolveProvider = (): AiProvider | null => {
  if (ENV.openAiApiKey) {
    return {
      url: "https://api.openai.com/v1/chat/completions",
      apiKey: ENV.openAiApiKey,
      model: ENV.aiModel || "gpt-4o-mini",
      name: "OpenAI",
    };
  }
  if (ENV.geminiApiKey) {
    return {
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      apiKey: ENV.geminiApiKey,
      model: ENV.aiModel || "gemini-3.5-flash-lite",
      name: "Google Gemini",
    };
  }
  if (ENV.groqApiKey) {
    return {
      url: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: ENV.groqApiKey,
      model: ENV.aiModel || "llama-3.3-70b-versatile",
      name: "Groq",
    };
  }
  if (ENV.huggingFaceToken) {
    return {
      url: "https://router.huggingface.co/v1/chat/completions",
      apiKey: ENV.huggingFaceToken,
      model:
        ENV.huggingFaceModel ||
        "meta-llama/Llama-3.3-70B-Instruct:cheapest",
      name: "Hugging Face",
    };
  }
  if (ENV.forgeApiKey) {
    const base = (ENV.forgeApiUrl || "https://forge.manus.im").replace(/\/$/, "");
    return {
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
    throw new Error("The AI service could not answer right now. Please try again.");
  }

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
    throw new Error("The AI service could not answer right now. Please try again.");
  }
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
