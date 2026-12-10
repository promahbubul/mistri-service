-- AlterTable
ALTER TABLE `commission_settlements` ADD COLUMN `proof_key` VARCHAR(255) NULL,
    ADD COLUMN `sender_account` VARCHAR(64) NULL,
    MODIFY `method` ENUM('CASH', 'BKASH', 'NAGAD', 'ROCKET', 'BANK_TRANSFER') NOT NULL;

-- AlterTable
ALTER TABLE `payments` ADD COLUMN `proof_key` VARCHAR(255) NULL,
    ADD COLUMN `sender_account` VARCHAR(64) NULL,
    MODIFY `method` ENUM('CASH', 'BKASH', 'NAGAD', 'ROCKET', 'BANK_TRANSFER') NOT NULL;
