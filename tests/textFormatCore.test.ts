import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createLocalFormatter } from "../src/lib/textFormatCore.ts";

const words = readFileSync(new URL("../src/lib/english-words.txt", import.meta.url), "utf8")
  .split(/\r?\n/)
  .filter(Boolean);
const format = createLocalFormatter(new Map(words.map((word, index) => [word, index + 1])));

test("repairs the reported fused example", () => {
  assert.deepEqual(format("i am astudent"), {
    text: "I am a student.",
    changed: true,
    needsAi: false,
  });
});

test("splits longer fused runs without calling AI", () => {
  assert.equal(format("iamastudent").text, "I am a student.");
  assert.equal(format("iloveyou").text, "I love you.");
  assert.equal(format("theteacher").text, "The teacher.");
});

test("fixes contractions, spacing and terminal punctuation", () => {
  assert.equal(format("  i dont  know ,whats next ").text, "I don't know, what's next.");
  assert.equal(format("hello ,world!how are you").text, "Hello, world! How are you.");
  assert.equal(format("i'm fine").text, "I'm fine.");
});

test("capitalizes days, months and languages", () => {
  assert.equal(format("we meet on monday in english class").text, "We meet on Monday in English class.");
});

test("leaves clean text unchanged", () => {
  const clean = "Good morning, everyone. Welcome to the school sports centre.";
  assert.deepEqual(format(clean), { text: clean, changed: false, needsAi: false });
});

test("flags unknown lowercase words for the optional AI fallback", () => {
  const result = format("this is a stuentt");
  assert.equal(result.needsAi, true);
  assert.equal(result.text, "This is a stuentt.");
});

test("does not flag acronyms or mixed-case names", () => {
  const result = format("BVVD and SoundPage work in Room 203");
  assert.equal(result.needsAi, false);
  assert.match(result.text, /BVVD/);
  assert.match(result.text, /SoundPage/);
});
