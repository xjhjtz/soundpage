import wordsRaw from "./english-words.txt?raw";
import { createLocalFormatter, type LocalFormatResult } from "./textFormatCore";

const WORDS = new Map(
  wordsRaw
    .split(/\r?\n/)
    .filter(Boolean)
    .map((word, index) => [word, index + 1] as const),
);

/** Local rules run before any network request and never block typing. */
export const formatTextLocally: (input: string) => LocalFormatResult =
  createLocalFormatter(WORDS);

export type { LocalFormatResult };
