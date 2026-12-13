CREATE TABLE `checkout_attempt_items` (
	`attempt_id` char(36) NOT NULL,
	`inventory_item_id` bigint unsigned NOT NULL,
	`quantity` int unsigned NOT NULL,
	CONSTRAINT `checkout_attempt_items_unique` UNIQUE(`attempt_id`,`inventory_item_id`),
	CONSTRAINT `checkout_attempt_items_quantity_check` CHECK(`checkout_attempt_items`.`quantity` > 0)
);
--> statement-breakpoint
CREATE TABLE `checkout_attempts` (
	`id` char(36) NOT NULL,
	`request_json` text NOT NULL,
	`session_params_json` text NOT NULL,
	`session_id` varchar(255),
	`state` enum('held','paid') NOT NULL DEFAULT 'held',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `checkout_attempts_id` PRIMARY KEY(`id`),
	CONSTRAINT `checkout_attempts_session_id_unique` UNIQUE(`session_id`)
);
--> statement-breakpoint
ALTER TABLE `checkout_attempt_items` ADD CONSTRAINT `checkout_attempt_items_attempt_id_checkout_attempts_id_fk` FOREIGN KEY (`attempt_id`) REFERENCES `checkout_attempts`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `checkout_attempt_items` ADD CONSTRAINT `checkout_attempt_items_inventory_item_id_inventory_items_id_fk` FOREIGN KEY (`inventory_item_id`) REFERENCES `inventory_items`(`id`) ON DELETE restrict ON UPDATE no action;