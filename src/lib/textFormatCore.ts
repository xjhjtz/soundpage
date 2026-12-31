/**
 * Deterministic English script cleanup. The dictionary is injected so the
 * algorithm can be shared by the desktop app, browser preview and tests.
 */

export interface LocalFormatResult {
  text: string;
  changed: boolean;
  /** True when a lowercase word could not be explained by local rules. */
  needsAi: boolean;
}

const CONTRACTIONS: Record<string, string> = {
  aint: "ain't",
  arent: "aren't",
  cant: "can't",
  couldnt: "couldn't",
  didnt: "didn't",
  doesnt: "doesn't",
  dont: "don't",
  hadnt: "hadn't",
  hasnt: "hasn't",
  havent: "haven't",
  hes: "he's",
  im: "i'm",
  isnt: "isn't",
  ive: "i've",
  mustnt: "mustn't",
  neednt: "needn't",
  shant: "shan't",
  shes: "she's",
  shouldnt: "shouldn't",
  thats: "that's",
  theyre: "they're",
  theyve: "they've",
  wasnt: "wasn't",
  werent: "weren't",
  weve: "we've",
  whats: "what's",
  whos: "who's",
  wont: "won't",
  wouldnt: "wouldn't",
  youd: "you'd",
  youll: "you'll",
  youre: "you're",
  youve: "you've",
};

const PROPER_WORDS = new Map<string, string>(
  [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
    "english",
    "chinese",
    "french",
    "german",
    "spanish",
    "japanese",
    "korean",
    "russian",
    "italian",
    "portuguese",
    "arabic",
    "british",
    "american",
    "australian",
    "canadian",
    "indian",
    "china",
    "europe",
    "asia",
    "africa",
    "america",
    "britain",
    "canada",
    "australia",
    "india",
    "japan",
    "korea",
    "france",
    "germany",
    "spain",
    "russia",
    "italy",
    "christmas",
    "englishman",
    "englishmen",
  ].map((word) => [word, word[0].toUpperCase() + word.slice(1)]),
);

const ABBREVIATIONS = new Set([
  "mr",
  "mrs",
  "ms",
  "dr",
  "prof",
  "st",
  "jr",
  "sr",
  "vs",
  "etc",
  "no",
  "fig",
  "eq",
  "vol",
  "p",
  "pp",
  "e.g",
  "i.e",
  "a.m",
  "p.m",
  "u.s",
  "u.k",
]);

const TOP_LEVEL_DOMAINS = new Set(["com", "org", "net", "cn", "io", "co", "gov", "edu", "uk"]);

/**
 * Split a fused lowercase token (for example "astudent" or "iamastudent")
 * into dictionary words. Unknown tokens stay untouched and are reported to the
 * caller as candidates for the optional AI fallback.
 */
function segmentFused(
  token: string,
  dictionary: ReadonlyMap<string, number>,
): string[] | null {
  const n = token.length;
  if (n < 3 || n > 48) return null;

  // best[i] = highest score for segmenting token[0..i]
  const best = new Float64Array(n + 1);
  best.fill(Number.NEGATIVE_INFINITY);
  best[0] = 0;
  const previous = new Int32Array(n + 1);
  previous.fill(-1);

  for (let end = 1; end <= n; end += 1) {
    const minStart = Math.max(0, end - 18);
    for (let start = end - 1; start >= minStart; start -= 1) {
      const part = token.slice(start, end);
      if (part.length === 1 && part !== "a" && part !== "i") continue;
      const rank = dictionary.get(part);
      if (rank === undefined) continue;
      // Obscure short words create false splits such as "ama" inside
      // "iamastudent". Only trust short fragments that are actually common.
      if (part.length <= 3 && rank > 3000) continue;
      if (!Number.isFinite(best[start])) continue;
      // Favour fewer, longer chunks. This keeps "the teacher" from turning
      // into "the t e a cher" while still allowing short articles.
      const score =
        best[start] + part.length * part.length + 2 + 8 / (1 + Math.log10(rank + 1));
      if (score > best[end]) {
        best[end] = score;
        previous[end] = start;
      }
    }
  }

  if (!Number.isFinite(best[n])) return null;
  const parts: string[] = [];
  for (let cursor = n; cursor > 0; cursor = previous[cursor]) {
    const start = previous[cursor];
    if (start < 0) return null;
    parts.push(token.slice(start, cursor));
    if (parts.length > 8) return null;
  }
  parts.reverse();
  if (parts.length < 2 || parts.every((part) => part.length <= 1)) return null;
  // Guard against nonsense two-letter chains assembled from obscure entries.
  if (parts.length > 2 && !parts.some((part) => part.length >= 3)) return null;
  return parts;
}

function tidyPunctuation(input: string): string {
  let text = input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";

  text = text
    .replace(/([A-Za-z])\s*'\s*([A-Za-z])/g, "$1'$2")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/([,;:!?])(?=[A-Za-z0-9"'(])/g, "$1 ");

  // Add a space after a sentence period unless it belongs to an abbreviation,
  // a decimal number, or a domain-like fragment.
  text = text.replace(/([A-Za-z0-9])\.(?=[A-Za-z])/g, (match, before: string, offset: number) => {
    const prefix = text.slice(0, offset);
    const wordMatch = prefix.match(/([A-Za-z.]+)$/);
    const previousWord = (wordMatch?.[1] ?? before).replace(/^\.+/, "").toLowerCase();
    const remainder = text.slice(offset + match.length);
    const nextWord = remainder.match(/^[A-Za-z]+/)?.[0].toLowerCase() ?? "";
    if (ABBREVIATIONS.has(previousWord) || TOP_LEVEL_DOMAINS.has(nextWord)) return match;
    return `${before}. `;
  });

  return text.replace(/\s+/g, " ").trim();
}

function finishTerminalPunctuation(input: string): string {
  let text = input.trim();
  if (!text) return "";
  text = text.replace(/\s+([,;:])$/, "");
  if (/[,;:]$/.test(text)) {
    text = `${text.slice(0, -1)}.`;
  }
  const closing = text.match(/["')\]]+$/)?.[0] ?? "";
  const core = closing ? text.slice(0, -closing.length) : text;
  if (!/[.!?…]$/.test(core)) {
    text = `${core}.${closing}`;
  }
  return text;
}

export function createLocalFormatter(dictionary: ReadonlyMap<string, number>) {
  return function formatTextLocally(input: string): LocalFormatResult {
    const original = input;
    let needsAi = false;
    const normalized = tidyPunctuation(input);
    if (!normalized) return { text: "", changed: original !== "", needsAi: false };

    let text = normalized.replace(/[A-Za-z]+(?:'[A-Za-z]+)?/g, (token) => {
      const straight = token.replace(/[\u2018\u2019]/g, "'");
      const lower = straight.toLowerCase();
      const contraction = CONTRACTIONS[lower];
      if (contraction) return contraction;

      if (straight.includes("'")) return straight;

      if (dictionary.has(lower)) return straight;
      if (/^[A-Z]{2,6}$/.test(straight)) return straight;
      // Mixed-case names such as "SoundPage" or "iPhone" are intentional;
      // never segment them. All-lowercase runs and ordinary sentence case are
      // safe to repair.
      const mixedCaseName = /[a-z][A-Z]/.test(straight);
      if (!mixedCaseName && /^[A-Za-z]{3,48}$/.test(straight)) {
        const parts = segmentFused(lower, dictionary);
        if (parts) return parts.join(" ");
      }

      if (/^[a-z]+$/.test(straight) && lower.length >= 5) {
        // A lowercase word absent from the dictionary is either a typo, a
        // fused phrase we could not split, or domain vocabulary. AI may look
        // at it only when the user opted in; local output is still safe.
        needsAi = true;
      }
      return straight;
    });

    // Sentence-case pass. It also fixes the pronoun "i" wherever it appears.
    let sentenceStart = true;
    text = text.replace(/[A-Za-z]+(?:'[A-Za-z]+)?|[.!?]+/g, (token) => {
      if (/^[.!?]+$/.test(token)) {
        sentenceStart = true;
        return token;
      }
      const lower = token.toLowerCase();
      const canonical = PROPER_WORDS.get(lower);
      let next = token;
      if (token.startsWith("i'")) {
        next = `I'${token.slice(2)}`;
      } else if (lower === "i") {
        next = "I";
      } else if (canonical) {
        next = canonical;
      } else if (sentenceStart) {
        if (/^[A-Z]{2,6}$/.test(token)) {
          next = token;
        } else if (token === token.toUpperCase() && token.length > 1) {
          next = lower[0].toUpperCase() + lower.slice(1);
        } else {
          next = token[0].toUpperCase() + token.slice(1);
        }
      }
      // An opening quote before the word should not stop sentence casing.
      sentenceStart = false;
      return next;
    });

    text = finishTerminalPunctuation(text);
    return { text, changed: text !== original, needsAi };
  };
}
