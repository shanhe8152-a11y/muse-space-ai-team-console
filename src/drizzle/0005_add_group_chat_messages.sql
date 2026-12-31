CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sender` text NOT NULL,
	`role` text NOT NULL,
	`text` text NOT NULL,
	`kind` text DEFAULT 'casual' NOT NULL,
	`status` text DEFAULT 'done' NOT NULL,
	`created_at` integer NOT NULL
);
