CREATE TABLE `gap_overrides` (
	`goal_id` integer NOT NULL,
	`skill_id` integer NOT NULL,
	`action` text NOT NULL,
	`level` integer,
	PRIMARY KEY(`goal_id`, `skill_id`),
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `goals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`template_id` text,
	`skill_id` integer,
	`description` text,
	`requirements` text NOT NULL,
	`ai_edges` text DEFAULT '[]' NOT NULL,
	`ai` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `goals_user_idx` ON `goals` (`user_id`);--> statement-breakpoint
CREATE TABLE `learning_paths` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`goal_id` integer NOT NULL,
	`version` integer NOT NULL,
	`reason` text NOT NULL,
	`diff` text,
	`ai` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `paths_user_idx` ON `learning_paths` (`user_id`);--> statement-breakpoint
CREATE TABLE `path_steps` (
	`path_id` integer NOT NULL,
	`position` integer NOT NULL,
	`skill_id` integer NOT NULL,
	`from_level` integer NOT NULL,
	`to_level` integer NOT NULL,
	`estimated_hours` integer NOT NULL,
	`depends_on` text NOT NULL,
	`source` text NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'todo' NOT NULL,
	`completed_at` integer,
	`enrichment` text,
	PRIMARY KEY(`path_id`, `position`),
	FOREIGN KEY (`path_id`) REFERENCES `learning_paths`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `user_skills` (
	`user_id` integer NOT NULL,
	`skill_id` integer NOT NULL,
	`level` integer NOT NULL,
	`years` integer DEFAULT 0 NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	PRIMARY KEY(`user_id`, `skill_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`headline` text DEFAULT '' NOT NULL,
	`years_experience` integer DEFAULT 0 NOT NULL,
	`hours_per_week` integer DEFAULT 6 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
