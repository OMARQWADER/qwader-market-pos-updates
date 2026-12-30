ALTER TABLE `cash_movements` ADD `cashRegister` enum('other','cards','tobacco') DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE `shifts` ADD `openingOtherFils` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shifts` ADD `openingCardsFils` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shifts` ADD `openingTobaccoFils` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shifts` ADD `closingOtherFils` int;--> statement-breakpoint
ALTER TABLE `shifts` ADD `closingCardsFils` int;--> statement-breakpoint
ALTER TABLE `shifts` ADD `closingTobaccoFils` int;