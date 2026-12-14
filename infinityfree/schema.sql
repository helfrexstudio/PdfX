-- Helfrex PDF Kitabxanası - MySQL Veritabanı Şeması (InfinityFree)
-- phpMyAdmin üzerinden "Import / İçe Aktar" sekmesinden çalıştırın.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS `books` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(255) NOT NULL,
  `grade` TINYINT UNSIGNED NOT NULL,
  `subject` VARCHAR(100) NOT NULL,
  `book_type` VARCHAR(50) NOT NULL,
  `pdf_path` VARCHAR(500) NOT NULL,
  `cover_path` VARCHAR(500) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_books_filter` (`grade`, `subject`, `book_type`),
  INDEX `idx_books_title` (`title`(100)),
  INDEX `idx_books_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
