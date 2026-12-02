// Two languages, written side by side where the text is used: T("English", "Deutsch").
export type Lang = "en" | "de";

let lang: Lang = "en";

export function detectLang(): Lang {
  try {
    return (navigator.language || "en").toLowerCase().startsWith("de") ? "de" : "en";
  } catch {
    return "en";
  }
}
export const setLang = (l: Lang) => {
  lang = l;
  try {
    document.documentElement.lang = l;
  } catch {}
};
export const getLang = () => lang;
export const T = (en: string, de: string) => (lang === "de" ? de : en);
export const TT = (pair: readonly [string, string] | string[]) => (lang === "de" ? pair[1] : pair[0]);

const dec = (n: number, d: number) => {
  const s = n.toFixed(d);
  return lang === "de" ? s.replace(".", ",") : s;
};

/** Money, short: $1.2M / 1,2 Mio. $ */
export function money(v: number, digits = -1): string {
  if (!isFinite(v)) v = 0;
  const neg = v < 0;
  const a = Math.abs(v);
  let num: string, unit: string;
  if (a >= 1e9) {
    num = dec(a / 1e9, digits >= 0 ? digits : a >= 1e10 ? 1 : 2);
    unit = lang === "de" ? " Mrd." : "B";
  } else if (a >= 1e6) {
    num = dec(a / 1e6, digits >= 0 ? digits : a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2);
    unit = lang === "de" ? " Mio." : "M";
  } else if (a >= 10_000) {
    num = dec(a / 1e3, 0);
    unit = lang === "de" ? " Tsd." : "k";
  } else {
    num = Math.round(a).toLocaleString(lang === "de" ? "de-CH" : "en-US");
    unit = "";
  }
  const sign = neg ? "−" : "";
  return lang === "de" ? `${sign}${num}${unit} $` : `${sign}$${num}${unit}`;
}
export const moneySigned = (v: number) => (v > 0 ? "+" : "") + money(v);

export function num(v: number): string {
  if (!isFinite(v)) v = 0;
  const a = Math.abs(v);
  if (a >= 1e9) return dec(v / 1e9, 2) + (lang === "de" ? " Mrd." : "B");
  if (a >= 1e6) return dec(v / 1e6, a >= 1e7 ? 1 : 2) + (lang === "de" ? " Mio." : "M");
  if (a >= 10_000) return dec(v / 1e3, 0) + (lang === "de" ? " Tsd." : "k");
  return Math.round(v).toLocaleString(lang === "de" ? "de-CH" : "en-US");
}
export const int = (v: number) => Math.round(v).toLocaleString(lang === "de" ? "de-CH" : "en-US");
export const pct = (v: number, d = 0) => dec(v * 100, d) + (lang === "de" ? " %" : "%");
export const km = (v: number) => int(v) + " km";

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_DE = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
export const monthName = (m: number) => (lang === "de" ? MONTHS_DE : MONTHS_EN)[((m % 12) + 12) % 12];
/** Date of a game week. */
export function dateOf(week: number): string {
  const year = 1955 + Math.floor(week / 52);
  const w = ((week % 52) + 52) % 52;
  return `${monthName(Math.floor((w * 12) / 52))} ${year}`;
}
