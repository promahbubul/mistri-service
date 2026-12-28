-- Stores the shop's products come from (ours and others). Additive only: no column is dropped.

-- CreateTable
CREATE TABLE `stores` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name_bn` VARCHAR(100) NOT NULL,
    `owner_name` VARCHAR(100) NULL,
    `phone` VARCHAR(20) NULL,
    `address` VARCHAR(255) NULL,
    `note` VARCHAR(255) NULL,
    `is_own` BOOLEAN NOT NULL DEFAULT false,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `stores_name_bn_key`(`name_bn`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Our own shop: every product that exists today is sold from it.
INSERT INTO `stores` (`name_bn`, `is_own`, `is_active`, `created_at`, `updated_at`)
VALUES ('নিজের দোকান', true, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3));

-- products: store (filled with our shop, then required) and an optional cost price
ALTER TABLE `products` ADD COLUMN `store_id` INTEGER NULL,
    ADD COLUMN `cost_price` INTEGER UNSIGNED NULL;
UPDATE `products` SET `store_id` = (SELECT `id` FROM `stores` WHERE `is_own` = true LIMIT 1);
ALTER TABLE `products` MODIFY `store_id` INTEGER NOT NULL;
CREATE INDEX `products_store_id_idx` ON `products`(`store_id`);
ALTER TABLE `products` ADD CONSTRAINT `products_store_id_fkey` FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- order_items: the store and cost price at order time. Past lines get their product's store and
-- no cost price (it was never recorded), so they count as sales with an unknown profit.
ALTER TABLE `order_items` ADD COLUMN `store_id` INTEGER NULL,
    ADD COLUMN `unit_cost` INTEGER UNSIGNED NULL;
UPDATE `order_items` `oi` JOIN `products` `p` ON `p`.`id` = `oi`.`product_id` SET `oi`.`store_id` = `p`.`store_id`;
ALTER TABLE `order_items` MODIFY `store_id` INTEGER NOT NULL;
CREATE INDEX `order_items_store_id_idx` ON `order_items`(`store_id`);
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_store_id_fkey` FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
