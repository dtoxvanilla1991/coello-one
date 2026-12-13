CREATE TABLE `inventory_adjustments` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`inventory_item_id` bigint unsigned NOT NULL,
	`previous_on_hand` int unsigned NOT NULL,
	`new_on_hand` int unsigned NOT NULL,
	`reserved_at_change` int unsigned NOT NULL,
	`operator` varchar(64) NOT NULL,
	`reason` varchar(255) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_adjustments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `inventory_adjustments` ADD CONSTRAINT `inventory_adjustments_inventory_item_id_inventory_items_id_fk` FOREIGN KEY (`inventory_item_id`) REFERENCES `inventory_items`(`id`) ON DELETE restrict ON UPDATE no action;