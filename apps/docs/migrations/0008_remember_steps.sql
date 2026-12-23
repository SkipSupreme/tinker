ALTER TABLE `lesson_view` ADD `restarts` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `lesson_view` ADD `steps` text DEFAULT '[]' NOT NULL;