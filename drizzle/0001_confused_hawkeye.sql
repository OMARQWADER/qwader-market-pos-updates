CREATE TABLE `audit_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int,
	`action` varchar(100) NOT NULL,
	`entityType` varchar(80) NOT NULL,
	`entityId` int,
	`beforeData` text,
	`afterData` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `cash_movements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`shiftId` int,
	`type` enum('sale','return','expense','withdrawal','deposit','opening') NOT NULL,
	`amountFils` int NOT NULL,
	`referenceId` int,
	`note` text,
	`userId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `cash_movements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `categories_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `customers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(160) NOT NULL,
	`phone` varchar(40),
	`balanceFils` int NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `customers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `expenses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`category` varchar(80) NOT NULL,
	`amountFils` int NOT NULL,
	`notes` text,
	`userId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `expenses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `inventory_batches` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`supplierId` int,
	`batchNumber` varchar(100),
	`expiryDate` timestamp,
	`unitCostFils` int NOT NULL,
	`receivedQuantity` decimal(14,3) NOT NULL,
	`remainingQuantity` decimal(14,3) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_batches_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `inventory_movements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`batchId` int,
	`type` enum('purchase','sale','return','waste','count','adjustment') NOT NULL,
	`quantity` decimal(14,3) NOT NULL,
	`unitCostFils` int,
	`referenceType` varchar(40),
	`referenceId` int,
	`reason` varchar(240),
	`userId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_movements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `owner_transactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`type` enum('deposit','withdrawal') NOT NULL,
	`amountFils` int NOT NULL,
	`note` text,
	`userId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `owner_transactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `product_barcodes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`barcode` varchar(80) NOT NULL,
	`isPrimary` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `product_barcodes_id` PRIMARY KEY(`id`),
	CONSTRAINT `product_barcodes_barcode_unique` UNIQUE(`barcode`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(240) NOT NULL,
	`imageUrl` varchar(600),
	`categoryId` int,
	`supplierId` int,
	`unit` varchar(32) NOT NULL DEFAULT 'piece',
	`purchasePriceFils` int NOT NULL DEFAULT 0,
	`salePriceFils` int NOT NULL DEFAULT 0,
	`wholesalePriceFils` int,
	`stockQuantity` decimal(14,3) NOT NULL DEFAULT '0',
	`minStock` decimal(14,3) NOT NULL DEFAULT '0',
	`maxStock` decimal(14,3),
	`reorderPoint` decimal(14,3),
	`expiryDate` timestamp,
	`batchNumber` varchar(100),
	`notes` text,
	`isActive` boolean NOT NULL DEFAULT true,
	`archivedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `products_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `purchase_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`purchaseId` int NOT NULL,
	`productId` int NOT NULL,
	`quantity` decimal(14,3) NOT NULL,
	`unitCostFils` int NOT NULL,
	`lineTotalFils` int NOT NULL,
	`batchId` int,
	CONSTRAINT `purchase_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `purchases` (
	`id` int AUTO_INCREMENT NOT NULL,
	`supplierId` int,
	`invoiceNumber` varchar(80),
	`totalFils` int NOT NULL,
	`paidFils` int NOT NULL DEFAULT 0,
	`dueFils` int NOT NULL DEFAULT 0,
	`status` enum('received','cancelled') NOT NULL DEFAULT 'received',
	`notes` text,
	`userId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `purchases_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `return_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`returnId` int NOT NULL,
	`saleItemId` int NOT NULL,
	`productId` int NOT NULL,
	`quantity` decimal(14,3) NOT NULL,
	`amountFils` int NOT NULL,
	CONSTRAINT `return_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `returns` (
	`id` int AUTO_INCREMENT NOT NULL,
	`saleId` int NOT NULL,
	`refundFils` int NOT NULL,
	`refundMethod` enum('cash','cliq','card','credit','other') NOT NULL,
	`reason` text,
	`userId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `returns_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sale_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`saleId` int NOT NULL,
	`productId` int NOT NULL,
	`quantity` decimal(14,3) NOT NULL,
	`unitPriceFils` int NOT NULL,
	`discountFils` int NOT NULL DEFAULT 0,
	`lineTotalFils` int NOT NULL,
	`unitCostFils` int NOT NULL DEFAULT 0,
	`costFils` int NOT NULL DEFAULT 0,
	CONSTRAINT `sale_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sales` (
	`id` int AUTO_INCREMENT NOT NULL,
	`invoiceNumber` varchar(40) NOT NULL,
	`customerId` int,
	`cashierId` int NOT NULL,
	`subtotalFils` int NOT NULL,
	`discountFils` int NOT NULL DEFAULT 0,
	`totalFils` int NOT NULL,
	`costFils` int NOT NULL DEFAULT 0,
	`profitFils` int NOT NULL DEFAULT 0,
	`paymentMethod` enum('cash','cliq','card','credit','other') NOT NULL,
	`paidFils` int NOT NULL DEFAULT 0,
	`changeFils` int NOT NULL DEFAULT 0,
	`status` enum('completed','voided','returned') NOT NULL DEFAULT 'completed',
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sales_id` PRIMARY KEY(`id`),
	CONSTRAINT `sales_invoice_unique` UNIQUE(`invoiceNumber`)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`key` varchar(120) NOT NULL,
	`value` text,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `settings_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `shifts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`openingAmountFils` int NOT NULL,
	`closingAmountFils` int,
	`expectedAmountFils` int,
	`differenceFils` int,
	`status` enum('open','closed') NOT NULL DEFAULT 'open',
	`openedAt` timestamp NOT NULL DEFAULT (now()),
	`closedAt` timestamp,
	CONSTRAINT `shifts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(160) NOT NULL,
	`phone` varchar(40),
	`notes` text,
	`balanceFils` int NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `suppliers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `waste` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`quantity` decimal(14,3) NOT NULL,
	`reason` varchar(120) NOT NULL,
	`lossFils` int NOT NULL,
	`userId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `waste_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `audit_logs_created_idx` ON `audit_logs` (`createdAt`);--> statement-breakpoint
CREATE INDEX `cash_movements_shift_idx` ON `cash_movements` (`shiftId`);--> statement-breakpoint
CREATE INDEX `cash_movements_created_idx` ON `cash_movements` (`createdAt`);--> statement-breakpoint
CREATE INDEX `customers_name_idx` ON `customers` (`name`);--> statement-breakpoint
CREATE INDEX `expenses_created_idx` ON `expenses` (`createdAt`);--> statement-breakpoint
CREATE INDEX `inventory_batches_product_idx` ON `inventory_batches` (`productId`);--> statement-breakpoint
CREATE INDEX `inventory_batches_expiry_idx` ON `inventory_batches` (`expiryDate`);--> statement-breakpoint
CREATE INDEX `inventory_movements_product_idx` ON `inventory_movements` (`productId`);--> statement-breakpoint
CREATE INDEX `inventory_movements_created_idx` ON `inventory_movements` (`createdAt`);--> statement-breakpoint
CREATE INDEX `product_barcodes_product_idx` ON `product_barcodes` (`productId`);--> statement-breakpoint
CREATE INDEX `products_name_idx` ON `products` (`name`);--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`categoryId`);--> statement-breakpoint
CREATE INDEX `products_stock_idx` ON `products` (`stockQuantity`);--> statement-breakpoint
CREATE INDEX `purchase_items_purchase_idx` ON `purchase_items` (`purchaseId`);--> statement-breakpoint
CREATE INDEX `purchases_supplier_idx` ON `purchases` (`supplierId`);--> statement-breakpoint
CREATE INDEX `purchases_created_idx` ON `purchases` (`createdAt`);--> statement-breakpoint
CREATE INDEX `sale_items_sale_idx` ON `sale_items` (`saleId`);--> statement-breakpoint
CREATE INDEX `sale_items_product_idx` ON `sale_items` (`productId`);--> statement-breakpoint
CREATE INDEX `sales_created_idx` ON `sales` (`createdAt`);--> statement-breakpoint
CREATE INDEX `sales_cashier_idx` ON `sales` (`cashierId`);--> statement-breakpoint
CREATE INDEX `shifts_user_status_idx` ON `shifts` (`userId`,`status`);--> statement-breakpoint
CREATE INDEX `suppliers_name_idx` ON `suppliers` (`name`);