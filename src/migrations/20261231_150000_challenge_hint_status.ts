import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "public"."challenges"
      ADD COLUMN IF NOT EXISTS "solved" boolean DEFAULT false,
      ADD COLUMN IF NOT EXISTS "solved_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "hint_image_id" integer;

    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'challenges_hint_image_id_media_id_fk'
          AND conrelid = 'public.challenges'::regclass
      ) THEN
        ALTER TABLE "public"."challenges"
          ADD CONSTRAINT "challenges_hint_image_id_media_id_fk"
          FOREIGN KEY ("hint_image_id") REFERENCES "public"."media"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
      END IF;
    END;
    $$;

    CREATE INDEX IF NOT EXISTS "challenges_hint_image_idx"
      ON "public"."challenges" USING btree ("hint_image_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "public"."challenges"
      DROP CONSTRAINT IF EXISTS "challenges_hint_image_id_media_id_fk";
    DROP INDEX IF EXISTS "public"."challenges_hint_image_idx";
    ALTER TABLE "public"."challenges"
      DROP COLUMN IF EXISTS "hint_image_id",
      DROP COLUMN IF EXISTS "solved_at",
      DROP COLUMN IF EXISTS "solved";
  `)
}
