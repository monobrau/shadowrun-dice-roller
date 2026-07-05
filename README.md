# Shadowrun 6th Edition Dice Roller

A web-based dice roller for Shadowrun 6th Edition with character stats, SR6 skill pools, Edge boosts, opposed rolls, and initiative tracking.

## Features

### Core Dice Rolling
- Hits on 5s and 6s (SR6E standard)
- Glitch: more than half of pool dice are 1s (can succeed with a glitch)
- Critical glitch: glitch **and** zero hits
- Optional **house rule**: always explode 6s (off by default; SR6E uses 4-Edge Pre boost for exploding 6s)
- Buy hits without rolling: 1 hit per 4 dice (GM approval checkbox)
- Roll labels, copy-to-clipboard, threshold tests

### Character & Pools
- All 8 attributes, base/current Edge tracking
- SR6 skill list with linked attributes
- Skill + linked attribute pool builder
- Untrained penalty (linked attribute − 1)
- Specialization (+2) and Expertise (+3)
- Custom skills, export/import (v2.0 JSON)
- Stun/Physical condition monitor (click boxes)

### Edge Boosts (SR6E)
One boost per action. Pre-roll and post-roll sections.

| Edge | Boost | Timing |
|------|-------|--------|
| 1 | Reroll one die | Post |
| 1 | +3 Initiative | Any |
| 2 | +1 to one die | Post |
| 2 | Negate 1 foe Edge | Pre (opposed) |
| 3 | Buy automatic hit | Any |
| 3 | Heal 1 Stun | Any |
| 4 | Add Edge to pool + explode 6s | Pre |
| 4 | Reroll all failed dice | Post (blocked if glitch) |
| 4 | Heal 1 Physical | Any |
| 5 | 2s count as glitches (target) | Pre (opposed) |
| 5 | Create special effect | Any |

### Combat Tools
- Opposed rolls with glitches, roll both sides, net hits
- Combat ties go to attacker (toggle for general opposed)
- Initiative: Reaction + Intuition + sum of 1–5d6, tie-break, +3 Edge button

### Not Modeled
- AR/DR Edge gain automation, full combat sequence, Edge Actions (separate from Edge Boosts)

## Usage

Open the app via a local web server (ES modules require HTTP):

```bash
npm start
```

Then open **http://127.0.0.1:3000** (or http://localhost:3000).

If you use `npx serve .` without `-l`, it may list extra addresses (often `10.x.x.x`) from virtual adapters on Windows — WSL, Docker, Hyper-V, VPN tunnels, etc. Those are usually **not** your home LAN. Ignore them and use `localhost`, or run `npm start` to bind localhost only.

To share on your local network (phone/tablet at the table):

```bash
npm run start:lan
```

Use the `192.168.x.x` address from the output, not a `10.x.x.x` address unless that matches your router’s subnet.

Alternatives:

```bash
python -m http.server 8080
# → http://127.0.0.1:8080
```

## Tests

```bash
npm test
```

## Project Structure

```
rules/          Pure SR6E rule logic (testable)
app/            UI and localStorage
tests/          Node test runner
deploy/         nginx + homelab runbook (shadowrun.knospe.org)
index.html      Main page
styles.css      Styling
```

## Production (homelab)

Public URL: **https://shadowrun.knospe.org** (Cloudflare Tunnel + Authentik).

See [deploy/DEPLOY.md](deploy/DEPLOY.md) for webhost, tunnel, and Authentik setup.


## Browser Compatibility

Modern browsers with ES modules, LocalStorage, and Clipboard API.

## License

Open source for personal use.
