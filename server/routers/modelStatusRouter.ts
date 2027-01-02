import { publicProcedure, router } from "../_core/trpc.js";
import { getProviderStatuses, isAiConfigured } from "../_core/llm.js";
import {
  isAuthConfigured,
  isDatabaseConfigured,
  isPaymentConfigured,
} from "../_core/env.js";
import { isCreditsConfigured } from "../creditSystem.js";

/**
 * Model Status (restored feature, rebuilt without Manus).
 *
 * Real status only: whether each provider has a key on the server and
 * what happened on its last real call (remembered in memory). Viewing
 * this page never spends a paid AI call. "unknown" means a key is set
 * but no call has happened since this server instance started — it is
 * never dressed up as "live".
 */
export const modelStatusRouter = router({
  status: publicProcedure.query(() => ({
    checkedAt: new Date().toISOString(),
    aiConfigured: isAiConfigured(),
    providers: getProviderStatuses(),
    platform: {
      database: isDatabaseConfigured(),
      auth: isAuthConfigured(),
      payments: isPaymentConfigured(),
      credits: isCreditsConfigured(),
    },
  })),
});
