import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";

/**
 * Shared types for the restored features, derived from the real tRPC
 * router — the product's equivalent of the old platform types file
 * that was removed with the Manus code. If a router shape changes,
 * these types change with it automatically.
 */
type Outputs = inferRouterOutputs<AppRouter>;

export type ProviderStatus = Outputs["modelStatus"]["status"]["providers"][number];
export type ModelStatus = Outputs["modelStatus"]["status"];
export type MultiAiResult = Outputs["multiAi"]["compare"]["results"][number];
export type CreditStatus = Outputs["creditDeduction"]["status"];
export type CreditBalance = Outputs["creditDeduction"]["balance"];
