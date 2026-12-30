CREATE TABLE `product_locations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`warehouse` varchar(120) NOT NULL DEFAULT 'المحل',
	`shelf` varchar(120),
	`bin` varchar(120),
	`quantity` decimal(14,3) NOT NULL DEFAULT '0',
	CONSTRAINT `product_locations_id` PRIMARY KEY(`id`),
	CONSTRAINT `product_location_unique` UNIQUE(`productId`,`warehouse`,`shelf`,`bin`)
);
--> statement-breakpoint
CREATE TABLE `product_price_tiers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`name` varchar(40) NOT NULL,
	`unitQuantity` decimal(14,3) NOT NULL DEFAULT '1',
	`priceFils` int NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `product_price_tiers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `promotion_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`promotionId` int NOT NULL,
	`productId` int NOT NULL,
	CONSTRAINT `promotion_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `promotions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(160) NOT NULL,
	`type` enum('buy_get','fixed_price','percent') NOT NULL,
	`buyQuantity` decimal(14,3),
	`getQuantity` decimal(14,3),
	`valueFils` int,
	`startsAt` timestamp,
	`endsAt` timestamp,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `promotions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `purchase_attachments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`purchaseId` int NOT NULL,
	`fileName` varchar(240) NOT NULL,
	`mimeType` varchar(120) NOT NULL,
	`fileData` text NOT NULL,
	`ocrText` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `purchase_attachments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `supplier_price_history` (
	`id` int AUTO_INCREMENT NOT NULL,
	`supplierId` int,
	`productId` int NOT NULL,
	`purchaseId` int,
	`unitCostFils` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `supplier_price_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `products` MODIFY COLUMN `imageUrl` text;--> statement-breakpoint
ALTER TABLE `purchases` ADD `ocrText` text;--> statement-breakpoint
CREATE INDEX `price_tiers_product_idx` ON `product_price_tiers` (`productId`);--> statement-breakpoint
CREATE INDEX `promotion_items_promotion_idx` ON `promotion_items` (`promotionId`);--> statement-breakpoint
CREATE INDEX `promotion_items_product_idx` ON `promotion_items` (`productId`);--> statement-breakpoint
CREATE INDEX `purchase_attachments_purchase_idx` ON `purchase_attachments` (`purchaseId`);--> statement-breakpoint
CREATE INDEX `supplier_price_product_idx` ON `supplier_price_history` (`productId`);--> statement-breakpoint
CREATE INDEX `supplier_price_supplier_idx` ON `supplier_price_history` (`supplierId`);