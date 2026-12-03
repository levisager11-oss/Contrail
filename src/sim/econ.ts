// How the world changes with the years: prices, fuel, interest, how much people fly.
// All money in the game is in the dollars of its year.

type Curve = readonly (readonly [number, number])[];

function at(curve: Curve, year: number): number {
  if (year <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    if (year <= curve[i][0]) {
      const [y0, v0] = curve[i - 1], [y1, v1] = curve[i];
      return v0 + ((v1 - v0) * (year - y0)) / (y1 - y0);
    }
  }
  return curve[curve.length - 1][1];
}

const PRICE: Curve = [[1955, 1], [1965, 1.18], [1970, 1.45], [1975, 2.0], [1980, 3.05], [1985, 4.0], [1990, 4.85], [1995, 5.65], [2000, 6.4], [2005, 7.25], [2010, 8.1], [2015, 8.8], [2020, 9.6], [2025, 11.8], [2030, 13.2], [2040, 16.5]];
/** How much a dollar buys less than in 1955 (general prices, wages) */
export const priceLevel = (y: number) => at(PRICE, y);

const YIELD: Curve = [[1955, 1], [1960, 0.97], [1965, 0.92], [1970, 0.8], [1975, 0.7], [1980, 0.6], [1985, 0.55], [1990, 0.49], [1995, 0.43], [2000, 0.37], [2005, 0.31], [2010, 0.3], [2015, 0.285], [2020, 0.26], [2030, 0.235], [2040, 0.2]];
/** What a usual ticket costs, in the money of its year, for a distance in km (economy, one way). */
export function refFare(km: number, year: number): number {
  return (22 + 0.045 * km) * fareLevel(year);
}
/** How ticket prices moved since 1955: they rose far less than everything else. An airline's running costs follow them. */
export const fareLevel = (y: number) => priceLevel(y) * at(YIELD, y);

const FLY: Curve = [[1955, 0.105], [1960, 0.16], [1965, 0.24], [1970, 0.34], [1975, 0.42], [1980, 0.52], [1985, 0.6], [1990, 0.7], [1995, 0.78], [2000, 0.88], [2005, 0.96], [2010, 1.03], [2015, 1.12], [2020, 1.2], [2030, 1.36], [2040, 1.5]];
/** How readily people fly compared with 2010 */
export const flyGrowth = (y: number) => at(FLY, y);

const TOUR: Curve = [[1955, 0.05], [1965, 0.16], [1975, 0.34], [1985, 0.52], [1995, 0.72], [2005, 0.9], [2015, 1.1], [2025, 1.25], [2040, 1.5]];
export const tourGrowth = (y: number) => at(TOUR, y);

// Fuel in dollars per litre, in the money of its year, without the shocks that events add.
const FUEL: Curve = [[1955, 0.028], [1965, 0.027], [1972, 0.03], [1973.8, 0.032], [1973.86, 0.072], [1975, 0.08], [1979.15, 0.1], [1979.25, 0.19], [1981, 0.26], [1985, 0.21], [1987, 0.14], [1990, 0.2], [1995, 0.14], [1999, 0.13], [2001, 0.2], [2004, 0.3], [2007, 0.56], [2009, 0.45], [2012, 0.8], [2015, 0.42], [2018, 0.56], [2021, 0.5], [2023, 0.75], [2030, 0.8], [2040, 0.95]];
export const fuelBase = (y: number) => at(FUEL, y);

const RATE: Curve = [[1955, 0.04], [1965, 0.05], [1970, 0.075], [1975, 0.08], [1981, 0.15], [1985, 0.1], [1990, 0.09], [1995, 0.07], [2000, 0.065], [2005, 0.05], [2010, 0.035], [2015, 0.03], [2021, 0.03], [2024, 0.065], [2030, 0.05], [2040, 0.045]];
/** A bank's basic yearly interest */
export const baseRate = (y: number) => at(RATE, y);

/** Yearly pay of one crew member (pilots and cabin crew mixed), with all that comes with it */
export const crewWage = (y: number) => 9000 * fareLevel(y) * at([[1955, 1], [1980, 1.25], [2000, 1.45], [2040, 1.7]], y);

/** Usual cruising speed of the time's good planes, for judging how fast a plane feels */
export const eraSpeed = (y: number) => at([[1955, 480], [1960, 700], [1966, 860], [2040, 880]], y);

export const ERA_YEARS = [1955, 1965, 1980, 1995, 2010, 2025] as const;
export const END_YEAR = 2040;
/** 1 to 6 */
export function eraOf(year: number): number {
  let e = 1;
  for (let i = 0; i < ERA_YEARS.length; i++) if (year >= ERA_YEARS[i]) e = i + 1;
  return e;
}
export const interp = at;
