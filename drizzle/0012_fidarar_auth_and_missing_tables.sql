CREATE TABLE `aiModelUsage` (
	`id` varchar(255) NOT NULL,
	`userId` int NOT NULL,
	`model` varchar(50) NOT NULL,
	`prompt` text,
	`response` text,
	`tokensUsed` int NOT NULL DEFAULT 0,
	`responseTime` int NOT NULL DEFAULT 0,
	`cost` decimal(10,6) NOT NULL DEFAULT '0',
	`success` boolean NOT NULL DEFAULT true,
	`errorMessage` text,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `aiModelUsage_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `bkashTransactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`bkashPaymentId` varchar(100) NOT NULL,
	`amount` decimal(10,2) NOT NULL,
	`currency` varchar(10) NOT NULL DEFAULT 'BDT',
	`status` enum('pending','completed','failed','cancelled') NOT NULL DEFAULT 'pending',
	`phoneNumber` varchar(20) NOT NULL,
	`planId` int,
	`transactionReference` varchar(100),
	`errorMessage` text,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`completedAt` timestamp,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `bkashTransactions_id` PRIMARY KEY(`id`),
	CONSTRAINT `bkashTransactions_bkashPaymentId_unique` UNIQUE(`bkashPaymentId`)
);
--> statement-breakpoint
CREATE TABLE `dailyModelTrend` (
	`id` int AUTO_INCREMENT NOT NULL,
	`model` varchar(50) NOT NULL,
	`date` date NOT NULL,
	`requestCount` int NOT NULL DEFAULT 0,
	`totalTokens` int NOT NULL DEFAULT 0,
	`totalCost` decimal(15,6) NOT NULL DEFAULT '0',
	`averageResponseTime` int NOT NULL DEFAULT 0,
	`successCount` int NOT NULL DEFAULT 0,
	`errorCount` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `dailyModelTrend_id` PRIMARY KEY(`id`),
	CONSTRAINT `dailyModelTrend_model_date_unique` UNIQUE(`model`,`date`)
);
--> statement-breakpoint
CREATE TABLE `modelCostAnalysis` (
	`id` int AUTO_INCREMENT NOT NULL,
	`model` varchar(50) NOT NULL,
	`costPer1kTokens` decimal(10,6) NOT NULL,
	`totalTokensUsed` int NOT NULL DEFAULT 0,
	`totalCost` decimal(15,6) NOT NULL DEFAULT '0',
	`costEfficiency` decimal(5,2) DEFAULT '0',
	`lastUpdated` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `modelCostAnalysis_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `modelStatistics` (
	`id` int AUTO_INCREMENT NOT NULL,
	`model` varchar(50) NOT NULL,
	`totalRequests` int NOT NULL DEFAULT 0,
	`totalTokens` int NOT NULL DEFAULT 0,
	`totalCost` decimal(15,6) NOT NULL DEFAULT '0',
	`averageResponseTime` int NOT NULL DEFAULT 0,
	`successRate` decimal(5,2) NOT NULL DEFAULT '100',
	`lastUsed` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `modelStatistics_id` PRIMARY KEY(`id`),
	CONSTRAINT `modelStatistics_model_unique` UNIQUE(`model`)
);
--> statement-breakpoint
CREATE TABLE `nagadTransactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`nagadPaymentId` varchar(100) NOT NULL,
	`amount` decimal(10,2) NOT NULL,
	`currency` varchar(10) NOT NULL DEFAULT 'BDT',
	`status` enum('pending','completed','failed','cancelled') NOT NULL DEFAULT 'pending',
	`phoneNumber` varchar(20) NOT NULL,
	`planId` int,
	`transactionReference` varchar(100),
	`errorMessage` text,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`completedAt` timestamp,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `nagadTransactions_id` PRIMARY KEY(`id`),
	CONSTRAINT `nagadTransactions_nagadPaymentId_unique` UNIQUE(`nagadPaymentId`)
);
--> statement-breakpoint
CREATE TABLE `paymentHistory` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`gateway` enum('stripe','sslcommerz','bkash','nagad','rocket') NOT NULL,
	`transactionId` varchar(100) NOT NULL,
	`amount` decimal(10,2) NOT NULL,
	`currency` varchar(10) NOT NULL,
	`status` enum('pending','completed','failed','cancelled') NOT NULL DEFAULT 'pending',
	`planId` int,
	`description` text,
	`metadata` json DEFAULT '{}',
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`completedAt` timestamp,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `paymentHistory_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `paymentMethods` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`type` enum('card','bkash','nagad','rocket','bank_transfer') NOT NULL,
	`isDefault` boolean NOT NULL DEFAULT false,
	`cardLastFour` varchar(4),
	`cardBrand` varchar(50),
	`cardExpiry` varchar(10),
	`phoneNumber` varchar(20),
	`bankName` varchar(100),
	`accountNumber` varchar(50),
	`accountHolder` varchar(255),
	`stripePaymentMethodId` varchar(100),
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `paymentMethods_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `promptTemplates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`templateId` varchar(100) NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`category` varchar(100) DEFAULT 'general',
	`template` text NOT NULL,
	`variables` json DEFAULT '[]',
	`isPublic` boolean NOT NULL DEFAULT false,
	`rating` decimal(3,2) DEFAULT '0',
	`usageCount` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `promptTemplates_id` PRIMARY KEY(`id`),
	CONSTRAINT `promptTemplates_templateId_unique` UNIQUE(`templateId`)
);
--> statement-breakpoint
CREATE TABLE `refunds` (
	`id` int AUTO_INCREMENT NOT NULL,
	`paymentHistoryId` int NOT NULL,
	`userId` int NOT NULL,
	`amount` decimal(10,2) NOT NULL,
	`reason` text,
	`status` enum('pending','completed','failed') NOT NULL DEFAULT 'pending',
	`processedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `refunds_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `rocketTransactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`rocketPaymentId` varchar(100) NOT NULL,
	`amount` decimal(10,2) NOT NULL,
	`currency` varchar(10) NOT NULL DEFAULT 'BDT',
	`status` enum('pending','completed','failed','cancelled') NOT NULL DEFAULT 'pending',
	`phoneNumber` varchar(20) NOT NULL,
	`planId` int,
	`transactionReference` varchar(100),
	`errorMessage` text,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`completedAt` timestamp,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `rocketTransactions_id` PRIMARY KEY(`id`),
	CONSTRAINT `rocketTransactions_rocketPaymentId_unique` UNIQUE(`rocketPaymentId`)
);
--> statement-breakpoint
CREATE TABLE `searchIndex` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`conversationId` int NOT NULL,
	`messageId` int NOT NULL,
	`keywords` text,
	`content` text,
	`relevanceScore` decimal(3,2) DEFAULT '0',
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `searchIndex_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stripeTransactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`stripePaymentIntentId` varchar(100) NOT NULL,
	`amount` decimal(10,2) NOT NULL,
	`currency` varchar(10) NOT NULL DEFAULT 'USD',
	`status` enum('pending','succeeded','failed','cancelled') NOT NULL DEFAULT 'pending',
	`paymentMethod` varchar(50),
	`planId` int,
	`description` text,
	`metadata` json DEFAULT '{}',
	`errorMessage` text,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`completedAt` timestamp,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `stripeTransactions_id` PRIMARY KEY(`id`),
	CONSTRAINT `stripeTransactions_stripePaymentIntentId_unique` UNIQUE(`stripePaymentIntentId`)
);
--> statement-breakpoint
CREATE TABLE `twoFAAttempts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`method` enum('totp','sms','email') NOT NULL,
	`code` varchar(10) NOT NULL,
	`isValid` boolean NOT NULL DEFAULT false,
	`ipAddress` varchar(50),
	`userAgent` text,
	`attemptedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `twoFAAttempts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user2FASettings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`isEnabled` boolean NOT NULL DEFAULT false,
	`method` enum('totp','sms','email') NOT NULL DEFAULT 'totp',
	`secret` varchar(255),
	`backupCodes` json DEFAULT '[]',
	`phoneNumber` varchar(20),
	`verifiedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `user2FASettings_id` PRIMARY KEY(`id`),
	CONSTRAINT `user2FASettings_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
CREATE TABLE `userAnalytics` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`totalSessions` int NOT NULL DEFAULT 0,
	`totalMessages` int NOT NULL DEFAULT 0,
	`totalConversations` int NOT NULL DEFAULT 0,
	`averageSessionDuration` int NOT NULL DEFAULT 0,
	`lastActivityAt` timestamp,
	`engagementScore` decimal(5,2) DEFAULT '0',
	`userPattern` varchar(50) DEFAULT 'new_user',
	`churnRisk` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `userAnalytics_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `userModelPreferences` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`model` varchar(50) NOT NULL,
	`usageCount` int NOT NULL DEFAULT 0,
	`totalCost` decimal(15,6) NOT NULL DEFAULT '0',
	`lastUsed` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `userModelPreferences_id` PRIMARY KEY(`id`),
	CONSTRAINT `userModelPreferences_userId_model_unique` UNIQUE(`userId`,`model`)
);
--> statement-breakpoint
CREATE TABLE `userPreferences` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`theme` varchar(50) DEFAULT 'auto',
	`language` varchar(10) DEFAULT 'en',
	`fontSize` varchar(50) DEFAULT 'medium',
	`borderRadius` varchar(50) DEFAULT 'medium',
	`notifications` boolean NOT NULL DEFAULT true,
	`emailNotifications` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `userPreferences_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `userQuotas` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`tier` varchar(50) DEFAULT 'free',
	`messagesUsed` int NOT NULL DEFAULT 0,
	`messagesLimit` int NOT NULL DEFAULT 100,
	`apiCallsUsed` int NOT NULL DEFAULT 0,
	`apiCallsLimit` int NOT NULL DEFAULT 1000,
	`exportsUsed` int NOT NULL DEFAULT 0,
	`exportsLimit` int NOT NULL DEFAULT 10,
	`storageUsed` bigint NOT NULL DEFAULT 0,
	`storageLimit` bigint NOT NULL DEFAULT 1073741824,
	`collaborationsUsed` int NOT NULL DEFAULT 0,
	`collaborationsLimit` int NOT NULL DEFAULT 0,
	`resetDate` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `userQuotas_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `userUsageStats` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`tier` enum('free','starter','pro','enterprise') NOT NULL DEFAULT 'free',
	`videoEditingMinutesThisMonth` int NOT NULL DEFAULT 0,
	`imageGenerationThisMonth` int NOT NULL DEFAULT 0,
	`totalCreditsUsed` int NOT NULL DEFAULT 0,
	`lastResetDate` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`lastActivityDate` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `userUsageStats_id` PRIMARY KEY(`id`),
	CONSTRAINT `userUsageStats_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
ALTER TABLE `conversationShares` RENAME COLUMN `shareToken` TO `shareId`;--> statement-breakpoint
ALTER TABLE `conversationShares` DROP INDEX `conversationShares_shareToken_unique`;--> statement-breakpoint
ALTER TABLE `conversationShares` MODIFY COLUMN `shareId` varchar(100) NOT NULL;--> statement-breakpoint
ALTER TABLE `conversationShares` ADD `ownerId` int NOT NULL;--> statement-breakpoint
ALTER TABLE `conversationShares` ADD `sharedWithUserId` int;--> statement-breakpoint
ALTER TABLE `conversationShares` ADD `permission` varchar(50) DEFAULT 'view';--> statement-breakpoint
ALTER TABLE `conversationShares` ADD `accessCount` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `conversationShares` ADD `isPublic` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `conversationShares` ADD `updatedAt` timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL ON UPDATE CURRENT_TIMESTAMP;--> statement-breakpoint
ALTER TABLE `users` ADD `passwordHash` varchar(255);--> statement-breakpoint
ALTER TABLE `conversationShares` ADD CONSTRAINT `conversationShares_shareId_unique` UNIQUE(`shareId`);--> statement-breakpoint
ALTER TABLE `aiModelUsage` ADD CONSTRAINT `aiModelUsage_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bkashTransactions` ADD CONSTRAINT `bkashTransactions_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bkashTransactions` ADD CONSTRAINT `bkashTransactions_planId_subscriptionPlans_id_fk` FOREIGN KEY (`planId`) REFERENCES `subscriptionPlans`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `nagadTransactions` ADD CONSTRAINT `nagadTransactions_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `nagadTransactions` ADD CONSTRAINT `nagadTransactions_planId_subscriptionPlans_id_fk` FOREIGN KEY (`planId`) REFERENCES `subscriptionPlans`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `paymentHistory` ADD CONSTRAINT `paymentHistory_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `paymentHistory` ADD CONSTRAINT `paymentHistory_planId_subscriptionPlans_id_fk` FOREIGN KEY (`planId`) REFERENCES `subscriptionPlans`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `paymentMethods` ADD CONSTRAINT `paymentMethods_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promptTemplates` ADD CONSTRAINT `promptTemplates_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_paymentHistoryId_paymentHistory_id_fk` FOREIGN KEY (`paymentHistoryId`) REFERENCES `paymentHistory`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rocketTransactions` ADD CONSTRAINT `rocketTransactions_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rocketTransactions` ADD CONSTRAINT `rocketTransactions_planId_subscriptionPlans_id_fk` FOREIGN KEY (`planId`) REFERENCES `subscriptionPlans`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `searchIndex` ADD CONSTRAINT `searchIndex_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `searchIndex` ADD CONSTRAINT `searchIndex_conversationId_conversations_id_fk` FOREIGN KEY (`conversationId`) REFERENCES `conversations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `searchIndex` ADD CONSTRAINT `searchIndex_messageId_messages_id_fk` FOREIGN KEY (`messageId`) REFERENCES `messages`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `stripeTransactions` ADD CONSTRAINT `stripeTransactions_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `stripeTransactions` ADD CONSTRAINT `stripeTransactions_planId_subscriptionPlans_id_fk` FOREIGN KEY (`planId`) REFERENCES `subscriptionPlans`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `twoFAAttempts` ADD CONSTRAINT `twoFAAttempts_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user2FASettings` ADD CONSTRAINT `user2FASettings_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `userAnalytics` ADD CONSTRAINT `userAnalytics_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `userModelPreferences` ADD CONSTRAINT `userModelPreferences_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `userPreferences` ADD CONSTRAINT `userPreferences_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `userQuotas` ADD CONSTRAINT `userQuotas_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `userUsageStats` ADD CONSTRAINT `userUsageStats_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_userId_model` ON `aiModelUsage` (`userId`,`model`);--> statement-breakpoint
CREATE INDEX `idx_model_createdAt` ON `aiModelUsage` (`model`,`createdAt`);--> statement-breakpoint
CREATE INDEX `idx_userId_bkash` ON `bkashTransactions` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_model_date` ON `dailyModelTrend` (`model`,`date`);--> statement-breakpoint
CREATE INDEX `idx_model_cost` ON `modelCostAnalysis` (`model`);--> statement-breakpoint
CREATE INDEX `idx_userId_nagad` ON `nagadTransactions` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_userId_payment_history` ON `paymentHistory` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_gateway_status` ON `paymentHistory` (`gateway`,`status`);--> statement-breakpoint
CREATE INDEX `idx_userId_payment_method` ON `paymentMethods` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_userId_refund` ON `refunds` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_userId_rocket` ON `rocketTransactions` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_userId_stripe` ON `stripeTransactions` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_userId_2fa` ON `twoFAAttempts` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_userId_model_pref` ON `userModelPreferences` (`userId`,`model`);--> statement-breakpoint
CREATE INDEX `idx_userId_usage` ON `userUsageStats` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_tier_usage` ON `userUsageStats` (`tier`);--> statement-breakpoint
ALTER TABLE `conversationShares` ADD CONSTRAINT `conversationShares_ownerId_users_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `conversationShares` ADD CONSTRAINT `conversationShares_sharedWithUserId_users_id_fk` FOREIGN KEY (`sharedWithUserId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT IGNORE INTO `subscriptionPlans` (`name`, `slug`, `description`, `price`, `currency`, `billingCycle`, `features`, `isActive`) VALUES
('Free', 'free', 'Basic chat to get started', 0, 'BDT', 'monthly', '["50 messages/month","One AI personality"]', true),
('Pro', 'pro', 'For regular use', 299, 'BDT', 'monthly', '["1000 messages/month","All AI personalities","Conversation sharing"]', true),
('Premium', 'premium', 'For heavy use', 999, 'BDT', 'monthly', '["3000 messages/month","Custom AI prompts","Priority support"]', true);
