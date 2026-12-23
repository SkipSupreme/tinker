-- Two tabs could save the same lesson twice. Keep the first one.
DELETE FROM `bookmark` WHERE `anchor` IS NULL AND rowid NOT IN (SELECT min(rowid) FROM `bookmark` WHERE `anchor` IS NULL GROUP BY `user_id`, `lesson_slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `bookmark_lesson_once` ON `bookmark` (`user_id`,`lesson_slug`) WHERE anchor is null;
