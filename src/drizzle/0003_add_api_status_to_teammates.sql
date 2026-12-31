ALTER TABLE teammates ADD COLUMN api_status TEXT NOT NULL DEFAULT 'not_connected';
--> statement-breakpoint
UPDATE teammates SET api_status = 'connected' WHERE name IN ('ikun', 'Muse');
--> statement-breakpoint
UPDATE teammates SET api_status = 'desktop' WHERE name = 'WorkBuddy';
--> statement-breakpoint
UPDATE teammates SET api_status = 'not_connected' WHERE name IN ('ChatGPT', 'Gemini');
