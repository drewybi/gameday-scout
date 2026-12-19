# GameDay Scout

Mobile-first coaching hub. Basketball coaches write five game-day keys and publish a swipeable player link.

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
2. Edit fixture details
3. Write or dictate five text-only keys
4. Publish a public player link, copy it, preview the player view, or share the link
5. Save, reopen, or duplicate game nights
6. Update club name, colours, and logo in Club Settings

Players open `/g/<slug>` with no login and swipe through the five keys.

## Stack

- Node.js + Express
- SQLite (`data/gameday.sqlite`)
- HTML player deck with Barlow Condensed italic headlines
- Self-hosted Barlow Condensed and Inter
