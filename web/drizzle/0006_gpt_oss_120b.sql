INSERT INTO ai_models (id, name, label, category, tag, provider, enabled)
VALUES (gen_random_uuid(), 'gpt-oss-120b-250805', 'GPT-OSS-120B', 'llm', 'Pro', 'byteplus-ark', true)
ON CONFLICT (name) DO NOTHING;
