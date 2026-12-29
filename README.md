# ❄️ Winter Wonderland: an NYE drawing projection

A teamLab-style party installation. Guests colour in a printed creature, hold it up to a webcam, and watch it
come alive in a projected winter night. There are two scenes, and you can switch between them or run both at once:

- **Winter Wonderland** (for a wall): owls soar and perch in the pines, deer wander and graze, party penguins
  waddle and hop, ice skaters glide and spin across a frozen pond, snow geese, wish lanterns and snowflakes drift
  through the sky, a polar bear sleds downhill (and wipes out), an otter ice-fishes, and every so often,
  if you're lucky, Bigfoot stomps through. All ten creatures live here.
- **Night Sky** (for the ceiling): you're lying on your back in a snowy forest looking straight up. Owls, snow
  geese flying in V formation, glowing wish lanterns and spinning snowflakes drift in every direction under an
  aurora, with no "up", so it reads from anywhere in the room.

It's New Year's and winter themed, not Christmas.

At midnight there's a countdown, every creature launches into the sky and bursts into fireworks in the
colours its guest used (except the penguins, who put on party hats and dance), "Happy New Year" lights up,
and then everyone drifts back in.

Everything runs on your own wifi. Nothing is hosted on the internet.

![The scene with guests' creatures](docs/scene.jpg)

| A new drawing arrives | Midnight |
|---|---|
| ![Arrival](docs/arrival.jpg) | ![Midnight fireworks](docs/midnight.jpg) |

**Night Sky, for the ceiling:**

![The ceiling scene](docs/sky.jpg)

| A new drawing arrives | Midnight |
|---|---|
| ![Arrival](docs/sky-arrival.jpg) | ![Midnight on the ceiling](docs/sky-midnight.jpg) |

---

## What you need

- **A laptop connected to the projector.** It runs the server and the scene. For both scenes at once, use two
  projectors: a second display on the same laptop, or a browser on any other computer on the wifi.
- **A second laptop with a webcam.** This is the scan station. A phone or tablet can upload photos instead (see below).
- Both on **the same wifi network**.
- [Node.js](https://nodejs.org) 18 or newer on the projector laptop.
- A printer, paper and **thick markers**.

## Setup

```bash
git clone <this repo>
cd nye-winter-wonderland
npm install
npm start
```

`npm start` prints every address you need, for example:

```
❄️  NYE Winter Wonderland is running

  Projector display   http://localhost:8080/display
  Printable templates http://localhost:8080/print
  Control panel       http://localhost:8080/
  Gallery             http://localhost:8080/gallery

  Scan station (on another laptop on this wifi):
                      https://192.168.1.23:8443/scan
```

## How to run the party

### 1. Choose a scene and print its templates

Open the control panel at `http://localhost:8080/` and click a scene (more on scenes below). Then open
**`http://localhost:8080/print`** (with the server running):

1. Type how many of each creature you want (or use **Set all to…**).
2. Click **Create PDF**. You get one PDF with every sheet, ready to take to a library or print shop. It downloads,
   and is also saved on the laptop in `printed/`.
3. `printed/printed-sheets.json` records every batch: when it was made, which sheet numbers of each creature it
   contains, and where its PDF is. The print page lists past batches too.

Every sheet carries a small fifth code at the bottom with a unique, invisible sheet number. If a guest adds to
their drawing and scans the same page again, it's recognised as a new version of the same drawing (see
"Re-scans" below). There's no number printed for anyone to see; it just works. Sheet numbers are never reused
(until about 900 of one creature), so you can make more batches any time.

The ready-made PDFs below have **no** sheet codes (every printout of a PDF would be identical), so re-scans of
those pages count as new drawings. Use them only if you can't print from the print page:

| Scene | Creatures | Ready-to-print PDF |
|---|---|---|
| Winter Wonderland | all ten | [`templates-winter.pdf`](templates-winter.pdf) |
| Night Sky | Snowy Owl, Snow Goose, Wish Lantern, Snowflake | [`templates-sky.pdf`](templates-sky.pdf) |

- Print at **100% / "Actual size"** on US Letter.
- **Don't trim the black squares.** The corner ones tell the scanner which creature it is and straighten the
  page; the one at the bottom centre identifies the individual sheet.

![Winter Wonderland templates](docs/templates.jpg)
![Night Sky templates](docs/templates-sky.jpg)

### 2. Start the projector

On the projector laptop, open **`http://localhost:8080/display`** and press **F** for fullscreen.

**Keeping it awake:** while `npm start` is running, the Mac won't go to sleep, dim its screen or start the
screensaver (the server runs macOS's `caffeinate` until you press Ctrl+C), and the display page also asks the
browser to keep the screen on. Three things it can't override, so check them before the party:
- **Plug the laptop in.** On battery, macOS may still sleep or dim when the battery gets low.
- **Don't close the lid** unless it's plugged in *and* connected to the projector (macOS's closed-lid mode).
- **Turn off Low Power Mode** (System Settings → Battery), which can dim the screen anyway.

### Scenes: switching, or running two at once

![Control panel](docs/control-panel.jpg)

- **Switch scenes:** click a scene in the control panel. Every open display that isn't pinned reloads into
  that scene within a second, and the choice is remembered across restarts.
- **Two projectors at once** (for example the wall *and* the ceiling): open each scene's **Pinned display** link
  (`/display?scene=winter` and `/display?scene=sky`) on its own projector. A pinned display ignores the switcher.
- **Each scene only shows its own creatures.** Winter Wonderland shows all ten; Night Sky shows only the
  flyers (owl, goose, lantern, snowflake), so a scanned deer appears on the wall but not the ceiling. A scan made for a scene that isn't showing is still
  saved, and appears when that scene is shown.
- On the ceiling, point the projector straight up and let the image fill as much of the ceiling as you can.
  Arrival titles and the countdown read from the projector's "bottom" edge, so put that edge toward where
  most people stand.

### 3. Set up the scan station

On the webcam laptop, open the **`https://…:8443/scan`** address printed by `npm start`.

**A phone or iPad works too.** Open the same address in Safari or Chrome on any device on the same wifi. It uses
the back camera, so guests lay their drawing down and point the camera at it. On a phone or tablet the preview is
the right way round. It's only mirrored for a camera facing the person, like a laptop webcam or a selfie camera.
The camera menu at the bottom switches between cameras, and **⇋** flips the preview if you ever want to. The page
keeps the phone's screen from locking while it's open; if that doesn't work on your phone, turn Auto-Lock off
for the party (Settings → Display & Brightness → Auto-Lock → Never), and keep it plugged in.

- The first time, the browser warns that the connection isn't private. That's expected: the app makes its own
  certificate so the browser will allow camera access. Click **Advanced → Proceed**.
- Allow camera access.
- The green dot in the corner means it's connected to the projector.

![Scan station](docs/scan-station.jpg)

### An iPad as a walk-up scan station (the NYE Scanner app)

`ipad-app/` is a small iPad app for an unattended scan station. Guests walk up and hold their drawing to the
iPad's **front camera**, like a mirror. The app finds the party laptop on the wifi by itself (no typing addresses),
shows the scan page full screen with no buttons, keeps the screen awake, and reconnects on its own if the laptop
restarts.

**Install it (once, about 10 minutes):**
1. On the iPad: **Settings → Privacy & Security → Developer Mode → on** (it restarts). If you don't see Developer
   Mode, plug the iPad into the Mac first and open Xcode; it appears after that.
2. Plug the iPad into the Mac with a cable and tap **Trust** on the iPad.
3. Open `ipad-app/NYEScanner.xcodeproj` in Xcode.
4. Click the **NYEScanner** project → **Signing & Capabilities** → **Team**: pick your Apple ID (**Add an
   Account…** if it isn't there; a free Apple ID works). If Xcode says the bundle identifier is taken, change
   `local.nye.scanner` to something unique, like `local.nye.scanner.yourname`.
5. At the top of the window, choose your iPad as the run destination and press **▶ Run**.
6. The first time, the iPad refuses to open it: **Settings → General → VPN & Device Management** → your Apple
   ID → **Trust**. Then open **NYE Scanner**, and allow the camera and **local network** access when asked.

With a free Apple ID the app works for **7 days**, then needs installing again (repeat step 5). Install it
within a week of the party.

**At the party:**
1. Start the server on the laptop (`npm start`) and put the iPad on the same wifi.
2. Open **NYE Scanner**. It shows "Looking for the party laptop…" for a moment, then the scanner.
3. Lock the iPad to the app with **Guided Access**: **Settings → Accessibility → Guided Access → on** (set a
   passcode), then in the app **triple-click** the top button (or the Home button) and tap **Start**. To get out,
   triple-click again and enter the passcode.
4. Stand the iPad up at about chest height, facing where guests will stand, plugged in, in good light.

Hidden settings: **press and hold the top-left corner for three seconds**. There you can type the laptop's
address by hand (if automatic finding doesn't work on your wifi), reload the scan page, or search again.

The same walk-up mode works in any browser too: add `?kiosk=1&camera=front` to the scan address.

### 4. Guests draw and scan

1. Colour the creature with bold markers and write a name in the box.
2. Hold the page up to the webcam, by its **sides** so all four corner squares are visible.
3. Hold still for about a second. A ring fills up, the screen flashes, and it says **"Look at the wall!"**
4. On the wall the creature appears large in a burst of sparkles, with the guest's handwritten name. After a few
   seconds it shrinks down and joins the scene.

**Uploading instead of holding it up:** the **📷 Photo / PDF** button on the scan page accepts a photo of a
coloured sheet (taken straight on, all four corners visible) or a PDF of a digitally coloured template.

### 5. Midnight

Midnight is automatic, based on the projector laptop's clock. In the last few hours a small "2027 in 1:23:45"
clock shows in the corner (toggle it with **C**). The last 10 seconds are a big countdown, followed by the
fireworks show.

**Do a dry run beforehand:** press **M** on the display (or "Test midnight" in the control panel) to run the
countdown 15 seconds from now.

## Controls

### Keys on the projector display

| Key | Does |
|---|---|
| **F** | Fullscreen |
| **D** | Add a demo creature with the full entrance (**Shift+D** adds one quietly) |
| **M** | Test midnight: countdown starts in 15 s |
| **C** | Show/hide the corner countdown clock |
| **X** | Send every creature away. They stay away after a reload; new drawings still arrive. Same as "Clear the wall" in the control panel |
| **B** | Bring everyone back. Same as "Bring back all drawings" in the control panel |
| **H** | Help overlay |

### Control panel: `http://localhost:8080/`

Links to every page, the scan-station address, and remote buttons for adding demo creatures (pick which one, or "Surprise me"), testing midnight,
clearing the wall and reloading the display. Handy when the display is fullscreen on the projector.

### Gallery: `http://localhost:8080/gallery`

Every drawing of the night with the guest's name. **Hide** removes a drawing from the wall immediately, for when
someone draws something rude; **Show** brings it back. **Delete** removes a drawing permanently, from every
projector and from `scans/`, after a confirmation (it can't be undone). Every scan is also saved to `scans/` as a keepsake: the cut-out creature, the name,
and a flattened copy of the whole page.

### Re-scans: drawings that get updated

Guests often come back to add more. Because every printed sheet has its own hidden code, scanning the same page
again is recognised automatically. Choose what happens in the control panel under **When a drawing is scanned
again**:

- **Upgrade it** (default): the creature already on screen bursts into sparkles that stream into the arrival
  portal, and the new version appears with "This Winter Deer just got an upgrade!", then takes the old one's
  place. Only the latest version of each sheet is shown. The scan station greets them with "Welcome back!".
- **Keep every version**: each scan is its own creature, so earlier versions stay alongside the new one.

The gallery groups all versions of a sheet together. Hiding or deleting the latest version brings back the one
before it (in "Upgrade it" mode).

### Display URL options

| Option | Example | Does |
|---|---|---|
| `scene` | `/display?scene=sky` | Pin this screen to a scene (`winter` or `sky`) |
| `demo` | `/display?demo=12` | Start with 12 demo creatures (good for testing the projector) |
| `cap` | `/display?cap=60` | Maximum creatures on the wall at once (default 40; the oldest leave first) |
| `crowd` | `/display?crowd=12` | Above this many on screen, some wander off for a while and come back (default 18 on the wall, 15 on the ceiling) |
| `midnight` | `/display?midnight=2026-12-31T23:59:00` | Override when midnight is |

## Tips

- **Lighting matters most.** Point a lamp from behind the scan laptop at where people hold their drawings.
  Avoid strong backlight such as a window behind the guest.
- **Thick markers beat crayons, and crayons beat pencils.** Projectors wash out pale colours.
- **Fingers off the corners.** Three of the four corner squares is enough, but four is more accurate.
- **Test in the real room.** Check how bright the projector is against your wall before the party.
- With a laptop webcam the scan page shows a mirror image, like a selfie camera; on a phone's back camera it
  doesn't. The **⇋** button flips it either way.
- If the corner dot on the scan page turns red, the scan laptop has lost its connection to the projector laptop.
  Check that both are on the same wifi. Some guest networks block devices from talking to each other.

## Troubleshooting

| Problem | Fix |
|---|---|
| Scan page says "Camera unavailable" | Use the **https://…:8443/scan** address, not http |
| "Almost! Show all four corners" never goes away | More light, hold the page flatter and still, keep fingers off the squares |
| Nothing appears on the wall after a scan | Make sure the display page is open; reload it. Check the red/green dot on both pages |
| Certificate warning every time | Normal for a self-signed certificate. If the laptop's IP changes, the certificate is regenerated on the next `npm start` |
| Port already in use | Another copy is running. Stop it, or run `PORT=8081 HTTPS_PORT=8444 npm start` |
| Want a fresh start | Stop the server and delete the contents of `scans/` |

You can check the scanner without a webcam at `http://localhost:8080/test`. It makes fake photos of coloured
sheets (tilted, unevenly lit) and runs them through the pipeline.

---

## How it works

**Templates.** Each sheet has four [ArUco](https://www.uco.es/investiga/grupos/ava/portfolio/aruco/) markers.
Their IDs encode which creature it is and which corner each one sits in. Because the software knows every
template's exact outline, it never has to guess what was drawn. A fifth marker (IDs 100 to 999) is the sheet's
serial number, handed out per creature by the server (`/api/serials`) when the print page renders. Numbers fetched
but never printed are reused, so reloading the print page doesn't use them up.

**Scanning** (`public/js/pipeline.js`, runs in the scan station's browser):

1. Detect the corner markers ([js-aruco2](https://github.com/damianofalcioni/js-aruco2)) and wait until the sheet is held still.
2. Compute a homography from the markers and flatten the page.
3. Model the paper's brightness across the sheet (a quadratic fit) to cancel uneven lighting, then set white and black points.
4. Cut the creature out along its known outline. At the edge, only real ink is kept, so the paper doesn't leave a white fringe.
5. Boost saturation so colours survive a projector.
6. Lift the handwritten name out of the name box as glowing white ink.
7. Upload to the server, which saves it and pushes it live to the display (Server-Sent Events).

**Animation** (`public/js/display/`, [three.js](https://threejs.org)). Each drawing is a texture on a finely
subdivided mesh, and a per-creature rig bends the mesh, so every marker stroke survives:

- **Owl:** wing flaps with foreshortening, gliding, wings fold when perched on the big pines, head tilts, and very occasionally it turns its head all the way round
- **Deer:** four independently swinging legs, head dips to graze, tail flicks
- **Penguin:** side-to-side waddle, alternating feet, flapping flippers, hops; at midnight they put on party hats and dance
- **Ice skater:** glides on the pond, lifts the free leg, arms sway, scarf flutters, spins, leaves a sparkle trail
- **Snow goose:** flapping wings, gliding, and V formations (each goose follows another, behind and to one side)
- **Sledding polar bear:** zooms down the sledding hill on the left with its scarf streaming, skids across the
  meadow and, about one run in three, flips and face-plants in a puff of snow and lies there seeing stars, then trudges back up the hill with its
  sled and does it again
- **Ice-fishing otter:** sits by a hole in the pond ice. Something nibbles, it yanks the rod, and out comes a
  fish (it hops for joy and gobbles it) or a boot (it shakes its head and tosses it over its shoulder). Now and
  then it bounds off to a new fishing spot
- **Bigfoot:** rarely seen. After his arrival he stomps off, and only reappears every couple of minutes,
  crossing the meadow from one side to the other. On the way he might stop to wave at everyone, or flop over
  and make a snow angel
- **Wish lantern:** sways, its flame flickers, and it glows with a warm halo as it drifts
- **Snowflake:** spins as it falls from the top of the sky to the meadow, settles, melts into a little puddle,
  and a new fall begins. On the ceiling it falls towards you from far away and drifts past

When there are lots of drawings, some wander off-screen for a while and come back later (lanterns shrink away
into the distance instead; snowflakes stay away a while after they melt), so the scene never gets too crowded. Owls keep their distance from each
other; only geese fly together. Nobody walks or skates over an otter's fishing hole, and penguins and the polar bear keep off the ice.

On the ceiling, creatures are drawn at different depths (nearer ones are bigger and pass in front), and the
midnight fireworks burst all over the sky instead of launching from the ground.

Each backdrop is a single fragment shader. Winter Wonderland has an aurora, stars, moon, mountains, a snowfield
and a frozen pond with the aurora reflected in it. Night Sky has an auroral corona overhead, the Milky Way, a
moon and shooting stars. Pine trees are drawn procedurally, snowfall is GPU particles (falling toward you on the
ceiling), and a bloom pass adds the glow.

## Project layout

```
server.js                    Node server, no dependencies: static files, uploads, live events, HTTPS
printed/                     PDFs made on the print page + printed-sheets.json (not in git)
ipad-app/                    NYE Scanner, the walk-up iPad scan station (Xcode project; see above)
templates*.pdf               Ready-to-print templates (winter = all ten, sky = the four flyers)
public/
  index.html                 Control panel
  display.html               Projector page
  scan.html, js/scan.js      Scan station
  print.html                 Printable templates (rendered from js/templates.js)
  gallery.html               Gallery + moderation
  test.html                  Pipeline self-test
  js/templates.js            Creature outlines, page layout, marker IDs (shared by everything)
  js/scenes.js               Which scenes exist and which creatures live in each
  js/pipeline.js             Marker detection, flattening, colour correction, cut-out
  js/demo.js                 Fake coloured sheets for demos and tests
  js/display/scene.js        Winter Wonderland backdrop: shader, trees, snow
  js/display/sky.js          Night Sky (ceiling) backdrop
  js/display/creatures.js    Rigs and behaviours
  js/display/fx.js           Particles, portal ring, fireworks
  js/display/main.js         Main loop, arrivals, midnight show, keyboard
scans/                       Saved scans (git-ignored)
certs/                       Auto-generated self-signed certificate (git-ignored)
```

## Adding a new creature

Add an entry to `TEMPLATES` in `public/js/templates.js`:
- `layers`: outline shapes and "tubes" (thick limbs), in a 700×700 box
- `details`: interior lines
- `ground`: where its feet are

Then:
1. Give it a rig and a behaviour in `public/js/display/creatures.js`.
2. Add its key to a scene in `public/js/scenes.js`.

It gets the next four marker IDs automatically and appears on the print page.

To add a whole new scene, write a backdrop with the same `layout()` and `update()` methods as `sky.js`, and
register it in `scenes.js` and `display/main.js`.
