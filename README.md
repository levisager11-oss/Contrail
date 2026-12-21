# Contrail

An airline tycoon for the browser. You start in 1955 with one propeller plane and build an
airline that spans the world by 2040.

- **A smooth start (version 2.0):** “Start flying” on the title opens a normal career from an easy home
  near the player in one tap. A guide (11 steps) walks through the first route (the bar names the
  planners' best city, with a button) and the first new plane (the shop marks the best pick); the
  first week's flights get a moment of their own with the bonus and the next milestone. The next
  milestone always sits at the top of the map (red when the money is running out) and opens the Plan.
- **Plan and advice:** the Plan panel (tap the strip at the top, or More) says what pays and what
  loses money, and why: routes in the red with the reason (too many seats, fares too low, rivals,
  a worn-out plane, the wrong plane for the distance), leased planes that do not earn their lease,
  idle and worn planes, better fares on every route, the next plane worth getting, and how many weeks
  the money lasts. “Last week in short” takes the week's result apart (routes, crews on the ground,
  leases, office, desks, interest, the rest). The shop shows for every type what it would bring
  after its crews, its office share and a lease, and asks before an order the planners think loses
  money; the fleet shows what each plane brought last week. All of it is `src/sim/advice.ts`.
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
`hard` (career on hard), `passengers` (thousands of passengers carried in a career), `fleet`
(most planes at one time) and `decade` (the score when 1964 closes in a career started in 1955).
The badges are listed in `src/sim/goals.ts`; `toki.json` is written from that list with
`npx tsx tools/make-toki.ts`.

## Stats moments (Toki)

Sent with `toki.event(name)` (`tokiEvent` / `tokiOnce` in `src/app/store.ts`); Toki counts each once
per player and day. `tokiOnce` also remembers it in the game (`flags["e:" + name]`).

| Name | When |
| --- | --- |
| `career-start` | a new career begins (quick start or setup) |
| `sandbox-start` | a new sandbox begins |
| `daily-start` | today's daily challenge is started (not when it is continued) |
| `first-route` | the first route has flown its first week |
| `first-profit-month` | a career closes its first month with a profit |
| `second-plane` | a career has a second plane (bought, leased or on order) |
| `tutorial-done` | the guide is played to its end (second plane on a route, or 30 weeks after ordering) |
| `first-profit-year` | a career closes its first year with a profit |
| `year-1960`, `year-1970` | a career started in 1955 reaches 1960 / 1970 |
| `era-2` … `era-6` | a career reaches 1965, 1980, 1995, 2010, 2025 (a new look) |
| `went-public` | the airline sells its first shares |
| `rescue-loan` | a career takes the bank's rescue loan |
| `bankrupt` | a game ends in bankruptcy |
| `career-finished` | a career reaches the end of 2040 |
| `daily-done` | a daily challenge is finished |

## Games from before version 2.0

New careers and sandboxes carry `gen: 2`. Only they get the three early milestones with a bonus (a
month in profit, two planes, a year in profit) and the honest cheap-plane offer (only a plane that
would earn from the bases, for money the airline has, with the planners' estimate, and no big check
straight away). Careers started before, and every daily challenge, play exactly as they did
(`tests/rules.test.ts`); the advice, the guide's texts and the new badges work for them too.

## Run it

    npm install
    npm run dev        # http://localhost:5174
    npm run build      # the finished game in dist/ (works from any folder, nothing is loaded from other servers)
    npm run preview    # serves dist/ on http://localhost:4174

    npm test           # vitest: the simulation, saving, the first years (tests/start.test.ts), toki.json
    npm run typecheck

## How it is built

- `src/sim/` is the game without any screen: cities, planes, the travel market, money, events,
  rivals, goals, and the planners' advice (`advice.ts`: what a plane costs on the ground, what each
  plane brings, the week's result taken apart, the best next plane, the advice list). It runs one week at a time from a seed, so the same seed and the same moves
  always give the same game (that is what makes the daily challenge fair).
- `src/app/` is what you see: the map on a canvas (`map/`), the panels (`ui/`, Preact), six era
  looks (`themes.ts`, `styles.css`), sound, saving.
- Speed and battery (`map/map.ts`): the sea, the land and the grid are kept as a picture a little larger
  than the view, so panning, the menu's drift and small zooms only move or stretch it; routes, cities and
  names are drawn again only when what they show changed. Phones draw at most 60 pictures a second
  (`map/pace.ts`), the menu 30; paused with nothing moving, the map and the clock stop asking for screen
  refreshes until the next change. The coastlines (`public/land.json`, from `npm run land`) are loaded
  after the code, so the title does not wait for them; `index.html` shows the logo until the code runs.
- The game saves itself in the browser (`localStorage`, one entry, squeezed, well under 150 KB
  even after 85 years with five rivals). A broken save never stops the game from starting.
- `tools/bot.ts` plays whole careers for balance checks:
  `npx tsx tools/bot.ts careful 1 nyc 7` (style: careful, greedy, idle; difficulty 0 to 2; home
  city; seed). `tools/matrix.ts` prints one finished career as a line of JSON (score, rank) for comparing difficulties.
- `tools/shot.mjs` with the `tools/sc-*.mjs` scenes opens the built game in a headless browser
  at any screen size and takes pictures; that is how the pictures in `public/toki/` were made.

The coastlines are from Natural Earth (public domain). Fonts are bundled with the game
(`@fontsource`, open licences).
