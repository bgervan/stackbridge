CREATE TABLE `skill_checks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`path_id` integer NOT NULL,
	`skill_id` integer NOT NULL,
	`to_level` integer NOT NULL,
	`kind` text NOT NULL,
	`questions` text NOT NULL,
	`ai` text,
	`result` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`path_id`) REFERENCES `learning_paths`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `checks_user_idx` ON `skill_checks` (`user_id`);