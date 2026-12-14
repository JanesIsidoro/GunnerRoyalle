# Gunner Royalle: 2D battle royale with guns (browser + phone + QR code)

Multiplayer for about 30 people (configurable limit: 40). The Node.js server runs the match (it is authoritative),
so nobody can cheat by tampering with the browser.

## Run on a local network (Wi-Fi)

```bash
npm install
npm start
```

1. Open `http://localhost:3000` on the PC connected to the big screen/projector (the **host** screen).
   It creates a new **session** with its own code (e.g. `K7QXP`).
2. Players scan the **QR code**, which takes them straight into that session
   (`http://192.168.x.x:3000/play?room=K7QXP`). They can also open `/play` and type the code.
3. With 2 or more players, click **Start match**.

## Sessions

- Every host screen creates its own session, so several groups can play on the same server at the same time,
  each with its own players, map and scoreboard. No password or key is needed.
- Only the screen that created a session controls it. Reloading that page keeps the same session
  (the code stays saved in the browser tab); opening the host page in a new tab or on another PC creates a new session.
- A session is removed 2 minutes after its host leaves if nobody is left in it, or 15 minutes after the host leaves
  in any case.
- Limits: 40 players per session (`MAX_PLAYERS`) and 100 sessions per server (`MAX_ROOMS`).

> All phones must be on the same Wi-Fi as the PC. If the Windows firewall asks, allow port 3000.

## Deploy to the internet (e.g. Render)

- The repository includes a `render.yaml`: on Render, use **New → Blueprint** and point it at this repository.
  It creates a Web Service (Node 20, `npm ci` / `npm start`, health check at `/healthz`).
- Or create a **Web Service** manually: Build `npm ci` · Start `npm start`.
- Set `PUBLIC_URL=https://your-app.onrender.com` (optional, since the QR code uses the domain being accessed).
- The service must support WebSocket (Render does).

## Controls

- **Phone** (preferably in landscape): the left side of the screen is the movement joystick. Your character **aims
  where it walks**. Tapping the right side (🔫 button) shoots **in the direction your character is facing**.
  A dashed line on the ground shows where your shot will go.
- **PC** (for testing): WASD/arrow keys to move; Space, J or click to shoot. Use `/play`.

## Characters

Before joining, each player builds their own pixel-art character: hat (bandana, cap, cowboy, beanie, helmet, crown,
top hat, headphones, viking), hair and hair color, skin tone, shirt, pants, shoes, face accessory and back item
(backpack or cape). Almost everything comes in 16 colors. The choice is saved on the phone. In the lobby and between
matches, the **👕 Customize** button lets you change your look.

To tell players apart: colored ring at their feet, name tag in their color, avatar in the big-screen list and colored
names in the kill feed. Repeated names get a number (`Ana`, `Ana 2`…). Your own character has a white ring and an arrow.

## Maps

The host picks the map on the big screen (or leaves it on **Random**). The lobby shows a preview.

| Map | Highlights |
|---|---|
| 🌲 Forest | trees, rocks, ruins, lakes (water slows you down) |
| 🏜️ Desert | rocks, cacti, crates, oasis |
| ❄️ Snow | pine trees, ice blocks, frozen lakes |
| 🏙️ City | blocks of buildings, alleys, cars, parks and a central square |
| 🌋 Volcano | basalt rocks and **lava pools (they deal damage)** |

## Rules

- **One gun for everyone:** every player carries the same rifle. Bullets travel fast but have a limited range,
  and walls and obstacles stop them. **One shot knocks a player out.**
- **Ammo only from the map:** each round starts with 5 bullets (max 30). There is no reload button: the only way to
  get more ammo is to **walk over the ammo crates** scattered around the map (+8 each). A crate you pick up reappears
  somewhere else after 18 s. With no ammo, the trigger just clicks; the phone shows "NO AMMO" and an arrow to the
  nearest crate. Crates also show up on the minimap and on the big screen.
- There is no healing. Health (100) only drops outside the zone or in lava; a bullet takes you down in one hit.
- The purple zone closes in 5 phases. The dashed white circle shows where it will close. Anyone outside takes
  increasing damage.
- Eliminated players spectate. Anyone who joins mid-match plays in the next one.
- **Rounds:** before starting, the host chooses how many rounds the match has (1 to 10) and the length of each one
  (1 to 5 min). A round ends when time runs out or when only one player is left alive. The zone closes at the pace of
  the chosen length. Each round starts with everyone alive, and anyone who joined mid-match plays from the next round.
  There is an 8 s scoreboard between rounds.
- **Score = total kills across all rounds.** Whoever has the most wins.
- **Tiebreaker:** if there is a tie for 1st place at the end, an extra round (up to 1 min) is played with only the tied
  players. The others spectate. Whoever gets the most kills in it wins; if nobody gets a kill, whoever survives wins. If
  it is still tied, there is another tiebreaker (3 at most; after that, the average placement across rounds decides).
- The big screen shows the round, the timer and the live scoreboard (total · this round). The phone shows kills this
  round, the total and your position. The host can **end the match** early; the round in progress counts.

## Sound

- All audio is synthesized in the browser with the Web Audio API (no audio files): a gunshot, a dry click when you pull
  the trigger with no ammo, a reload "clack" when you grab a crate, a thud when a player is eliminated, a countdown
  beep before each round, a victory fanfare and a looping background track.
- The big screen plays every shot, panned by position. The phone plays your own shot instantly and other players'
  shots quieter the farther they are from your camera.
- The 🔊 button cycles **sound + music → effects only → off** (remembered per device).

## Game Pool Hub

When the host page is opened by the gamepoolhub party vote (`?hubOrigin=...`), it reports the created session's join
URL back to the hub (`GAMEPOOLHUB_ROOM_CREATED` via `postMessage`), so voters are redirected straight into the game.

## Quick tweaks (top of `server.js`)

`MAP`, `SPEED`, `P_R` (player size), `MAX_ROOMS`, `INTERMISSION_MS`, `TIEBREAK_MAX_S`, `MAX_TIEBREAKS`, `BULLET_SPEED`, `BULLET_RANGE`, `FIRE_CD`, `START_AMMO`, `MAX_AMMO`, `CRATE_AMMO`, `CRATE_MIN`/`CRATE_PER_PLAYER`/`CRATE_MAX`, `CRATE_RESPAWN`, `WATER_SLOW`, `LAVA_DPS`, `PHASES` (zone timing and damage), `MAX_PLAYERS`.
Each map's generation lives in the `GEN` object in `server.js`, and the visuals (colors, decoration, obstacles) live in `THEMES`/`OBST` in `common.js`.

## Structure

```
server.js          server (Express + Socket.IO + QR code generation)
public/index.html  host screen (QR, players, full map)
public/host.js
public/play.html   player screen (phone)
public/play.js     character editor, joystick, camera, ammo HUD, minimap
public/common.js   pixel-art characters, gun, bullets, ammo crates, themed maps and world rendering
public/sound.js    synthesized sound effects and background music (Web Audio)
```
