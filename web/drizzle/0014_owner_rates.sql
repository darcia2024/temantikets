-- Owner's working rates: Rp18.350 per US$1, and Rp1 juta = 2.950 LE. Saved settings override the code defaults, so set them here too.
-- Payments already recorded keep the rate of the day they came in.
UPDATE "settings" SET "value" = jsonb_set("value"::jsonb, '{rates}', '{"USD":18350,"EGP":338.98305084745763}'::jsonb), "updated_at" = now() WHERE "key" = 'app';
