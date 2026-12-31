# Payload Blank Template

This template comes configured with the bare minimum to get started on anything you need.

## Quick start

This template can be deployed directly from our Cloud hosting and it will setup MongoDB and cloud S3 object storage for media.

## Quick Start - local setup

To spin up this template locally, follow these steps:

### Clone

After you click the `Deploy` button above, you'll want to have standalone copy of this repo on your machine. If you've already cloned this repo, skip to [Development](#development).

### Development

1. First [clone the repo](#clone) if you have not done so already
2. `cd my-project && cp .env.example .env` to copy the example environment variables. You'll need to add the `MONGODB_URL` from your Cloud project to your `.env` if you want to use S3 storage and the MongoDB database that was created for you.

3. `pnpm install && pnpm dev` to install dependencies and start the dev server
4. open `http://localhost:3000` to open the app in your browser

That's it! Changes made in `./src` will be reflected in your app. Follow the on-screen instructions to login and create your first admin user. Then check out [Production](#production) once you're ready to build and serve your app, and [Deployment](#deployment) when you're ready to go live.

#### Docker (Optional)

If you prefer to use Docker for local development instead of a local MongoDB instance, the provided docker-compose.yml file can be used.

To do so, follow these steps:

- Modify the `MONGODB_URL` in your `.env` file to `mongodb://127.0.0.1/<dbname>`
- Modify the `docker-compose.yml` file's `MONGODB_URL` to match the above `<dbname>`
- Run `docker-compose up` to start the database, optionally pass `-d` to run in the background.

## How it works

The Payload config is tailored specifically to the needs of most websites. It is pre-configured in the following ways:

### Collections

See the [Collections](https://payloadcms.com/docs/configuration/collections) docs for details on how to extend this functionality.

- #### Users (Authentication)

  Users are auth-enabled collections that have access to the admin panel.

  For additional help, see the official [Auth Example](https://github.com/payloadcms/payload/tree/3.x/examples/auth) or the [Authentication](https://payloadcms.com/docs/authentication/overview#authentication-overview) docs.

- #### Media

  This is the uploads enabled collection. It features pre-configured sizes, focal point and manual resizing to help you manage your pictures.

### Docker

Alternatively, you can use [Docker](https://www.docker.com) to spin up this template locally. To do so, follow these steps:

1. Follow [steps 1 and 2 from above](#development), the docker-compose file will automatically use the `.env` file in your project root
1. Next run `docker-compose up`
1. Follow [steps 4 and 5 from above](#development) to login and create your first admin user

That's it! The Docker instance will help you get up and running quickly while also standardizing the development environment across your teams.

## Challenge hints and completion

- In **Challenges → Answers & Hint**, configure the correct animals, hint text, and optional **Hint Image** upload. The uploaded image appears to the left of the earned hint in the Backpack.
- The Backpack and its badge use **shared CMS state**: every saved Challenge with **Solved** checked is included exactly once, even without hint text. No Backpack contents, count, or progress are read from or saved to browser storage. Previously browser-saved hints are ignored. This is **one shared expedition**, not separate visitor/team progress.
- **Solved** and **Solved At** are editable in the Challenge sidebar. Checking **Solved** without an existing date fills the current server date/time; admins may supply or edit the date. Unchecking **Solved** always clears **Solved At**. Saving an unrelated edit preserves the completion date. These completion fields can be written only by authenticated `users` admins or the server's validated submission path.
- Each correct form submission is independently checked by `POST /api/challenges/:id/submit`, which sets **Solved** to true and **Solved At** to the current server date/time, including repeat submissions. The form waits for the save and Backpack refresh before displaying success. Failed saves never award a local hint; a sync warning offers a retry.
- `GET /api/challenges/backpack` returns only solved challenges' IDs, titles, hints, optional hint images, and completion dates, with caching disabled. Open pages refresh every five seconds while visible, on refocus/reconnect, and when Backpack opens. Successful submissions refresh immediately. Temporary connection failures retain the last in-memory contents with a stale-data warning; there is no persistent offline Backpack.
- In **Pages → Page Layout → Backpack**, the **Live Backpack contents** panel shows the included Challenges and count, with refresh and edit links. To add/remove a Challenge manually, edit its **Solved** flag and save; image/text edits also appear on the next refresh.
- The Challenge sidebar's **Reset all challenges** control requires explicit confirmation and a saved/idle admin form. It sends authenticated `POST /api/challenges/reset-progress` with `{ "confirm": true }`, atomically clearing **Solved** and **Solved At** on every Challenge. This empties all connected Backpacks and restarts the fixed route on their next refresh. The admin form reloads only after a successful reset; unsaved edits are protected. Reset affects everyone, not only the current browser.
- These Backpack/admin changes reuse the existing completion fields and add no database columns or migrations. Existing deployments still need the earlier migrations described below.

## Fixed route and active challenge

The shared route is **De volgorde → De Afstand → De bestemming**. Challenge titles are matched after slug normalization, so capitalization does not matter. Each of the three titles must identify exactly one challenge; missing or duplicate route entries produce no active target rather than guessing.

The read-only **Active** checkbox in Challenges is computed from the existing global solved flags: the first unsolved challenge is active, and once all three are solved there is no active challenge. This is a virtual field, so no additional database column or migration is needed. It represents one shared expedition, not independent team progress.

`GET /api/challenges/active-route` returns the configured route, its active challenge (including target coordinates), and completion state with caching disabled. It does **not** return smartphone GPS or compass telemetry. The map refreshes this state every five seconds while visible and when returning to the page. Its active marker has a token-colored accent frame, contrasting face, and **Actieve opdracht** label. Updating this highlight does not restart GPS tracking or rebuild the map.

For a future fetch-based ESP32-C3 connection, a phone can use 5G cellular data and share internet over a **2.4 GHz Wi-Fi hotspot**. The ESP32-C3 cannot connect directly to a 5G cellular network or a 5 GHz Wi-Fi network. A direct BLE connection remains the Wi-Fi-free alternative on supported browsers. A physical arrow also needs a known heading: the phone compass is suitable only when the phone and arrow assembly have a fixed, calibrated alignment; an independently moving arrow unit needs its own heading sensor.

## Live device location on the map

In **Pages → Page Layout → Map block**, upload a **Live Location Marker Image**. This is independent of the starting-point/conductor and challenge images. The device position uses the same green marker frame; without an uploaded image it falls back to a green location dot inside that frame.

Visitors tap the map's location button and grant permission to start high-accuracy live tracking. The marker moves as new fixes arrive, and the camera follows. Panning away keeps location updates running without moving the camera; tapping the button recenters. Tapping the active tracking button stops tracking, and leaving the map clears the GPS watch. A faded marker represents a last-known location, not a current fix.

- **No Wi-Fi is required for GPS** on devices with a working GNSS/GPS receiver. The browser chooses the location source; high-accuracy mode requests the best available fix but cannot force GPS hardware or guarantee accuracy. Initial fixes can take longer without network assistance.
- **HTTPS and location permission are required** (localhost also works). An HTTP LAN address used to test on a phone is not sufficient.
- The map style and tiles currently come from OpenFreeMap and need internet access unless already cached by the browser. This is not a fully offline map or a map-download feature.
- Tracking works while the page is active; browsers/operating systems may suspend updates in background tabs or while the screen is locked. High-accuracy tracking also uses more battery.
- Device coordinates are not saved to the application database. The external tile provider still receives requests for the map areas being viewed.

Browser integration can be checked without a running app using `node tests/helpers/check-live-location.mjs`. It uses the real MapLibre control, simulated device GPS, and a blank map with the network disabled after setup; it does not verify a phone's physical GPS receiver or offline tile availability.

### Database update

The additive migration `20261231_150000_challenge_hint_status` adds `solved`, `solved_at`, and the optional media relationship `hint_image_id`. The migration `20261231_160000_map_live_location` adds the optional `location_marker_image_id` media relationship to existing Map blocks. Neither migration records device coordinates. Back up the database and review `npm run payload -- migrate:status` before running `npm run payload -- migrate` against a deployment with an established migration history. Do not reset the database. Development uses Payload's existing schema auto-push; review its prompts before accepting changes.

The existing schema snapshot predates other collection/block changes. These migrations intentionally include only the new hint/status and live-marker upload columns; it does not reconcile that older schema drift. Review and reconcile the complete schema history before deploying to a fresh database or generating another automatic migration.

## Questions

If you have any issues or questions, reach out to us on [Discord](https://discord.com/invite/payload) or start a [GitHub discussion](https://github.com/payloadcms/payload/discussions).
