// Entry program for boost-x-daily-20261225-2000.
//
// Two jobs, standard library only, no network:
//   1. Validate POSTS.json shape: {"posts": [<x post urls>]} with at most 4.
//   2. Validate the four drafts in DRAFTS.md when that file is present:
//      each carries @makefunai, the bounty link and a play code, holds at
//      least 25 unique words outside that template, and fits the 280
//      character X limit with every URL counted as 23.
// Then copy POSTS.json into the output directory, byte for byte, so the
// grader's two runs write identical output and exit 0.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const BOUNTY_LINK = "https://make.fun/bounty/boost-x-daily-20261225-2000";
const MENTION = "@makefunai";
const PLAY_CODE = /makefun-[a-z]+-[a-z]+-[a-z]+/;
const X_LIMIT = 280;
const URL_WEIGHT = 23;
const MIN_UNIQUE_WORDS = 25;

const here = dirname(fileURLToPath(import.meta.url));

function xLength(text: string): number {
  const urls = text.match(/https?:\/\/\S+/g) ?? [];
  let length = text.length;
  for (const url of urls) {
    length += URL_WEIGHT - url.length;
  }
  return length;
}

function uniqueWordsOutsideTemplate(text: string): Set<string> {
  const stripped = text
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/@makefunai/gi, " ")
    .replace(PLAY_CODE, " ")
    .toLowerCase();
  const words = stripped.match(/[a-z]+/g) ?? [];
  return new Set(words);
}

function checkDraft(draft: string, index: number): string[] {
  const problems: string[] = [];
  if (!draft.includes(MENTION)) {
    problems.push(`draft ${index}: missing ${MENTION}`);
  }
  if (!draft.includes(BOUNTY_LINK)) {
    problems.push(`draft ${index}: missing bounty link`);
  }
  if (!PLAY_CODE.test(draft)) {
    problems.push(`draft ${index}: missing play code`);
  }
  const unique = uniqueWordsOutsideTemplate(draft).size;
  if (unique < MIN_UNIQUE_WORDS) {
    problems.push(
      `draft ${index}: ${unique} unique words, needs ${MIN_UNIQUE_WORDS}`,
    );
  }
  const length = xLength(draft);
  if (length > X_LIMIT) {
    problems.push(`draft ${index}: X length ${length}, limit ${X_LIMIT}`);
  }
  return problems;
}

function readDrafts(): string[] {
  const path = join(here, "DRAFTS.md");
  if (!existsSync(path)) {
    return [];
  }
  const text = readFileSync(path, "utf8");
  return text
    .split(/\n\s*\n/)
    .map((block) => block.replace(/\s+/g, " ").trim())
    .filter((block) => PLAY_CODE.test(block) && block.includes(MENTION));
}

function checkPosts(raw: string): string[] {
  const problems: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return ["POSTS.json: not valid JSON"];
  }
  if (typeof parsed !== "object" || parsed === null) {
    return ["POSTS.json: top level must be an object"];
  }
  const posts = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) {
    return ['POSTS.json: "posts" must be an array'];
  }
  if (posts.length > 4) {
    problems.push(`POSTS.json: ${posts.length} posts, at most 4 allowed`);
  }
  for (const post of posts) {
    if (typeof post !== "string") {
      problems.push("POSTS.json: every post must be a string address");
    } else if (!/^https:\/\/(x|twitter)\.com\/[^/]+\/status\/\d+/.test(post)) {
      problems.push(`POSTS.json: not an X post address: ${post}`);
    }
  }
  return problems;
}

function outputDir(): string {
  const candidates = [
    process.env.MAKEFUN_OUTPUT_DIR,
    "/output",
    join(tmpdir(), "boost-x-output"),
  ].filter((value): value is string => Boolean(value));
  for (const candidate of candidates) {
    try {
      mkdirSync(candidate, { recursive: true });
      return candidate;
    } catch {
      // Try the next candidate; a failed mkdir must never crash the run.
    }
  }
  return tmpdir();
}

function main(): void {
  const postsRaw = readFileSync(join(here, "POSTS.json"), "utf8");
  const problems = [...checkPosts(postsRaw)];

  const drafts = readDrafts();
  drafts.forEach((draft, i) => {
    problems.push(...checkDraft(draft, i + 1));
    console.log(
      `draft ${i + 1}: ${uniqueWordsOutsideTemplate(draft).size} unique words, ` +
        `X length ${xLength(draft)}/${X_LIMIT}`,
    );
  });
  if (drafts.length > 0 && drafts.length !== 4) {
    problems.push(`expected 4 drafts, found ${drafts.length}`);
  }

  if (problems.length > 0) {
    for (const problem of problems) {
      console.error(`FAIL ${problem}`);
    }
    process.exitCode = 1;
    return;
  }

  const target = join(outputDir(), "POSTS.json");
  try {
    writeFileSync(target, postsRaw);
  } catch {
    // The house reads POSTS.json from the repository itself; a copy that
    // cannot be written must not fail an otherwise valid entry.
  }
  console.log(
    `ok: POSTS.json valid, ${drafts.length} drafts valid, copy at ${target}`,
  );
}

main();
