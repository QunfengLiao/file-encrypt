-- Scheme one: apply to the CSP database.

CREATE TABLE `ml_cloud_package` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `scheme_type` VARCHAR(16) NOT NULL,
  `share_code` VARCHAR(64) NOT NULL,
  `version_no` INT UNSIGNED NOT NULL,
  `params_id` VARCHAR(64) NOT NULL,
  `object_key` VARCHAR(64) NOT NULL,
  `cipher_bytes` BIGINT UNSIGNED NOT NULL,
  `cipher_hash` CHAR(64) NOT NULL,
  `ct_header` MEDIUMBLOB NOT NULL,
  `manifest_json` JSON NOT NULL,
  `manifest_hash` CHAR(64) NOT NULL,
  `status` VARCHAR(12) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_package_code` (`share_code`),
  UNIQUE KEY `uk_package_object` (`object_key`),
  CHECK (`status` IN ('READY','REVOKED') AND `version_no` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `ml_cloud_open_history` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `scheme_type` VARCHAR(16) NOT NULL,
  `subject_ref` VARCHAR(64) NOT NULL,
  `share_code` VARCHAR(64) NOT NULL,
  `version_no` INT UNSIGNED NOT NULL,
  `first_opened_at` DATETIME NOT NULL,
  `last_opened_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_open_subject_code_version` (`subject_ref`,`share_code`,`version_no`),
  KEY `ix_open_recent` (`subject_ref`,`scheme_type`,`last_opened_at`,`id`),
  KEY `ix_open_code_scheme` (`share_code`,`scheme_type`),
  CHECK (`last_opened_at` >= `first_opened_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- 云端以随机版本标识存放不可覆盖的密文。患者与医学属性不进入本表。
CREATE TABLE `ml_cloud_archive` (
  `rid` CHAR(36) NOT NULL,
  `headers` JSON NOT NULL,
  `cipher` MEDIUMBLOB NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`rid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
