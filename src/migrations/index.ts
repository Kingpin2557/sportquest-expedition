import * as migration_20261206_163815 from './20261206_163815'
import * as migration_20261231_150000_challenge_hint_status from './20261231_150000_challenge_hint_status'
import * as migration_20261231_160000_map_live_location from './20261231_160000_map_live_location'

export const migrations = [
  {
    up: migration_20261206_163815.up,
    down: migration_20261206_163815.down,
    name: '20261206_163815',
  },
  {
    up: migration_20261231_150000_challenge_hint_status.up,
    down: migration_20261231_150000_challenge_hint_status.down,
    name: '20261231_150000_challenge_hint_status',
  },
  {
    up: migration_20261231_160000_map_live_location.up,
    down: migration_20261231_160000_map_live_location.down,
    name: '20261231_160000_map_live_location',
  },
]
