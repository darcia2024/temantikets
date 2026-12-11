-- Update the tariff setting only; existing orders keep their agreed prices.
INSERT INTO "settings" ("key", "value")
VALUES ('app', '{"voaTiers":[{"label":"Sendiri","minPax":1,"maxPax":1,"rateUsd":260},{"label":"Dua orang atau lebih","minPax":2,"maxPax":null,"rateUsd":230}]}'::jsonb)
ON CONFLICT ("key") DO UPDATE
SET "value" = jsonb_set(
  COALESCE("settings"."value", '{}'::jsonb),
  '{voaTiers}',
  EXCLUDED."value"->'voaTiers',
  true
), "updated_at" = now();
