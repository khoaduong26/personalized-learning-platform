-- MySQL dump 10.13  Distrib 8.0.45, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: tlcn_flyway_export
-- ------------------------------------------------------
-- Server version	8.0.45

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `answer_selected_options`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `answer_selected_options` (
  `answer_id` bigint NOT NULL,
  `option_id` bigint NOT NULL,
  PRIMARY KEY (`answer_id`,`option_id`),
  KEY `FKhs90c9ssmhft40q82k526rtdx` (`option_id`),
  CONSTRAINT `FKetvmljhlobglpxck1vwnb6mo2` FOREIGN KEY (`answer_id`) REFERENCES `multiple_choice_answers` (`id`),
  CONSTRAINT `FKhs90c9ssmhft40q82k526rtdx` FOREIGN KEY (`option_id`) REFERENCES `question_options` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `assessment_attempts`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `assessment_attempts` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `started_at` datetime(6) NOT NULL,
  `status` enum('IN_PROGRESS','SUBMITTED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `submitted_at` datetime(6) DEFAULT NULL,
  `assessment_id` bigint DEFAULT NULL,
  `learning_step_id` bigint DEFAULT NULL,
  `student_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FK82558btrx0bb6s1ryii2106ya` (`assessment_id`),
  KEY `FKaiyet9jfq3mm8qiwp92gk9mxi` (`learning_step_id`),
  KEY `FKbw0xjep5fvfdp7mo4fp4flmae` (`student_id`),
  CONSTRAINT `FK82558btrx0bb6s1ryii2106ya` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`),
  CONSTRAINT `FKaiyet9jfq3mm8qiwp92gk9mxi` FOREIGN KEY (`learning_step_id`) REFERENCES `learning_steps` (`id`),
  CONSTRAINT `FKbw0xjep5fvfdp7mo4fp4flmae` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `assessment_classrooms`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `assessment_classrooms` (
  `assessment_id` bigint NOT NULL,
  `classroom_id` bigint NOT NULL,
  KEY `FK30iy38ml6gwj0lxoky47ojd9n` (`classroom_id`),
  KEY `FKcinykqdl5dyq3ul6k710odyha` (`assessment_id`),
  CONSTRAINT `FK30iy38ml6gwj0lxoky47ojd9n` FOREIGN KEY (`classroom_id`) REFERENCES `classrooms` (`id`),
  CONSTRAINT `FKcinykqdl5dyq3ul6k710odyha` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `assessment_questions`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `assessment_questions` (
  `assessment_id` bigint NOT NULL,
  `question_id` bigint NOT NULL,
  `display_order` int NOT NULL,
  PRIMARY KEY (`assessment_id`,`display_order`),
  KEY `FK31e26g9p042t6hcd6jmmhti0n` (`question_id`),
  CONSTRAINT `FK31e26g9p042t6hcd6jmmhti0n` FOREIGN KEY (`question_id`) REFERENCES `questions` (`id`),
  CONSTRAINT `FKljemcscn19ij7kysiqewaqp88` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`),
  CONSTRAINT `assessment_questions_chk_1` CHECK ((`display_order` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `assessments`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `assessments` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `deleted` bit(1) DEFAULT NULL,
  `duration_minutes` int DEFAULT NULL,
  `max_attempts` int DEFAULT NULL,
  `published` bit(1) NOT NULL,
  `title` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` enum('DIAGNOSTIC','PERIODIC','PRACTICE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `source_assessment_id` bigint DEFAULT NULL,
  `teacher_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FKp1ijxk96aomt9wu3tq7hhjy74` (`source_assessment_id`),
  KEY `FKnso6tu70d6ot6gu1txlvbfj6j` (`teacher_id`),
  CONSTRAINT `FKnso6tu70d6ot6gu1txlvbfj6j` FOREIGN KEY (`teacher_id`) REFERENCES `teachers` (`id`),
  CONSTRAINT `FKp1ijxk96aomt9wu3tq7hhjy74` FOREIGN KEY (`source_assessment_id`) REFERENCES `assessments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `classroom_students`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `classroom_students` (
  `student_id` bigint NOT NULL,
  `classroom_id` bigint NOT NULL,
  PRIMARY KEY (`student_id`,`classroom_id`),
  KEY `FK85nfkekdv4317cmadkdvirn58` (`classroom_id`),
  CONSTRAINT `FK85nfkekdv4317cmadkdvirn58` FOREIGN KEY (`classroom_id`) REFERENCES `classrooms` (`id`),
  CONSTRAINT `FK97yxvnelq1jorvhaxw3l2omkq` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `classroom_subject_assignments`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `classroom_subject_assignments` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `classroom_id` bigint NOT NULL,
  `subject_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_classroom_subject_assignment` (`classroom_id`,`subject_id`),
  KEY `FKlb3v7qq6tc36q00wpy84dt8l0` (`subject_id`),
  CONSTRAINT `FKihu4dnhd6slvfig50420pybd0` FOREIGN KEY (`classroom_id`) REFERENCES `classrooms` (`id`),
  CONSTRAINT `FKlb3v7qq6tc36q00wpy84dt8l0` FOREIGN KEY (`subject_id`) REFERENCES `subjects` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `classrooms`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `classrooms` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `school_year` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `teacher_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FKbyl3mbf2j46aa8i242b6gxjg1` (`teacher_id`),
  CONSTRAINT `FKbyl3mbf2j46aa8i242b6gxjg1` FOREIGN KEY (`teacher_id`) REFERENCES `teachers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `fill_blank_answers`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `fill_blank_answers` (
  `id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `FKtfny3g427e9n0cgh8kh47akjl` FOREIGN KEY (`id`) REFERENCES `student_answers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `fill_blank_questions`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `fill_blank_questions` (
  `case_sensitive` bit(1) NOT NULL,
  `id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `FK4bag5s4h3vxwjekmgfttf8xyr` FOREIGN KEY (`id`) REFERENCES `questions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `knowledge_gaps`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `knowledge_gaps` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `identified_at` datetime(6) NOT NULL,
  `priority` enum('HIGH','LOW','MEDIUM') COLLATE utf8mb4_unicode_ci NOT NULL,
  `root_cause` text COLLATE utf8mb4_unicode_ci,
  `status` enum('IDENTIFIED','IN_REMEDIATION','RESOLVED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `lesson_id` bigint NOT NULL,
  `student_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FKldvvxbemw57lwm7prjxqhyje5` (`lesson_id`),
  KEY `FK5xt4c0o8mow8ff87bfc5dk2sw` (`student_id`),
  CONSTRAINT `FK5xt4c0o8mow8ff87bfc5dk2sw` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `FKldvvxbemw57lwm7prjxqhyje5` FOREIGN KEY (`lesson_id`) REFERENCES `lessons` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `knowledge_mastery`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `knowledge_mastery` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `confidence_score` double NOT NULL,
  `last_updated` datetime(6) NOT NULL,
  `mastery_level` enum('BEGINNING','DEVELOPING','MASTERED','NOT_STARTED','PROFICIENT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `mastery_score` double NOT NULL,
  `lesson_id` bigint NOT NULL,
  `student_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKqt1l47a6d451vldgf78w31cts` (`student_id`,`lesson_id`),
  KEY `FK57ogtrxhl0s6pyyaov7kry0w4` (`lesson_id`),
  CONSTRAINT `FK57ogtrxhl0s6pyyaov7kry0w4` FOREIGN KEY (`lesson_id`) REFERENCES `lessons` (`id`),
  CONSTRAINT `FKlvktue29fpk5bv4lryisgq7m0` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `learning_paths`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `learning_paths` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `status` enum('ACTIVE','ARCHIVED','COMPLETED','DELETED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` int NOT NULL,
  `classroom_id` bigint DEFAULT NULL,
  `student_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FKadtukqoqu0qgwphi8soijo46j` (`classroom_id`),
  KEY `FKi4djytlkmtmgs8u37w6gji6ma` (`student_id`),
  CONSTRAINT `FKadtukqoqu0qgwphi8soijo46j` FOREIGN KEY (`classroom_id`) REFERENCES `classrooms` (`id`),
  CONSTRAINT `FKi4djytlkmtmgs8u37w6gji6ma` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `learning_steps`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `learning_steps` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `status` enum('COMPLETED','IN_PROGRESS','LOCKED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `step_order` int NOT NULL,
  `target_score` double DEFAULT NULL,
  `lesson_id` bigint NOT NULL,
  `path_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKs9oo3m17n01fsa4s5yd5f0gj0` (`path_id`,`step_order`),
  KEY `FKqlsy5dlwyq2trkbpmrf7v5wya` (`lesson_id`),
  CONSTRAINT `FKnx3woeyde6nkbckcbgei0rsj1` FOREIGN KEY (`path_id`) REFERENCES `learning_paths` (`id`),
  CONSTRAINT `FKqlsy5dlwyq2trkbpmrf7v5wya` FOREIGN KEY (`lesson_id`) REFERENCES `lessons` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `lesson_images`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `lesson_images` (
  `lesson_id` bigint NOT NULL,
  `alignment` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL,
  `alt_text` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `caption` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `display_size` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL,
  `placement` varchar(24) COLLATE utf8mb4_unicode_ci NOT NULL,
  `url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `display_order` int NOT NULL,
  PRIMARY KEY (`lesson_id`,`display_order`),
  CONSTRAINT `FKiivnfuo38p7thp7kiw4glk04p` FOREIGN KEY (`lesson_id`) REFERENCES `lessons` (`id`),
  CONSTRAINT `lesson_images_chk_1` CHECK ((`display_order` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `lessons`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `lessons` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `description` text COLLATE utf8mb4_unicode_ci,
  `learning_content` text COLLATE utf8mb4_unicode_ci,
  `name` varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL,
  `topic_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKsmt9f72ugyysmn6baniq1hd2o` (`topic_id`,`name`),
  CONSTRAINT `FKn1lqfilldva7f2y31fxf3p4p1` FOREIGN KEY (`topic_id`) REFERENCES `topics` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `login_sessions`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `login_sessions` (
  `id` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expires_at` datetime(6) NOT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_login_session_expiry` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `mastery_history`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mastery_history` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `new_score` double NOT NULL,
  `old_score` double DEFAULT NULL,
  `recorded_at` datetime(6) NOT NULL,
  `trigger_source` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mastery_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UK8kxnn7vkibllqcbhitsviok7g` (`mastery_id`,`trigger_source`),
  CONSTRAINT `FK5sjc75noqag0ncya8qg22k2ch` FOREIGN KEY (`mastery_id`) REFERENCES `knowledge_mastery` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `multiple_choice_answers`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `multiple_choice_answers` (
  `id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `FK689fflahxfhc9f3tpn4k1oc02` FOREIGN KEY (`id`) REFERENCES `student_answers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `multiple_choice_questions`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `multiple_choice_questions` (
  `allow_multiple` bit(1) NOT NULL,
  `id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `FK1rp21jdi0lcnddvaqswiomr4p` FOREIGN KEY (`id`) REFERENCES `questions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `question_blanks`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `question_blanks` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `correct_answer` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `position` int NOT NULL,
  `question_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FKri7vk9lsj3d2fbcs03l88lnug` (`question_id`),
  CONSTRAINT `FKri7vk9lsj3d2fbcs03l88lnug` FOREIGN KEY (`question_id`) REFERENCES `fill_blank_questions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `question_options`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `question_options` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `correct` bit(1) NOT NULL,
  `display_order` int NOT NULL,
  `name` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `question_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FKhj3giewdeciiq46wos2se23un` (`question_id`),
  CONSTRAINT `FKhj3giewdeciiq46wos2se23un` FOREIGN KEY (`question_id`) REFERENCES `multiple_choice_questions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `questions`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `questions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `active` bit(1) DEFAULT NULL,
  `ai_generated` bit(1) NOT NULL,
  `approval_status` enum('APPROVED','PENDING','REJECTED') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `content` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `difficulty` enum('EASY','HARD','MEDIUM') COLLATE utf8mb4_unicode_ci NOT NULL,
  `explanation` text COLLATE utf8mb4_unicode_ci,
  `score` double NOT NULL,
  `lesson_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FKmoaj9c9k8ncsywujtcaujs6rt` (`lesson_id`),
  CONSTRAINT `FKmoaj9c9k8ncsywujtcaujs6rt` FOREIGN KEY (`lesson_id`) REFERENCES `lessons` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `short_answer_answers`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `short_answer_answers` (
  `content` text COLLATE utf8mb4_unicode_ci,
  `id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `FK6e1en2wd3db7shftvoshhdeb6` FOREIGN KEY (`id`) REFERENCES `student_answers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `short_answer_questions`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `short_answer_questions` (
  `case_sensitive` bit(1) NOT NULL,
  `correct_answer` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `FKsuo42eyebd3geh0qijo87rkg4` FOREIGN KEY (`id`) REFERENCES `questions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `step_exercises`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `step_exercises` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `generated_at` datetime(6) NOT NULL,
  `question_id` bigint NOT NULL,
  `learning_step_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKqnqmpijj4q0q6a9j4p5igg6t2` (`learning_step_id`,`question_id`),
  UNIQUE KEY `UK75nf35nbn16npevkh27w3yxfs` (`question_id`),
  CONSTRAINT `FK1cpmp39n2s39hbxw861te5r07` FOREIGN KEY (`question_id`) REFERENCES `questions` (`id`),
  CONSTRAINT `FK8ylg4t278h1qgnejtt89rdc9k` FOREIGN KEY (`learning_step_id`) REFERENCES `learning_steps` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `student_answers`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `student_answers` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `awarded_score` double DEFAULT NULL,
  `correct` bit(1) NOT NULL,
  `submitted_at` datetime(6) DEFAULT NULL,
  `teacher_comment` text COLLATE utf8mb4_unicode_ci,
  `attempt_id` bigint NOT NULL,
  `question_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FKl7pippsbiipty7wacay6ikn7u` (`attempt_id`),
  KEY `FK8nyksamccim8emu803uhf2da` (`question_id`),
  CONSTRAINT `FK8nyksamccim8emu803uhf2da` FOREIGN KEY (`question_id`) REFERENCES `questions` (`id`),
  CONSTRAINT `FKl7pippsbiipty7wacay6ikn7u` FOREIGN KEY (`attempt_id`) REFERENCES `assessment_attempts` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `student_blank_answers`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `student_blank_answers` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `content` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `answer_id` bigint NOT NULL,
  `blank_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FKne0pyvpq37vfrrq3bmn9s81bp` (`answer_id`),
  KEY `FKnwuns5cxnm9rbsoesw3bypsol` (`blank_id`),
  CONSTRAINT `FKne0pyvpq37vfrrq3bmn9s81bp` FOREIGN KEY (`answer_id`) REFERENCES `fill_blank_answers` (`id`),
  CONSTRAINT `FKnwuns5cxnm9rbsoesw3bypsol` FOREIGN KEY (`blank_id`) REFERENCES `question_blanks` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `student_errors`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `student_errors` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `error_type` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `answer_id` bigint NOT NULL,
  `lesson_id` bigint NOT NULL,
  `student_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FKcwjyhh4x8ilo25vjjhxsaus01` (`answer_id`),
  KEY `FKsvpjh9v0lvm86p8rlt4qlkl4t` (`lesson_id`),
  KEY `FKei475k02x1gem9er51cq60hsg` (`student_id`),
  CONSTRAINT `FKcwjyhh4x8ilo25vjjhxsaus01` FOREIGN KEY (`answer_id`) REFERENCES `student_answers` (`id`),
  CONSTRAINT `FKei475k02x1gem9er51cq60hsg` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `FKsvpjh9v0lvm86p8rlt4qlkl4t` FOREIGN KEY (`lesson_id`) REFERENCES `lessons` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `students`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `students` (
  `date_of_birth` date DEFAULT NULL,
  `sex` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `id` bigint NOT NULL,
  `classroom_id` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `FKn4i882kjg6fdyg2e641yh3jmk` (`classroom_id`),
  CONSTRAINT `FK7xqmtv7r2eb5axni3jm0a80su` FOREIGN KEY (`id`) REFERENCES `users` (`id`),
  CONSTRAINT `FKn4i882kjg6fdyg2e641yh3jmk` FOREIGN KEY (`classroom_id`) REFERENCES `classrooms` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `subjects`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `subjects` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `owner_id` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKgnc4rw4sakhls4ff03h0n40t6` (`owner_id`,`name`),
  CONSTRAINT `FKjrjxaoibkgf8f8wtdy2y1dbb8` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `teachers`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `teachers` (
  `id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `FKpavufmal5lbtc60csriy8sx3` FOREIGN KEY (`id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `topics`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `topics` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `name` varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL,
  `subject_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKoqftvb6ud2bto31etnqr29dg3` (`subject_id`,`name`),
  CONSTRAINT `FK957k7bkcrurt9uen2242medmq` FOREIGN KEY (`subject_id`) REFERENCES `subjects` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user_account_details`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_account_details` (
  `user_id` bigint NOT NULL,
  `created_at` datetime(6) DEFAULT NULL,
  `former_student_date_of_birth` date DEFAULT NULL,
  `former_student_sex` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status_before_lock` enum('ACTIVE','LOCKED','PENDING_OTP') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `FKij5m6i2hnhft1mif20hakuisg` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user_google_identity`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_google_identity` (
  `user_id` bigint NOT NULL,
  `google_subject` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `UK38l7x65qt66g4v4n7g95n0hob` (`google_subject`),
  CONSTRAINT `FK4qotv0oovrwcsg4wq5g951aam` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user_otp_state`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_otp_state` (
  `user_id` bigint NOT NULL,
  `credential_tag` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `otp_attempts` int NOT NULL,
  `otp_code` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `otp_expired_at` datetime(6) DEFAULT NULL,
  `otp_send_count` int NOT NULL,
  `otp_sent_at` datetime(6) DEFAULT NULL,
  `otp_window_started_at` datetime(6) DEFAULT NULL,
  `purpose` enum('PASSWORD_RESET','REGISTRATION') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reset_attempts_in_window` int DEFAULT NULL,
  `reset_token_expires_at` datetime(6) DEFAULT NULL,
  `reset_token_hash` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `UKow718ko9xt1c1chcvadlycnge` (`reset_token_hash`),
  CONSTRAINT `FK7eslxsio8hjp1yqmitxgboxmv` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `users`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `address` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `avatar_url` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `city` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `full_name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `google_subject` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `otp_attempts` int NOT NULL,
  `otp_code` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `otp_expired_at` datetime(6) DEFAULT NULL,
  `otp_send_count` int NOT NULL,
  `otp_sent_at` datetime(6) DEFAULT NULL,
  `otp_window_started_at` datetime(6) DEFAULT NULL,
  `password` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `role` enum('ADMIN','STUDENT','TEACHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('ACTIVE','LOCKED','PENDING_OTP') COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UK6dotkott2kjsp8vw4d0m25fb7` (`email`),
  UNIQUE KEY `UKsp4u85eojl905i5bqmtxxskgy` (`google_subject`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-03  9:33:31
