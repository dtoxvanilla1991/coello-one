CREATE TABLE `inventory_items` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`product_id` bigint unsigned NOT NULL,
	`fit` enum('male','female','unisex') NOT NULL,
	`color` varchar(64) NOT NULL,
	`size` varchar(64) NOT NULL,
	`on_hand` int unsigned NOT NULL DEFAULT 0,
	`reserved` int unsigned NOT NULL DEFAULT 0,
	`active` tinyint NOT NULL DEFAULT 1,
	`updated_at` timestamp DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `inventory_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventory_items_variant_unique` UNIQUE(`product_id`,`fit`,`color`,`size`),
	CONSTRAINT `inventory_items_reserved_check` CHECK(`inventory_items`.`reserved` <= `inventory_items`.`on_hand`),
	CONSTRAINT `inventory_items_active_check` CHECK(`inventory_items`.`active` IN (0, 1))
);
--> statement-breakpoint
ALTER TABLE `inventory_items` ADD CONSTRAINT `inventory_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE restrict ON UPDATE no action;