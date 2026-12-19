# GameDay Scout

Mobile-first coaching hub. Basketball coaches enter five game-day keys and export five club-branded 1080×1350 PNG slides for Stack Team App.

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

The login screen is generic basketball branding only. Club colours and the Bendigo Braves logo appear after sign-in.

## What coaches can do

1. Sign in or create a club workspace
2. Edit fixture details
3. Write or dictate five keys, pick court diagrams, and set jersey numbers
4. Preview five 4:5 slides
5. Share to Stack Team App, download a ZIP, or download individual PNGs
6. Save, reopen, or duplicate game nights
7. Update club name, colours, and logo in Club Settings

## Stack

- Node.js + Express
- SQLite (`data/gameday.sqlite`)
- Canvas renderer for 1080×1350 PNG export
- Self-hosted Barlow Condensed and Inter
