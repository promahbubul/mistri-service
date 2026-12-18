-- AlterTable
ALTER TABLE `users` ADD COLUMN `signup_device_id` VARCHAR(128) NULL,
    ADD COLUMN `signup_ip` VARCHAR(45) NULL;

-- AlterTable
ALTER TABLE `otp_codes` ADD COLUMN `device_id` VARCHAR(128) NULL,
    ADD COLUMN `ip` VARCHAR(45) NULL;

-- CreateTable
CREATE TABLE `access_blocks` (
    `id` CHAR(36) NOT NULL,
    `kind` ENUM('PHONE', 'DEVICE', 'IP') NOT NULL,
    `value` VARCHAR(128) NOT NULL,
    `effect` ENUM('BLOCK', 'ALLOW') NOT NULL,
    `reason` ENUM('TOO_MANY_ACCOUNTS', 'TOO_MANY_OTP_DEVICE', 'TOO_MANY_OTP_IP', 'MANUAL') NOT NULL,
    `note` VARCHAR(200) NULL,
    `hits` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `expires_at` DATETIME(3) NULL,
    `created_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `access_blocks_created_at_idx`(`created_at`),
    INDEX `access_blocks_created_by_id_idx`(`created_by_id`),
    UNIQUE INDEX `access_blocks_kind_value_key`(`kind`, `value`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `users_signup_device_id_idx` ON `users`(`signup_device_id`);

-- CreateIndex
CREATE INDEX `otp_codes_device_id_created_at_idx` ON `otp_codes`(`device_id`, `created_at`);

-- CreateIndex
CREATE INDEX `otp_codes_ip_created_at_idx` ON `otp_codes`(`ip`, `created_at`);

-- AddForeignKey
ALTER TABLE `access_blocks` ADD CONSTRAINT `access_blocks_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

