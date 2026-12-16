ALTER TABLE `checkout_attempt_items`
  DROP INDEX `checkout_attempt_items_unique`,
  ADD PRIMARY KEY (`attempt_id`, `inventory_item_id`);