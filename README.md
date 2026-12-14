# Jovian Events

A planner for the phenomena of Jupiter's four Galilean moons, computed for **your** location and date range:

- shadow transits (single, and **double / triple** when the shadows are fully on the disk together)
- moon transits
- occultations (moon disappears behind / reappears from behind Jupiter)
- eclipses (moon enters / leaves Jupiter's shadow)

Tap any event to see Jupiter's disk with the moons and shadows at mid-event, with a time slider and play button.
It runs entirely in the browser, with no server and no account. After the first load it works offline.

## Run it

**Quickest:** open `index.html` in Chrome, Edge or Firefox. (`jovian-events-standalone.html` is the same app in one file.)

### Linux desktop icon

```bash
./install-linux.sh          # adds "Jovian Events" to the application menu (and Desktop)
./install-linux.sh remove   # uninstall
```

The launcher opens the app in its own window using Chrome/Chromium/Brave/Edge if present, otherwise your default browser.

### Android (or any phone) icon

A phone needs the app served over **HTTPS** to install it as an app. Put this folder on any free static host, then open the address in Chrome on the phone and choose **Install app** (or **Add to Home screen**) from the menu. It then opens full screen and works offline.

- GitHub Pages: create a repository, upload these files, then Settings, Pages, deploy from the main branch.
- Netlify Drop (app.netlify.com/drop): drag the folder onto the page.
- Cloudflare Pages: upload the folder.

(The same address also lets you install it on the Linux PC from Chrome's address bar, if you prefer that to `install-linux.sh`.)

## Using it

1. **Location**: type latitude/longitude, pick a city, or tap *Use my location* (needs HTTPS or localhost; otherwise type it in). The time zone is taken from your browser and can be changed. *Show UT* switches all times to UT.
2. **Dates**: next 7 days, 30 days, year, or a custom range (up to about two years).
3. **Events to list**: tick the event types and moons. *Multiple only* shows just double/triple shadow transits.
4. **Visibility filters**
   - Jupiter minimum altitude.
   - Sun maximum altitude. Civil twilight ends at &minus;6&deg;, nautical at &minus;12&deg;, astronomical darkness begins at &minus;18&deg;.
   - Minimum separation of Earth's Moon from Jupiter (optionally only while the Moon is above the horizon). The list shows the separation, and the viewer shows the Moon's altitude and phase.
   - Whole event visible, or at least N minutes of it.
5. **Eyepiece view**: refractor with diagonal (mirror image, N up / E right), Newtonian or straight-through (rotated 180&deg;, S up / E right), or sky chart (N up / E left). The mount can be equatorial (celestial north up) or alt-az (zenith up). The N/E (and Z) arrows are drawn on the picture. Extra *Flip* switches cover other optical trains.
6. **Night red** dims everything to red for use at the telescope. CSV and calendar (.ics) export cover the list as filtered.

## How events are defined

| Event | Start / end shown | Notes |
|---|---|---|
| Shadow transit | First and last contact of the shadow's edge with Jupiter's limb | The viewer also lists "shadow centre on limb", which is what most almanacs publish (2&ndash;4 min after first contact) |
| Multiple shadow transit | Period when every shadow is **entirely** on the disk | Gaps shorter than the filter *min. simultaneous time* are hidden |
| Moon transit | First and last contact of the moon with the limb | |
| Occultation | Moon's centre crosses the limb | Contact times are in the viewer |
| Eclipse | Moon's centre crosses the half-light edge of Jupiter's shadow | The fade (penumbra to full dark) is shown in the details |

The shadow is drawn with the moon's own radius; the real shadow has a soft edge.

## Accuracy and checks

Moon positions come from the L1.2 theory in [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT licence, bundled in `vendor/`). Light-time is included, so times are those an observer sees. Jupiter's oblateness is modelled.

Checked against published times (`test/validate.js`, `test/check_may2026.js`):

- 24 Jan 2015 triple shadow transit: Callisto, Io and Europa ingress/egress and the simultaneous window agree with Sky & Telescope to within about a minute.
- 8 Dec 2026 and 16 May 2026 shadow ingress/egress agree with Astronomy.com's Sky Today to within about two minutes.

Not modelled: atmospheric seeing and limb darkening effects on how early or late you can see a shadow, mutual events between moons, and the Great Red Spot (the disk in the viewer is a schematic belt pattern).

## Files

`index.html`, `style.css`, `app.js` (interface) &middot; `engine.js` (all the astronomy; also usable from Node) &middot; `vendor/` (astronomy-engine) &middot; `manifest.webmanifest`, `sw.js`, `icons/` (installable app) &middot; `install-linux.sh` &middot; `tools/build-standalone.js` &middot; `test/`.
