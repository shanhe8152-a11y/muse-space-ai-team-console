UPDATE tasks SET teammate_id = NULL WHERE teammate_id IN (SELECT id FROM teammates WHERE name = 'Gemini');
--> statement-breakpoint
DELETE FROM teammates WHERE name = 'Gemini';
--> statement-breakpoint
INSERT INTO teammates (name, role, status_text, online, api_status, hair_style, hair_color, shirt_color, sort_order, created_at)
SELECT 'DeepSeek', '深度推理', '空闲中', 1, 'not_connected', 'bun', '#27408f', '#7c4dff',
  COALESCE((SELECT MAX(sort_order) FROM teammates), -1) + 1,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE NOT EXISTS (SELECT 1 FROM teammates WHERE name = 'DeepSeek');
