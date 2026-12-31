import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "public"."pages_blocks_map_block"
      ADD COLUMN IF NOT EXISTS "location_marker_image_id" integer;

    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'pages_blocks_map_block_location_marker_image_id_media_id_fk'
          AND conrelid = 'public.pages_blocks_map_block'::regclass
      ) THEN
        ALTER TABLE "public"."pages_blocks_map_block"
          ADD CONSTRAINT "pages_blocks_map_block_location_marker_image_id_media_id_fk"
          FOREIGN KEY ("location_marker_image_id") REFERENCES "public"."media"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
      END IF;
    END;
    $$;

    CREATE INDEX IF NOT EXISTS "pages_blocks_map_block_location_marker_image_idx"
      ON "public"."pages_blocks_map_block" USING btree ("location_marker_image_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "public"."pages_blocks_map_block"
      DROP CONSTRAINT IF EXISTS "pages_blocks_map_block_location_marker_image_id_media_id_fk";
    DROP INDEX IF EXISTS "public"."pages_blocks_map_block_location_marker_image_idx";
    ALTER TABLE "public"."pages_blocks_map_block"
      DROP COLUMN IF EXISTS "location_marker_image_id";
  `)
}
