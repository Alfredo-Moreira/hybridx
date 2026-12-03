CREATE TABLE "profile" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"birth_date" date,
	"height_m" double precision,
	"goal" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "progress_photo" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"plan_id" uuid,
	"phase" text NOT NULL,
	"pose" text NOT NULL,
	"taken_on" date NOT NULL,
	"storage_key" text NOT NULL,
	"bytes" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "weigh_in" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"weight_kg" double precision NOT NULL,
	"source" text DEFAULT 'app' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "progress_photo" ADD CONSTRAINT "progress_photo_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "progress_photo" ADD CONSTRAINT "progress_photo_plan_id_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plan"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weigh_in" ADD CONSTRAINT "weigh_in_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "progress_photo_slot_idx" ON "progress_photo" USING btree ("plan_id","phase","pose");--> statement-breakpoint
CREATE UNIQUE INDEX "weigh_in_user_day_idx" ON "weigh_in" USING btree ("user_id","day");--> statement-breakpoint
-- Move birthDate and bodyweightKg out of the settings JSON (docs/architecture/data-model.md).
-- The display name starts as the username; the profile page lets the athlete change it.
INSERT INTO "profile" ("user_id", "display_name", "birth_date")
SELECT s."user_id", u."username", (s."settings"->>'birthDate')::date
FROM "user_settings" s JOIN "user" u ON u."id" = s."user_id"
WHERE s."settings"->>'birthDate' IS NOT NULL OR s."settings"->>'bodyweightKg' IS NOT NULL;--> statement-breakpoint
-- UUIDv7 in SQL: 48-bit unix ms timestamp, then version 7 and variant bits over random bytes.
INSERT INTO "weigh_in" ("id", "user_id", "day", "weight_kg")
SELECT encode(set_bit(set_bit(overlay(uuid_send(gen_random_uuid()) PLACING substring(int8send(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3) FROM 1 FOR 6), 52, 1), 53, 1), 'hex')::uuid,
       s."user_id",
       -- The calendar day in the athlete's timezone, not UTC.
       (s."updated_at" AT TIME ZONE coalesce(s."settings"->>'timezone', 'UTC'))::date, (s."settings"->>'bodyweightKg')::double precision
FROM "user_settings" s
WHERE s."settings"->>'bodyweightKg' IS NOT NULL;--> statement-breakpoint
UPDATE "user_settings" SET "settings" = "settings" - 'birthDate' - 'bodyweightKg';
