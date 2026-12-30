CREATE TABLE `customer_transactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customerId` int NOT NULL,
	`type` enum('sale','payment','adjustment') NOT NULL,
	`amountFils` int NOT NULL,
	`referenceId` int,
	`note` text,
	`userId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `customer_transactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `supplier_transactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`supplierId` int NOT NULL,
	`type` enum('purchase','payment','adjustment') NOT NULL,
	`amountFils` int NOT NULL,
	`referenceId` int,
	`note` text,
	`userId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `supplier_transactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `customer_transactions_customer_idx` ON `customer_transactions` (`customerId`);--> statement-breakpoint
CREATE INDEX `customer_transactions_created_idx` ON `customer_transactions` (`createdAt`);--> statement-breakpoint
CREATE INDEX `supplier_transactions_supplier_idx` ON `supplier_transactions` (`supplierId`);--> statement-breakpoint
CREATE INDEX `supplier_transactions_created_idx` ON `supplier_transactions` (`createdAt`);