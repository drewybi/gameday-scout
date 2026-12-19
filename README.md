# GameDay Scout

Mobile-first coaching hub. Basketball coaches write a weekly scout, save it to their game library, and publish a swipeable player link.

## Run locally

```bash
npm install
npm start
```

The server binds to `0.0.0.0` and `process.env.PORT || 3000`. SQLite lives in `process.env.DATA_DIR || './data'`.

Open [http://localhost:3000](http://localhost:3000).

## Demo workspace

On the public login page, tap **Demo: Bendigo Braves Coach** to open the seeded Bendigo Braves workspace.

Seeded coach account (optional manual sign-in):

- Email: `coach@bendigobraves.com.au`
- Password: `BravesCoach26!`

Seeded public player deck (no login):

- [http://localhost:3000/g/braves-rd8](http://localhost:3000/g/braves-rd8)

The login screen is generic basketball branding only. Club colours and the Bendigo Braves logo appear after sign-in.

## What coaches can do

1. Sign in or create a club workspace
2. Open the saved game library to create, view, duplicate, or delete games
3. Edit fixture details and a flexible set of text-only slides
4. Keep a saved team roster and optionally add a Team Check-In slide
5. Publish a public player link, copy it, preview the player view, or share the link
6. Watch live player read receipts and reset check-ins
7. Update club name, colours, and logo in Club Settings

Players open `/g/<slug>` with no login, swipe through the scout, and tap their name to confirm they have read it.

## Stack

- Node.js + Express
- SQLite (`data/gameday.sqlite`)
- HTML player deck with Barlow Condensed italic headlines
- Self-hosted Barlow Condensed and Inter
