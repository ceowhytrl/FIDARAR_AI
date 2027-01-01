// Central environment configuration for FIDARAR AI (a WHYTRL product).
// Every value is optional at boot: the app must start and serve its
// homepage + clearly-labelled demo chat with no env vars at all.
// Features turn on only when their own keys are provided.

const firstSet = (...names: string[]) => {
  for (const name of names) {
    const value = process.env[name];
    if (value && value.trim().length > 0) return value.trim();
  }
  return "";
};

export const ENV = {
  appId: firstSet("VITE_APP_ID", "APP_ID"),
  cookieSecret: firstSet("JWT_SECRET"),
  databaseUrl: firstSet("DATABASE_URL"),
  databaseSsl: process.env.DATABASE_SSL === "true",
  ownerOpenId: firstSet("OWNER_OPEN_ID"),
  isProduction: process.env.NODE_ENV === "production",
  appUrl: firstSet("APP_URL", "FRONTEND_URL", "BACKEND_URL"),

  // AI providers (any one is enough for live chat)
  openAiApiKey: firstSet("OPENAI_API_KEY"),
  geminiApiKey: firstSet("GOOGLE_GEMINI_API_KEY", "GEMINI_API_KEY"),
  huggingFaceToken: firstSet(
    "HF_TOKEN",
    "HUGGINGFACE_API_KEY",
    "HUGGING_FACE_HUB_TOKEN",
    "HF_API_KEY",
    "HUGGINGFACE_TOKEN",
    "HUGGING_FACE_API_KEY"
  ),
  huggingFaceModel: firstSet("HF_MODEL", "HUGGINGFACE_MODEL"),
  groqApiKey: firstSet("GROQ_API_KEY"),
  aiModel: firstSet("FIDARAR_AI_MODEL", "OPENAI_MODEL"),

  // Legacy Manus Forge proxy — optional, only used when explicitly set.
  forgeApiUrl: firstSet("BUILT_IN_FORGE_API_URL"),
  forgeApiKey: firstSet("BUILT_IN_FORGE_API_KEY"),
  oAuthServerUrl: firstSet("OAUTH_SERVER_URL"),
};

export const isDatabaseConfigured = () => ENV.databaseUrl.length > 0;
export const isAuthConfigured = () =>
  isDatabaseConfigured() && ENV.cookieSecret.length >= 16;
export const isAiConfigured = () =>
  ENV.openAiApiKey.length > 0 ||
  ENV.geminiApiKey.length > 0 ||
  ENV.huggingFaceToken.length > 0 ||
  ENV.groqApiKey.length > 0 ||
  ENV.forgeApiKey.length > 0;
export const isStripeConfigured = () =>
  firstSet("STRIPE_SECRET_KEY").length > 0;
export const isSslCommerzConfigured = () =>
  firstSet("SSLCOMMERZ_STORE_ID").length > 0 &&
  firstSet("SSLCOMMERZ_STORE_PASSWORD", "SSLCOMMERZ_STORE_PASS").length > 0;
export const isPaymentConfigured = () =>
  isStripeConfigured() || isSslCommerzConfigured();
