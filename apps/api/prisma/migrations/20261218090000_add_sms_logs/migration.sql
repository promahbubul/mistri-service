-- CreateTable
CREATE TABLE `sms_logs` (
    `id` CHAR(36) NOT NULL,
    `phone` VARCHAR(20) NOT NULL,
    `purpose` ENUM('OTP_REGISTER', 'OTP_RESET_PASSWORD', 'TEST') NOT NULL,
    `status` ENUM('SENT', 'FAILED') NOT NULL,
    `provider_code` INTEGER NULL,
    `cost` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `verified_at` DATETIME(3) NULL,
    `sent_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `sms_logs_created_at_idx`(`created_at`),
    INDEX `sms_logs_phone_purpose_created_at_idx`(`phone`, `purpose`, `created_at`),
    INDEX `sms_logs_sent_by_id_idx`(`sent_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `sms_logs` ADD CONSTRAINT `sms_logs_sent_by_id_fkey` FOREIGN KEY (`sent_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

