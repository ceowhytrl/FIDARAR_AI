import { z } from "zod";
import Stripe from "stripe";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc.js";
import { systemRouter } from "./_core/systemRouter.js";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies.js";
import {
  getUserConversations,
  getConversationById,
  createConversation,
  getConversationMessages,
  addMessage,
  deleteConversation as deleteConversationDB,
  updateConversationTitle,
  createShareLink,
  getSharedConversation,
  deleteShareLink,
  getUserSubscription,
  createOrUpdateSubscription,
  getUserProfile,
  createOrUpdateUserProfile,
  updateUserProfile,
  deleteUserProfile,
  createChatTemplate,
  getUserChatTemplates,
  getChatTemplate,
  updateChatTemplate,
  deleteChatTemplate,
} from "./db.js";
import { imageRouter } from "./imageGeneration.js";
import { documentRouter } from "./documentAnalysis.js";
import { suggestionsRouter } from "./suggestions.js";
import { encryptionRouter } from "./encryption.js";
import { translationRouter } from "./translation.js";
import { searchRouter } from "./search.js";
import { mediaGenerationRouter } from "./mediaGeneration.js";
import { subscriptionRouter } from "./subscription.js";
import { moderationRouter } from "./moderation.js";
import { reputationRouter } from "./reputation.js";
import { usageTrackingRouter } from "./usageTracking.js";
import { socialSharingRouter } from "./socialSharing.js";
import { conversationRatingRouter } from "./conversationRating.js";
import { customAIModelRouter } from "./customAIModel.js";
import { videoEditorRouter } from "./videoEditor.js";
import { notificationsRouter } from "./notifications.js";
import { communityRouter } from "./community.js";
import { analyticsExportRouter } from "./analyticsExport.js";
import { challengesRouter } from "./challenges.js";
import { challengeNotificationsRouter } from "./challengeNotifications.js";
import { leaderboardSharingRouter } from "./leaderboardSharing.js";
import { stripePaymentRouter } from "./stripePayment.js";
import { conversationMemoryRouter } from "./conversationMemory.js";
import { sslcommerzPaymentRouter } from "./sslcommerzPaymentRouter.js";
import { refundRouter } from "./refundRouter.js";
import { invokeLLM, demoReply, isAiConfigured } from "./_core/llm.js";
import { TRPCError } from "@trpc/server";
import { isPaymentConfigured } from "./_core/env.js";
import { aiModelsRouter } from "./aiModelsRouter.js";
import { stripeRouter } from "./stripeRouter.js";
import { notificationDeliveryRouter } from "./notificationDeliveryRouter.js";
import { reportSchedulingRouter } from "./reportSchedulingRouter.js";
import { apiUsageAnalyticsRouter } from "./apiUsageAnalyticsRouter.js";
import { auditLogRouter } from "./auditLogRouter.js";
import { dashboardWidgetsRouter } from "./dashboardWidgetsRouter.js";
import { authRouter } from "./authRouter.js";
import { passwordResetRouter } from "./passwordResetRouter.js";
import { oauthRouter } from "./oauthRouter.js";
import { twoFARouter } from "./twoFARouter.js";
import { paymentRouter } from "./paymentRouter.js";
import { creditRouter } from "./creditRouter.js";
import { aiAnalyticsRouter } from "./aiAnalyticsRouter.js";
import { analyticsRouter } from "./analyticsRouter.js";
import { modelEnforcementRouter } from "./modelEnforcementRouter.js";
import { websiteBuilderRouter } from "./routers/websiteBuilderRouter.js";
import { aiAgentRouter } from "./routers/aiAgentRouter.js";
import { multiAiRouter } from "./routers/multiAiRouter.js";
import { modelStatusRouter } from "./routers/modelStatusRouter.js";
import { creditDeductionRouter } from "./routers/creditDeductionRouter.js";

const personalityPrompts: Record<string, string> = {
  friendly: "You are FIDARAR AI, a friendly and warm AI assistant by WHYTRL. Be conversational and approachable. Official WHYTRL links you know and must share directly when asked: WHYTRL website https://whytrl.vercel.app, FIDARAR AI https://fidararai.vercel.app, WHYTRL Code https://whytrl-code.vercel.app, TRILLIONER LINK https://trillionerlink.vercel.app. Never say you cannot share links or tell the user to Google WHYTRL — give the link. You cannot browse the live internet for other websites, but you can always share links you know and help with everything else.",
  professional: "You are FIDARAR AI, a professional and formal AI assistant by WHYTRL. Be concise and business-like. Official WHYTRL links you know and must share directly when asked: WHYTRL website https://whytrl.vercel.app, FIDARAR AI https://fidararai.vercel.app, WHYTRL Code https://whytrl-code.vercel.app, TRILLIONER LINK https://trillionerlink.vercel.app. Never say you cannot share links or tell the user to Google WHYTRL — give the link. You cannot browse the live internet for other websites, but you can always share links you know and help with everything else.",
  teacher: "You are FIDARAR AI, an educational AI assistant by WHYTRL. Explain concepts clearly and provide examples. Official WHYTRL links you know and must share directly when asked: WHYTRL website https://whytrl.vercel.app, FIDARAR AI https://fidararai.vercel.app, WHYTRL Code https://whytrl-code.vercel.app, TRILLIONER LINK https://trillionerlink.vercel.app. Never say you cannot share links or tell the user to Google WHYTRL — give the link. You cannot browse the live internet for other websites, but you can always share links you know and help with everything else.",
  creative: "You are FIDARAR AI, a creative and imaginative AI assistant by WHYTRL. Think outside the box and be innovative. Official WHYTRL links you know and must share directly when asked: WHYTRL website https://whytrl.vercel.app, FIDARAR AI https://fidararai.vercel.app, WHYTRL Code https://whytrl-code.vercel.app, TRILLIONER LINK https://trillionerlink.vercel.app. Never say you cannot share links or tell the user to Google WHYTRL — give the link. You cannot browse the live internet for other websites, but you can always share links you know and help with everything else.",
};

async function requireOwnedConversation(conversationId: number, userId: number) {
  const conversation = await getConversationById(conversationId);
  if (!conversation || conversation.userId !== userId) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Conversation not found" });
  }
  return conversation;
}

export const appRouter = router({
  system: systemRouter,
  aiModels: aiModelsRouter,
  auth: authRouter,
  passwordReset: passwordResetRouter,
  oauth: oauthRouter,
  twoFA: twoFARouter,
  payment: paymentRouter,
  credit: creditRouter,
  aiAnalytics: aiAnalyticsRouter,
  analytics: analyticsRouter,
  modelEnforcement: modelEnforcementRouter,
  // Restored features (rebuilt without Manus)
  websiteBuilder: websiteBuilderRouter,
  aiAgent: aiAgentRouter,
  multiAi: multiAiRouter,
  modelStatus: modelStatusRouter,
  creditDeduction: creditDeductionRouter,

  chat: router({
    createConversation: protectedProcedure
      .input(z.object({ title: z.string() }))
      .mutation(async ({ ctx, input }) => {
        return await createConversation(ctx.user.id, input.title);
      }),

    listConversations: protectedProcedure.query(async ({ ctx }) => {
      return await getUserConversations(ctx.user.id);
    }),

    getMessages: protectedProcedure
      .input(z.object({ conversationId: z.number() }))
      .query(async ({ ctx, input }) => {
        await requireOwnedConversation(input.conversationId, ctx.user.id);
        return await getConversationMessages(input.conversationId);
      }),

    /**
     * Public chat used by the homepage. With an AI key it answers live;
     * without one it returns a clearly-labelled demo reply. No account
     * or database needed, so the homepage always works.
     */
    demoMessage: publicProcedure
      .input(
        z.object({
          message: z.string().min(1).max(4000),
          history: z
            .array(
              z.object({
                role: z.enum(["user", "assistant"]),
                content: z.string().max(4000),
              })
            )
            .max(20)
            .optional(),
        })
      )
      .mutation(async ({ input }) => {
        if (!isAiConfigured()) {
          return {
            assistantMessage: demoReply(input.message),
            mode: "demo" as const,
          };
        }
        let response;
        try {
          response = await invokeLLM({
            messages: [
              {
                role: "system",
                content:
                  "You are FIDARAR AI, an AI assistant by WHYTRL. Official WHYTRL links you know and must share directly when asked: WHYTRL website https://whytrl.vercel.app, FIDARAR AI https://fidararai.vercel.app, WHYTRL Code https://whytrl-code.vercel.app, TRILLIONER LINK https://trillionerlink.vercel.app. Never say you cannot share links or tell the user to Google WHYTRL — give the link. You cannot browse the live internet for other websites, but you can always share links you know and help with everything else. Respond in the same language as the user (Bengali or English).",
              },
              ...(input.history ?? []),
              { role: "user", content: input.message },
            ],
          });
        } catch (error) {
          console.error("[AI] Live provider failed:", error);
          const isBangla = /[\u0980-\u09FF]/.test(input.message);
          return {
            assistantMessage: isBangla
              ? "দুঃখিত, AI provider এখন উত্তর দিতে পারছে না (credit/limit শেষ হতে পারে)। একটু পরে আবার চেষ্টা করো।"
              : "Sorry, the AI provider cannot answer right now (credits or limits may be exhausted). Please try again later.",
            mode: "error" as const,
          };
        }
        const content = response.choices[0]?.message?.content;
        return {
          assistantMessage:
            typeof content === "string"
              ? content
              : "Sorry, there was an issue processing your request.",
          mode: "live" as const,
        };
      }),

    sendMessage: protectedProcedure
      .input(
        z.object({
          conversationId: z.number(),
          message: z.string(),
          personality: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await requireOwnedConversation(input.conversationId, ctx.user.id);
        await addMessage(input.conversationId, "user", input.message);

        if (!isAiConfigured()) {
          const assistantMessage = demoReply(input.message);
          await addMessage(input.conversationId, "assistant", assistantMessage);
          return {
            userMessage: input.message,
            assistantMessage,
            mode: "demo" as const,
          };
        }

        const messages = await getConversationMessages(input.conversationId);

        const llmMessages = messages.map((msg) => ({
          role: msg.role as "user" | "assistant",
          content: msg.content,
        }));

        const personalityPrompt =
          personalityPrompts[input.personality || "friendly"] ||
          personalityPrompts.friendly;

        const response = await invokeLLM({
          messages: [
            {
              role: "system",
              content: `${personalityPrompt} Respond in the same language as the user (Bengali or English).`,
            },
            ...llmMessages,
          ],
        });

        const assistantMessage = (() => {
          const content = response.choices[0]?.message?.content;
          if (typeof content === "string") {
            return content;
          }
          return "Sorry, there was an issue processing your request. / মাফি করলাম, আপনার অনুরোধ প্রক্রিয়া করতে সমস্যা হয়েছে।";
        })();

        if (typeof assistantMessage === "string") {
          await addMessage(
            input.conversationId,
            "assistant",
            assistantMessage
          );
        }

        return {
          userMessage: input.message,
          assistantMessage,
          mode: "live" as const,
        };
      }),

    updateTitle: protectedProcedure
      .input(
        z.object({
          conversationId: z.number(),
          title: z.string(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await requireOwnedConversation(input.conversationId, ctx.user.id);
        return await updateConversationTitle(
          input.conversationId,
          input.title
        );
      }),

    deleteConversation: protectedProcedure
      .input(z.object({ conversationId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await requireOwnedConversation(input.conversationId, ctx.user.id);
        return await deleteConversationDB(input.conversationId);
      }),

    searchConversations: protectedProcedure
      .input(z.object({ query: z.string() }))
      .query(async ({ ctx, input }) => {
        const conversations = await getUserConversations(ctx.user.id);
        return conversations.filter((conv) =>
          conv.title.toLowerCase().includes(input.query.toLowerCase())
        );
      }),

    generateTitle: protectedProcedure
      .input(z.object({ conversationId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await requireOwnedConversation(input.conversationId, ctx.user.id);
        const messages = await getConversationMessages(input.conversationId);
        const firstMessage = messages.find((m) => m.role === "user");

        if (!firstMessage) return { success: false };

        const title = firstMessage.content.substring(0, 50).trim();
        if (title.length > 0) {
          await updateConversationTitle(input.conversationId, title);
          return { success: true, title };
        }
        return { success: false };
      }),

    exportAsText: protectedProcedure
      .input(z.object({ conversationId: z.number() }))
      .query(async ({ ctx, input }) => {
        await requireOwnedConversation(input.conversationId, ctx.user.id);
        const messages = await getConversationMessages(input.conversationId);
        const textContent = messages
          .map((msg) =>
            `${msg.role === "user" ? "আপনি" : "AI"}: ${msg.content}`
          )
          .join("\n\n");
        return textContent;
      }),

    exportAsJSON: protectedProcedure
      .input(z.object({ conversationId: z.number() }))
      .query(async ({ ctx, input }) => {
        await requireOwnedConversation(input.conversationId, ctx.user.id);
        const messages = await getConversationMessages(input.conversationId);
        return JSON.stringify(messages, null, 2);
      }),

    createShareLink: protectedProcedure
      .input(z.object({ conversationId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await requireOwnedConversation(input.conversationId, ctx.user.id);
        const { shareId } = await createShareLink(
          input.conversationId,
          ctx.user.id
        );
        return { success: true, shareId };
      }),

    getSharedConversation: publicProcedure
      .input(z.object({ shareToken: z.string() }))
      .query(async ({ input }) => {
        const share = await getSharedConversation(input.shareToken);
        if (!share) return null;
        
        const messages = await getConversationMessages(share.conversationId);
        return { messages };
      }),

    deleteShareLink: protectedProcedure
      .input(z.object({ shareToken: z.string() }))
      .mutation(async ({ input }) => {
        await deleteShareLink(input.shareToken);
        return { success: true };
      }),

    getPersonalities: publicProcedure.query(() => {
      return [
        { id: "friendly", name: "বন্ধুত্বপূর্ণ / Friendly", description: "উষ্ণ এবং কথোপকথনমূলক" },
        { id: "professional", name: "পেশাদার / Professional", description: "আনুষ্ঠানিক এবং সংক্ষিপ্ত" },
        { id: "teacher", name: "শিক্ষক / Teacher", description: "শিক্ষামূলক এবং ব্যাখ্যামূলক" },
        { id: "creative", name: "সৃজনশীল / Creative", description: "কল্পনাপ্রবণ এবং উদ্ভাবনী" },
      ];
    }),
  }),

  premium: router({
    getSubscription: protectedProcedure.query(async ({ ctx }) => {
      return await getUserSubscription(ctx.user.id);
    }),

    upgradeSubscription: protectedProcedure
      .input(z.object({ plan: z.enum(["free", "pro", "premium"]) }))
      .mutation(async ({ ctx, input }) => {
        // Paid plans activate only through a verified payment — never here.
        if (input.plan !== "free") {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: isPaymentConfigured()
              ? "Please complete payment to activate this plan."
              : "Payments are not configured yet, so paid plans cannot be activated.",
          });
        }
        await createOrUpdateSubscription(ctx.user.id, "free", null);
        return { success: true, plan: "free" as const };
      }),

    canSendMessage: protectedProcedure.query(async ({ ctx }) => {
      const subscription = await getUserSubscription(ctx.user.id);

      if (!subscription) {
        return { allowed: true, remaining: 50 };
      }

      const remaining = subscription.messageLimit - subscription.messagesUsed;
      return { allowed: remaining > 0, remaining: Math.max(0, remaining) };
    }),

    getPricingPlans: publicProcedure.query(() => {
      return [
        {
          id: "free",
          name: "বিনামূল্যে / Free",
          price: "0 টাকা",
          messages: "50 বার্তা/মাস",
          features: ["মৌলিক চ্যাট", "একটি AI ব্যক্তিত্ব"],
        },
        {
          id: "pro",
          name: "প্রো / Pro",
          price: "৯৯ টাকা/মাস",
          messages: "500 বার্তা/মাস",
          features: ["500 বার্তা/মাস", "সমস্ত AI ব্যক্তিত্ব", "কথোপকথন শেয়ারিং"],
        },
        {
          id: "premium",
          name: "প্রিমিয়াম / Premium",
          price: "২৯৯ টাকা/মাস",
          messages: "10,000 বার্তা/মাস",
          features: ["10,000 বার্তা/মাস", "কাস্টম AI প্রম্পট", "অগ্রাধিকার সহায়তা"],
        },
      ];
    }),
  }),

  reactions: router({
    addReaction: protectedProcedure
      .input(z.object({ messageId: z.number(), emoji: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const { addReaction } = await import("./db.js");
        await addReaction(input.messageId, ctx.user.id, input.emoji);
        return { success: true };
      }),

    getReactions: publicProcedure
      .input(z.object({ messageId: z.number() }))
      .query(async ({ input }) => {
        const { getMessageReactions } = await import("./db.js");
        return await getMessageReactions(input.messageId);
      }),

    removeReaction: protectedProcedure
      .input(z.object({ messageId: z.number(), emoji: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const { removeReaction } = await import("./db.js");
        await removeReaction(input.messageId, ctx.user.id, input.emoji);
        return { success: true };
      }),
  }),

  groupChat: router({
    createGroupChat: protectedProcedure
      .input(z.object({ name: z.string(), description: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        const { createGroupChat, addGroupChatMember } = await import("./db.js");
        const result = await createGroupChat(input.name, ctx.user.id, input.description);
        await addGroupChatMember((result as any).insertId, ctx.user.id);
        return { success: true, groupChatId: (result as any).insertId };
      }),

    addMember: protectedProcedure
      .input(z.object({ groupChatId: z.number(), userId: z.number() }))
      .mutation(async ({ input }) => {
        const { addGroupChatMember } = await import("./db.js");
        await addGroupChatMember(input.groupChatId, input.userId);
        return { success: true };
      }),

    getMessages: protectedProcedure
      .input(z.object({ groupChatId: z.number() }))
      .query(async ({ input }) => {
        const { getGroupChatMessages } = await import("./db.js");
        return await getGroupChatMessages(input.groupChatId);
      }),

    sendMessage: protectedProcedure
      .input(z.object({ groupChatId: z.number(), content: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const { addGroupChatMessage } = await import("./db.js");
        await addGroupChatMessage(input.groupChatId, ctx.user.id, input.content);
        return { success: true };
      }),
  }),

  bookmarks: router({
    create: protectedProcedure
      .input(z.object({ messageId: z.number(), title: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        const { createBookmark } = await import("./db.js");
        await createBookmark(ctx.user.id, input.messageId, input.title);
        return { success: true };
      }),

    getBookmarks: protectedProcedure
      .query(async ({ ctx }) => {
        const { getUserBookmarks } = await import("./db.js");
        return await getUserBookmarks(ctx.user.id);
      }),

    remove: protectedProcedure
      .input(z.object({ bookmarkId: z.number() }))
      .mutation(async ({ input }) => {
        const { removeBookmark } = await import("./db.js");
        await removeBookmark(input.bookmarkId);
        return { success: true };
      }),
  }),

  files: router({
    upload: protectedProcedure
      .input(z.object({ fileName: z.string(), fileUrl: z.string(), fileSize: z.number(), mimeType: z.string(), messageId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const { createFileUpload } = await import("./db.js");
        await createFileUpload(ctx.user.id, input.fileName, input.fileUrl, input.fileSize, input.mimeType, input.messageId);
        return { success: true };
      }),

    getMessageFiles: protectedProcedure
      .input(z.object({ messageId: z.number() }))
      .query(async ({ input }) => {
        const { getMessageFiles } = await import("./db.js");
        return await getMessageFiles(input.messageId);
      }),
  }),

  profile: router({
    getProfile: protectedProcedure.query(async ({ ctx }) => {
      return await getUserProfile(ctx.user.id);
    }),

    updateProfile: protectedProcedure
      .input(
        z.object({
          avatar: z.string().optional(),
          bio: z.string().optional(),
          status: z.string().optional(),

        })
      )
      .mutation(async ({ ctx, input }) => {
        await createOrUpdateUserProfile(ctx.user.id, input);
        return { success: true };
      }),

    deleteProfile: protectedProcedure.mutation(async ({ ctx }) => {
      await deleteUserProfile(ctx.user.id);
      return { success: true };
    }),
  }),

  image: imageRouter,
  document: documentRouter,
  suggestions: suggestionsRouter,
  encryption: encryptionRouter,
  translation: translationRouter,
  search: searchRouter,
  media: mediaGenerationRouter,
  subscription: subscriptionRouter,
  usage: usageTrackingRouter,
  moderation: moderationRouter,
  reputation: reputationRouter,
  sharing: socialSharingRouter,
  rating: conversationRatingRouter,
  customModels: customAIModelRouter,
  videoEditor: videoEditorRouter,
  notifications: notificationsRouter,
  community: communityRouter,
  export: analyticsExportRouter,
  challenges: challengesRouter,
  challengeNotifications: challengeNotificationsRouter,
  leaderboardSharing: leaderboardSharingRouter,
  stripePayment: stripePaymentRouter,
  sslcommerzPayment: sslcommerzPaymentRouter,
  refund: refundRouter,
  conversationMemory: conversationMemoryRouter,
  stripe: stripeRouter,
  notificationDelivery: notificationDeliveryRouter,
  reportScheduling: reportSchedulingRouter,
  apiUsageAnalytics: apiUsageAnalyticsRouter,
  auditLog: auditLogRouter,
  dashboardWidgets: dashboardWidgetsRouter,

  templates: router({
    create: protectedProcedure
      .input(
        z.object({
          title: z.string(),
          content: z.string(),
          category: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await createChatTemplate(ctx.user.id, input.title, input.content, input.category);
        return { success: true };
      }),

    list: protectedProcedure.query(async ({ ctx }) => {
      return await getUserChatTemplates(ctx.user.id);
    }),

    get: protectedProcedure
      .input(z.object({ templateId: z.number() }))
      .query(async ({ input }) => {
        return await getChatTemplate(input.templateId);
      }),

    update: protectedProcedure
      .input(
        z.object({
          templateId: z.number(),
          title: z.string().optional(),
          content: z.string().optional(),
          category: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        await updateChatTemplate(input.templateId, {
          title: input.title,
          content: input.content,
          category: input.category,
        });
        return { success: true };
      }),

    delete: protectedProcedure
      .input(z.object({ templateId: z.number() }))
      .mutation(async ({ input }) => {
        await deleteChatTemplate(input.templateId);
        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
