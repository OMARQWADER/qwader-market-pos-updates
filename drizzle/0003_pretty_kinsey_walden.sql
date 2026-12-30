CREATE TABLE `stocktake_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`stocktakeId` int NOT NULL,
	`productId` int NOT NULL,
	`expectedQuantity` decimal(14,3) NOT NULL,
	`actualQuantity` decimal(14,3),
	`differenceQuantity` decimal(14,3),
	`countedAt` timestamp,
	CONSTRAINT `stocktake_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stocktakes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`periodType` enum('daily','weekly','monthly','yearly','custom') NOT NULL,
	`startDate` timestamp NOT NULL,
	`endDate` timestamp NOT NULL,
	`status` enum('draft','completed','cancelled') NOT NULL DEFAULT 'draft',
	`notes` text,
	`userId` int NOT NULL,
	`completedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `stocktakes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `stocktake_items_stocktake_idx` ON `stocktake_items` (`stocktakeId`);--> statement-breakpoint
CREATE INDEX `stocktake_items_product_idx` ON `stocktake_items` (`productId`);--> statement-breakpoint
CREATE INDEX `stocktakes_period_idx` ON `stocktakes` (`periodType`,`startDate`);--> statement-breakpoint
CREATE INDEX `stocktakes_status_idx` ON `stocktakes` (`status`);