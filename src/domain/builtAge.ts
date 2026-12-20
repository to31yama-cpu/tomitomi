import { isUnknownValue } from "./unknown";

const ERA: Record<string, number> = { 明治: 1867, 大正: 1911, 昭和: 1925, 平成: 1988, 令和: 2018 };

/**
 * 築年数の短い表示（カード用）。「1980年頃」→「築約46年」、「1995」→「築31年」、「昭和55年」→「築46年」。
 * 年が読み取れないときは書かれた言葉をそのまま（「わからない」などは出さない）。
 */
export function builtAgeLabel(builtYear: string | undefined, now = new Date()): string {
  const text = (builtYear ?? "").trim();
  if (!text || isUnknownValue(text) || /不明/.test(text)) return "";
  const approx = /頃|ごろ|代|約/.test(text);
  let year = 0;
  const western = text.match(/(1[89]\d{2}|20\d{2})/);
  if (western) year = Number(western[1]);
  else {
    const era = text.match(/(明治|大正|昭和|平成|令和)\s*(元|\d{1,2})/);
    if (era) year = ERA[era[1]] + (era[2] === "元" ? 1 : Number(era[2]));
  }
  if (!year) return text.length <= 10 ? text : "";
  const age = now.getFullYear() - year;
  if (age < 0) return "";
  if (age === 0) return "築1年未満";
  return `築${approx ? "約" : ""}${age}年`;
}
