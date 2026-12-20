# Timer

A calm, browser-based breathing practice timer with particle guidance, practice history, optional cloud sync, immersive animated scenes, and ambient soundscapes.

## Live demo

https://timer.broyustudio.com/

## Features

- Configure inhale, exhale, hold, and total session duration
- Follow a breathing orb surrounded by a fine-particle corona
- Reduced-motion support, phase cues, pause/resume, early finish, and screen wake lock
- Practice calendar, monthly statistics, streaks, daily goals, session details, and JSON export
- Share a high-resolution practice snapshot to X
- Browser-local persistence with migration from legacy breath_settings and breath_history data
- Optional Cloudflare R2 synchronization for settings and practice history
- Eleven ambience scenes: sunset lake, ocean at dusk, sea of clouds, forest cabin, misty forest, waterfall, starry night, cherry blossoms, desert dusk, a cabin fireplace, and an orbital Earth observatory
- Eleven three.js scenes with environmental motion: water and reflections, cloud banks, rain, woodland wildlife, bending blossom branches, flowing falls, stars, canyon wind, fire and responsive room lighting, and a visibly rotating Earth with changing daylight, live instruments and simulated ocean cyclones
- All backgrounds run before and during practice and can be switched off independently
- Seven real field recordings for waves, rain, birds, forest ambience, a brook, campfire, and breeze; no synthesized noise
- Independent scene and sound pickers, volume adjustment, saved preferences, and automatic restoration of enabled audio with a first-interaction fallback when the browser blocks autoplay
- English and Simplified Chinese UI; responsive desktop and mobile layouts

## Media credits

Background photographs come from Unsplash under the Unsplash License: Raffaele Landi (sunset lake), Anja de Necker (ocean at dusk), ki Zhang (mountain cloud sea), and Gadiel Lazcano (forest cabin).

Ambient recordings come from Wikimedia Commons: [Oceanwavescrushing.ogg](https://commons.wikimedia.org/wiki/File:Oceanwavescrushing.ogg) by Luftrum (CC BY 3.0), [Sound of light rainfall.ogg](https://commons.wikimedia.org/wiki/File:Sound_of_light_rainfall.ogg) by Mijesty (CC BY-SA 4.0), and [Birdsong morning 01.ogg](https://commons.wikimedia.org/wiki/File:Birdsong_morning_01.ogg) by Martin Thurnherr (CC BY-SA 4.0).

## Project structure

The app uses vanilla HTML, CSS, and JavaScript.

- index.html — application structure
- engine.js — deterministic breathing timer model
- corona.js — particle corona renderer
- app.js — UI interactions, session history, cues, calendar, and sync
- ambient.js — scene preferences and recorded ambient audio playback/restoration
- scene-runtime.js — lazy shared WebGL renderer, scene switching and lifecycle
- scenes/ocean.js — irregular water geometry, photographed surf and sunset reflections
- scenes/lake.js — photograph-aligned wave geometry and landscape reflections
- scenes/clouds.js — sharp photographic cloud banks with drift, heave and protected mountain ridges
- scenes/weather.js — the existing photograph-aligned cabin rain
- scenes/woodland.js — woodland wildlife, light mist and wind-bent photographic blossoms
- scenes/waterfall.js — masked photographic water flow, refraction and pool ripples
- scenes/landscape.js — moving photographic stars and canyon clouds, ground wind and heat shimmer
- scenes/hearth.js — photographic flame motion, reflected firelight and shifting soft-shadow boundaries
- scenes/orbital.js — photographic station interior, live instruments, shaded globe, atmosphere, stars and simulated ocean cyclones
- scenes/orbital-model.js — accelerated wall-clock rotation, changing solar illumination, reproducible ocean weather and responsive globe layout
- vendor/ — locally served three.js 0.187.0 and its MIT license
- assets/scenes/ — scene images, textures and source credits
- share.js — practice snapshot generation and sharing
- styles.css — visual design, ambience, and responsive layout

## Development and tests

Run the existing test suite with:

    node --test tests/*.test.cjs

## Production media CDN

Attach a [custom domain](https://developers.cloudflare.com/r2/buckets/public-buckets/#custom-domains) directly to a public R2 bucket for the site's media. Configure [CORS](https://developers.cloudflare.com/r2/buckets/cors/#use-cors-with-a-custom-domain) to allow `GET` and `HEAD` from `https://timer.broyustudio.com` and any preview origins that use the CDN. Leave Cloudflare's cache enabled and set Browser Cache TTL to respect the origin headers if the zone overrides them.

Set `MEDIA_CDN_ORIGIN` to the HTTPS CDN origin and `MEDIA_R2_BUCKET` to the bucket name. Run `npm run deploy` with Wrangler authenticated for the bucket and Worker. This publishes the scene media and the seven original recordings under content-versioned URLs with `Cache-Control: public, max-age=31536000, immutable`, verifies the CDN responses, and then deploys the site. Keep previous object versions for old site versions and open tabs. `npm run build` produces a local build using local scene images and the original Wikimedia audio URLs.

Timer's production values are `MEDIA_CDN_ORIGIN=https://timer-media.broyustudio.com` and `MEDIA_R2_BUCKET=timer-media`. This deployment uses `../shared-platform` and its protected `.secrets/timer-production.json` to keep the BroYu account integration. Their locations can be specified with `TIMER_SHARED_PLATFORM_DIR` and `TIMER_HUB_SECRETS_FILE`. If Wikimedia is unreachable from the deployment environment, set `MEDIA_AUDIO_DIR` to a directory containing the seven original `.ogg` files under their original names.

## Ambient playback and motion

Choose an ambient sound once to save it with its volume. On the next visit, the app attempts to resume that recording automatically. If the browser requires user interaction, the sound picker shows a tap-to-play state; the next click, tap, or key press on the page retries playback. A blocked autoplay attempt is distinguished from a recording that failed to load. Explicitly pausing a recording or choosing Silence is also remembered.

Ocean at dusk follows the lake's photographic reflection approach. Irregular, mostly aligned waves carry the actual photographed foam and water detail, while normals respond to the original sunset light. This replaces the old crossed wave pattern and synthetic sky. The accepted sunset lake and cabin rain retain their existing rendering parameters.

Mountain clouds use a 2400-pixel source photograph with continuous local drift and heave. The original cloud ridges supply the detail; the grey volumetric noise layer has been removed. Cloud colour and this scene's shading are lifted while mountains and sky stay fixed. Cherry blossoms bend the photographed foreground branch and blooms around their attachment point, rather than leaving them still behind falling petal particles. Forest wildlife moves along the ground and a tree trunk, with light mist as a secondary effect.

The waterfall transports the photographed water within masks, preserving rocks and foliage, with a responsive pool surface. Starry Night uses a 4096-pixel-wide photograph with sharper star cores, occasional flashes on one or two real stars, and intermittent auroras. Canyon clouds drift over stable rock formations, with low sand streamers and restrained distant heat shimmer. These scenes use layered photography and water geometry.

All eleven scenes share one WebGL renderer and one animation loop targeting 30 fps. The obsolete Canvas overlays have been removed. Water uses a higher drawing-buffer budget for reflections, and photographic detail has its own allocation limit:

| Scenes | Maximum pixel density | Drawing surface budget |
| --- | ---: | ---: |
| Ocean and sunset lake | 2 | 8 megapixels |
| Starry Night | 3 | 8.4 megapixels |
| Clouds, forest, blossoms, waterfall, desert and orbital Earth | 2 | 4 megapixels |
| Cabin fireplace (volume flame) | 1.5 | 2 megapixels |
| Cabin rain | 1.25 | 1.2 megapixels |

The density never exceeds the device's own pixel ratio. A 390 × 844 viewport on a high-density phone now draws water at 780 × 1688 pixels. Quality changes reuse the same renderer, and selecting cabin rain restores its previous budget. These are allocation limits, not measured mobile performance or battery-life results.

Motion runs while the page is visible, including before a breathing session starts. Background Off, page suspension and the operating system's reduced-motion setting stop animation. A failed module/texture load, shader error or lost WebGL context leaves the still photograph available. Scene switches discard stale asynchronous results and dispose obsolete GPU resources. The timer and independent ambient audio remain usable.

Tests cover scene routing, asynchronous load races, paused clocks, fallback and GPU resource cleanup. Visual quality is also checked using actual shader/geometry renders; movement counts alone do not establish realism. Mobile-browser sustained performance and power use require device testing.

## Cabin fireplace and orbital Earth

**Cabin fireplace** uses a photographic source with smaller split logs and a lively, natural wood fire. Different flame tongues bend, rise and change height while the wood, furniture and masonry retain their original shapes. Irregular firelight visibly changes the nearby stone, timber walls and floor, with shifting soft-shadow boundaries. The live shader samples the original photograph through `data-scene-texture`; a separate completed still supplies the fallback when reduced motion is enabled or WebGL is unavailable.

**Orbital Earth** puts the complete globe inside a bright white photographic space-station interior. Earth now rotates at **240 times the mean sidereal rate: one revolution in about 359 seconds**, making its movement visible during ordinary viewing. Solar illumination follows a separate 210-second cycle, so the day/night boundary also moves across the globe. Screen-aligned instruments show changing telemetry, scrolling plots and status indicators. Wall-clock timing keeps rotation and illumination continuous across scene switches and background suspension; portrait screens retain the entire globe and surrounding cabin. This is an artistic accelerated observatory, not a real-time orbital or astronomical simulation.

The ocean cyclones are seeded visual simulations with changing positions, sizes and lifetimes, with opposite circulation in the two hemispheres. Their evolution is compressed into minutes for ambient viewing; they do not represent current weather. Landscape and portrait rendered stills preserve the whole globe when animation is disabled. Scene selection and ambient sound remain independent; the existing campfire recording can accompany the fireplace.

[Asset provenance](assets/scenes/new-scenes.md) includes the generated cabin's prompt and the Earth imagery sources.

## Language

English is the default repository README. See [简体中文](README.zh-CN.md) for the Chinese documentation.
