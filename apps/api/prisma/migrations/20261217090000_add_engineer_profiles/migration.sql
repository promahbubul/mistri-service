-- CreateTable
CREATE TABLE `engineer_profiles` (
    `worker_id` CHAR(36) NOT NULL,
    `degree` VARCHAR(100) NOT NULL,
    `institution` VARCHAR(150) NOT NULL,
    `passing_year` SMALLINT UNSIGNED NOT NULL,
    `membership_no` VARCHAR(50) NULL,
    `certificate_key` VARCHAR(255) NOT NULL,
    `consultation_fee` INTEGER UNSIGNED NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`worker_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `engineer_profiles` ADD CONSTRAINT `engineer_profiles_worker_id_fkey` FOREIGN KEY (`worker_id`) REFERENCES `workers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

