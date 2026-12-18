-- Additive: a new MANAGER value at the end of users.role (existing rows keep their value).
ALTER TABLE `users` MODIFY `role` ENUM('CUSTOMER', 'WORKER', 'ADMIN', 'MANAGER') NOT NULL DEFAULT 'CUSTOMER';
