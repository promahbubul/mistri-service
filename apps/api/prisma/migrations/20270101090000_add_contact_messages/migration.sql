-- Messages from the public contact form. Additive only: a new table, nothing dropped.
-- CreateTable
CREATE TABLE `contact_messages` (
    `id` CHAR(36) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `phone` VARCHAR(20) NOT NULL,
    `area` VARCHAR(100) NOT NULL,
    `topic` ENUM('WORKER_SERVICE', 'PRODUCT', 'SHOP_PARTNER', 'ACCOUNT_SUPPORT', 'FEEDBACK') NOT NULL,
    `message` TEXT NOT NULL,
    `status` ENUM('NEW', 'READ', 'DONE') NOT NULL DEFAULT 'NEW',
    `handled_by_id` CHAR(36) NULL,
    `handled_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `contact_messages_status_created_at_idx`(`status`, `created_at`),
    INDEX `contact_messages_handled_by_id_idx`(`handled_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `contact_messages` ADD CONSTRAINT `contact_messages_handled_by_id_fkey` FOREIGN KEY (`handled_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

