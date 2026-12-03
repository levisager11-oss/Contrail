# Contrail

An airline tycoon for the browser. You start in 1955 with one propeller plane and build an
airline that spans the world by 2040.

- A flat map of the real world with about 150 real cities. Tap two cities to open a route; the
  line curves the way planes really fly, and your planes fly along it live.
- **Fleet:** buy or lease new planes, pick up used ones, choose the seats (economy, business,
  first), overhaul old planes before they break down, sell them when their time is over.
  All makers and models are invented.
- **Money:** loans, fuel contracts, shares (go public, buy back), a company value that is worked
  out every week, and reports with charts for every month and year.
- **Automation:** from 10 planes on, tools can renew the fleet, put free planes to work and set fares
  once a month, and managers can run whole regions for a salary (`src/sim/auto.ts`).
- **Freight and charter:** old planes can become freighters (some types are sold as freighters),
  freight has its own market, prices and numbers (`src/sim/cargo.ts`); holiday charter offers pay
  weekly for a free plane.
- **Events:** oil shocks, strikes, storms, booms, new technology. Many come as a card with two
  or three answers.
- **Rivals:** up to five computer airlines with their own home cities and habits (cheap,
  luxurious, careful, bold). They open routes against you and can be bought or go under.
- **Eras:** the whole look and the music change with the time, from a travel poster in the
  fifties to neon in the eighties and glass in the future.
- Time runs live with pause and three speeds. Everything can be done while paused.
- English and German. Made for phones as much as for wide screens.

## Modes

| Mode | What it is | Score |
| --- | --- | --- |
| Career | 1955 to 2040, three difficulties (the harder, the more the rivals go after your routes) | your part of the company's value at the end |
| Daily challenge | the same start for everyone on a (UTC) day, ten game years | your part of the company's value after ten years |
| Sandbox | any start year, plenty of money, rivals if you like | none |

## How the score is made

Every week the game works out what the company is worth:

    value = what the planes you own would sell for
          + cash
          − debt
          + five times the profit of the last 52 weeks (if there was a profit)

The score is **your part of that value, in thousands of dollars**: if you sold 40% of the
company as shares, 60% of the value counts. Dollars are those of the year the game is in, so a
career that reaches 2040 is counted in 2040 dollars. During a career the best score reached so
far is sent to the list as you play, so a career that is still running, or one that went
bankrupt, counts with its best moment; the daily challenge counts once, at its end.

On Toki the score goes to these lists: the main list (career), `daily` (one list per day),
`hard` (career on hard), `passengers` (thousands of passengers carried in a career) and `fleet`
(most planes at one time). The badges are listed in `src/sim/goals.ts`; `toki.json` is written
from that list with `npx tsx tools/make-toki.ts`.

## Run it

    npm install
    npm run dev        # http://localhost:5174
    npm run build      # the finished game in dist/ (works from any folder, nothing is loaded from other servers)
    npm run preview    # serves dist/ on http://localhost:4174

    npm test           # vitest: the simulation, saving, toki.json
    npm run typecheck

## How it is built

- `src/sim/` is the game without any screen: cities, planes, the travel market, money, events,
  rivals, goals. It runs one week at a time from a seed, so the same seed and the same moves
  always give the same game (that is what makes the daily challenge fair).
- `src/app/` is what you see: the map on a canvas (`map/`), the panels (`ui/`, Preact), six era
  looks (`themes.ts`, `styles.css`), sound, saving.
- The game saves itself in the browser (`localStorage`, one entry, squeezed, well under 150 KB
  even after 85 years with five rivals). A broken save never stops the game from starting.
- `tools/bot.ts` plays whole careers for balance checks:
  `npx tsx tools/bot.ts careful 1 nyc 7` (style: careful, greedy, idle; difficulty 0 to 2; home
  city; seed). `tools/matrix.ts` prints one finished career as a line of JSON (score, rank) for comparing difficulties.
- `tools/shot.mjs` with the `tools/sc-*.mjs` scenes opens the built game in a headless browser
  at any screen size and takes pictures; that is how the pictures in `public/toki/` were made.

The coastlines are from Natural Earth (public domain). Fonts are bundled with the game
(`@fontsource`, open licences).
