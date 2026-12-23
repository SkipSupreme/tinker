DROP INDEX `fsrs_card_by_user_module_due`;--> statement-breakpoint
DROP INDEX `lesson_view_by_course_recency`;--> statement-breakpoint
DROP INDEX `step_check_by_user_step`;--> statement-breakpoint
DROP INDEX `step_check_by_user_lesson`;--> statement-breakpoint
CREATE INDEX `account_by_user` ON `account` (`user_id`);--> statement-breakpoint
CREATE INDEX `session_by_user` ON `session` (`user_id`);--> statement-breakpoint
CREATE INDEX `verification_by_identifier` ON `verification` (`identifier`);