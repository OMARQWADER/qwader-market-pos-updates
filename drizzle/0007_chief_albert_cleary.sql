ALTER TABLE `customer_transactions` ADD `creditCategory` enum('cards','tobacco','other') DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE `customers` ADD `creditLimitFils` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `creditCategory` enum('cards','tobacco','other') DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE `sale_items` ADD `creditCategory` enum('cards','tobacco','other') DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE `suppliers` ADD `productCategory` varchar(120);