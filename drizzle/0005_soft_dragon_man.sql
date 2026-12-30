CREATE TABLE `purchase_return_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`returnId` int NOT NULL,
	`purchaseItemId` int,
	`productId` int NOT NULL,
	`quantity` decimal(14,3) NOT NULL,
	`amountFils` int NOT NULL,
	CONSTRAINT `purchase_return_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `purchase_returns` (
	`id` int AUTO_INCREMENT NOT NULL,
	`purchaseId` int,
	`supplierId` int,
	`refundFils` int NOT NULL,
	`reason` text,
	`userId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `purchase_returns_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `purchase_returns_purchase_idx` ON `purchase_returns` (`purchaseId`);--> statement-breakpoint
CREATE INDEX `purchase_returns_supplier_idx` ON `purchase_returns` (`supplierId`);