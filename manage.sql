/*
 Navicat Premium Dump SQL

 Source Server         : wuhuhu
 Source Server Type    : MySQL
 Source Server Version : 80037 (8.0.37)
 Source Host           : localhost:3306
 Source Schema         : manage

 Target Server Type    : MySQL
 Target Server Version : 80037 (8.0.37)
 File Encoding         : 65001

 Date: 03/11/2025 18:38:49
*/

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------
-- Table structure for admin
-- ----------------------------
DROP TABLE IF EXISTS `admin`;
CREATE TABLE `admin`  (
  `id` int UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '管理员唯一ID',
  `username` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '登录用户名',
  `password` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '加密后的登录密码（如bcrypt/Argon2）',
  `role` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL DEFAULT 'admin' COMMENT '角色：super_admin=超级管理员，admin=普通管理员，auditor=审计员',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '账号创建时间',
  `last_login_time` datetime NULL DEFAULT NULL COMMENT '最后登录时间',
  `status` tinyint NOT NULL DEFAULT 1 COMMENT '账号状态：0=禁用，1=启用',
  PRIMARY KEY (`id`) USING BTREE,
  UNIQUE INDEX `uk_username`(`username` ASC) USING BTREE
) ENGINE = InnoDB AUTO_INCREMENT = 2 CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '管理员账号表' ROW_FORMAT = Dynamic;

-- ----------------------------
-- Records of admin
-- ----------------------------
INSERT INTO `admin` VALUES (1, 'admin', '$2b$10$e9WQsGQF0Qa/qnGLhPqluucGC8gVFDYsJ/3naHy8.ybVP0mMlmE..', 'super_admin', '2025-11-03 17:41:47', '2025-11-03 18:36:51', 1);

-- ----------------------------
-- Table structure for serial_batch
-- ----------------------------
DROP TABLE IF EXISTS `serial_batch`;
CREATE TABLE `serial_batch`  (
  `id` int UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '批次ID',
  `batch_name` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '批次名称',
  `batch_code` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '批次编码',
  `rule` json NULL DEFAULT NULL COMMENT '生成规则',
  `total_count` int UNSIGNED NOT NULL DEFAULT 0 COMMENT '总数量',
  `used_count` int UNSIGNED NOT NULL DEFAULT 0 COMMENT '已使用数量',
  `status` tinyint NOT NULL DEFAULT 1 COMMENT '批次状态：0=无效，1=有效',
  `admin_id` int UNSIGNED NULL DEFAULT NULL COMMENT '创建管理员ID',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`) USING BTREE,
  UNIQUE INDEX `uk_batch_code`(`batch_code` ASC) USING BTREE,
  INDEX `idx_admin_id`(`admin_id` ASC) USING BTREE,
  CONSTRAINT `fk_batch_admin` FOREIGN KEY (`admin_id`) REFERENCES `admin` (`id`) ON DELETE SET NULL ON UPDATE RESTRICT
) ENGINE = InnoDB CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '序列号批次表' ROW_FORMAT = Dynamic;

-- ----------------------------
-- Table structure for serial_number
-- ----------------------------
DROP TABLE IF EXISTS `serial_number`;
CREATE TABLE `serial_number`  (
  `id` int UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '序列号记录ID',
  `serial_code` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '唯一序列号（用户输入验证的核心）',
  `batch_id` int UNSIGNED NULL DEFAULT NULL COMMENT '所属批次ID',
  `activation_time` datetime NULL DEFAULT NULL COMMENT '激活时间（未激活则为NULL）',
  `expire_time` datetime NULL DEFAULT NULL COMMENT '激活有效期',
  `max_activations` int UNSIGNED NULL DEFAULT 1 COMMENT '最大激活次数',
  `activation_count` int UNSIGNED NOT NULL DEFAULT 0 COMMENT '当前激活次数',
  `max_devices` int UNSIGNED NULL DEFAULT 1 COMMENT '最大绑定设备数量',
  `bound_devices` json NULL DEFAULT NULL COMMENT '已绑定设备列表',
  `admin_id` int UNSIGNED NULL DEFAULT NULL COMMENT '创建该序列号的管理员ID（关联admin表）',
  `status` tinyint NOT NULL DEFAULT 1 COMMENT '序列号状态：0=无效，1=有效，2=已激活，3=适配中，4=已冻结',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '管理员备注（如批次、用途）',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`) USING BTREE,
  UNIQUE INDEX `uk_serial_code`(`serial_code` ASC) USING BTREE,
  INDEX `idx_batch_id`(`batch_id` ASC) USING BTREE,
  INDEX `idx_admin_id`(`admin_id` ASC) USING BTREE,
  CONSTRAINT `fk_serial_batch` FOREIGN KEY (`batch_id`) REFERENCES `serial_batch` (`id`) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT `fk_serial_admin` FOREIGN KEY (`admin_id`) REFERENCES `admin` (`id`) ON DELETE SET NULL ON UPDATE RESTRICT
) ENGINE = InnoDB AUTO_INCREMENT = 2 CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '序列号核心数据表' ROW_FORMAT = Dynamic;

-- ----------------------------
-- Table structure for serial_status_log
-- ----------------------------
DROP TABLE IF EXISTS `serial_status_log`;
CREATE TABLE `serial_status_log`  (
  `id` int UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '日志ID',
  `serial_id` int UNSIGNED NOT NULL COMMENT '序列号ID',
  `serial_code` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '序列号',
  `old_status` tinyint NOT NULL COMMENT '旧状态',
  `new_status` tinyint NOT NULL COMMENT '新状态',
  `operator` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '操作人',
  `ip` varchar(45) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '操作IP',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '备注',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`) USING BTREE,
  INDEX `idx_serial_id`(`serial_id` ASC) USING BTREE,
  INDEX `idx_serial_code`(`serial_code` ASC) USING BTREE,
  CONSTRAINT `fk_log_serial` FOREIGN KEY (`serial_id`) REFERENCES `serial_number` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE = InnoDB CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '序列号状态变更日志表' ROW_FORMAT = Dynamic;

-- ----------------------------
-- Table structure for activation_strategy
-- ----------------------------
DROP TABLE IF EXISTS `activation_strategy`;
CREATE TABLE `activation_strategy`  (
  `id` int UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '策略ID',
  `name` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '策略名称',
  `type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '策略类型：online=在线激活，offline=离线激活',
  `rules` json NULL DEFAULT NULL COMMENT '验证规则',
  `status` tinyint NOT NULL DEFAULT 1 COMMENT '状态：0=禁用，1=启用',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`) USING BTREE
) ENGINE = InnoDB CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '激活策略配置表' ROW_FORMAT = Dynamic;

-- ----------------------------
-- Table structure for activation_log
-- ----------------------------
DROP TABLE IF EXISTS `activation_log`;
CREATE TABLE `activation_log`  (
  `id` int UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '日志ID',
  `serial_id` int UNSIGNED NOT NULL COMMENT '序列号ID',
  `serial_code` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL COMMENT '序列号',
  `device_info` json NULL DEFAULT NULL COMMENT '设备信息',
  `ip` varchar(45) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '激活IP',
  `region` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '激活地区',
  `status` tinyint NOT NULL COMMENT '激活状态：0=失败，1=成功',
  `message` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL DEFAULT NULL COMMENT '激活信息',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`) USING BTREE,
  INDEX `idx_serial_id`(`serial_id` ASC) USING BTREE,
  INDEX `idx_serial_code`(`serial_code` ASC) USING BTREE,
  INDEX `idx_create_time`(`create_time` ASC) USING BTREE,
  CONSTRAINT `fk_activation_log_serial` FOREIGN KEY (`serial_id`) REFERENCES `serial_number` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE = InnoDB CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '激活日志表' ROW_FORMAT = Dynamic;

-- ----------------------------
-- Records of serial_number
-- ----------------------------
INSERT INTO `serial_number` VALUES (1, 'ABC123', NULL, '2025-11-03 18:25:56', NULL, 1, 1, 1, NULL, 1, 2, '批次A', '2025-11-03 18:22:21', '2025-11-03 18:25:56');

SET FOREIGN_KEY_CHECKS = 1;
