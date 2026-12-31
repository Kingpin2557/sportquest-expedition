// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { MapBlock } from '../../src/blocks/MapBlock/config'
import { up, down } from '../../src/migrations/20261231_160000_map_live_location'
import { migrations } from '../../src/migrations'

vi.mock('@payloadcms/db-postgres', () => ({
  sql: (strings: TemplateStringsArray) => strings.join(''),
}))

describe('Map Block live location configuration', () => {
  it('adds a separate optional image upload without replacing the start/challenge uploads', () => {
    const field = MapBlock.fields.find(
      (item) => 'name' in item && item.name === 'locationMarkerImage',
    )
    expect(field).toMatchObject({
      label: 'Live Location Marker Image',
      type: 'upload',
      relationTo: 'media',
      filterOptions: { mimeType: { contains: 'image/' } },
    })
    expect(field).not.toHaveProperty('required', true)
    for (const name of ['startMarkerImage', 'challengeMarkerImage']) {
      expect(MapBlock.fields.find((item) => 'name' in item && item.name === name)).toMatchObject({
        type: 'upload',
        required: true,
      })
    }
  })

  it('registers the additive migration and only adds an optional media relationship', async () => {
    expect(migrations.at(-1)).toMatchObject({ name: '20261231_160000_map_live_location', up, down })
    const execute = vi.fn()
    await up({ db: { execute } } as unknown as Parameters<typeof up>[0])
    const statement = execute.mock.calls[0][0] as string
    expect(statement).toContain('ALTER TABLE "public"."pages_blocks_map_block"')
    expect(statement).toContain('ADD COLUMN IF NOT EXISTS "location_marker_image_id" integer')
    expect(statement).toContain('REFERENCES "public"."media"("id")')
    expect(statement).toContain('ON DELETE SET NULL')
    expect(statement).toContain('CREATE INDEX IF NOT EXISTS')
    expect(statement).not.toMatch(/\b(?:DROP|TRUNCATE|CREATE TABLE)\b/)
  })

  it('limits rollback to the new upload relationship', async () => {
    const execute = vi.fn()
    await down({ db: { execute } } as unknown as Parameters<typeof down>[0])
    const statement = execute.mock.calls[0][0] as string
    expect(statement).toContain('DROP COLUMN IF EXISTS "location_marker_image_id"')
    expect(statement).not.toMatch(/\b(?:DROP TABLE|TRUNCATE|CASCADE)\b/)
  })
})
