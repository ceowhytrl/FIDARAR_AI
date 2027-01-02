import { publicProcedure, router } from "../_core/trpc.js";
import {
  getDefaultVariant,
  getPublicModelVariants,
  isAiConfigured,
} from "../_core/llm.js";

/**
 * Public model status: FIDARAR model variants only.
 *
 * Which provider/model actually runs a variant is admin-only
 * information (see the Admin Panel) and is never returned here.
 */
export const modelStatusRouter = router({
  status: publicProcedure.query(() => ({
    checkedAt: new Date().toISOString(),
    aiConfigured: isAiConfigured(),
    variants: getPublicModelVariants(),
    defaultVariant: getDefaultVariant(),
  })),
});
