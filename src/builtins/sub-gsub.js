// L73-sub-gsub: the builtins sub and gsub with two and three arguments, named captures bound as the replacement's
// input, a replacement that yields a stream. Its row is in DESIGN.md "Leaves". This is jq's own definition
// (builtin.jq's sub) transliterated: for each match, the gap before it and each output of the replacement, run on
// the object of the match's named captures, are appended by `+` to the result of that output's index; a match with
// no output for an index leaves that result untouched but still moves the cursor past the match; with no result at
// all the input is returned unchanged. The matches come from L70's `matches`, so flags and the longest match behave
// as test and match do. One limit is inherited with it: jq advances past an empty match by one UTF-8 byte, so on a
// string with a multi-byte character an empty-matching pattern finds a match at every byte (gsub(""; "-") on "🎉a"
// is "-🎉----a-"), while `matches` advances by one code point ("-🎉-a-"). A pattern that cannot match empty, and
// every pattern on an ASCII input, is exact.

import { evaluate } from '../core/eval.js';
import { add } from '../eval/additive.js';
import { defineBuiltin } from '../core/registry.js';
import { newObject } from '../core/value.js';
import { matches } from './regex.js';

/** The object of a match's named captures: each named group in order, a later one replacing an earlier one. */
function capturesObject(match) {
  const captures = newObject();
  for (const cap of match.captures) {
    if (cap.name !== null && cap.name !== undefined) captures[cap.name] = cap.string;
  }
  return captures;
}

/**
 * One (regex, flags) pair's substitution, jq's sub def: the matches of `matches`, the gaps and the replacement's
 * outputs joined by `+` into one result per output index, the input unchanged when there is no result at all.
 */
function* substitute(input, regex, flags, replArg) {
  const found = matches(input, regex, flags, false);
  if (found.length === 0) {
    yield input;
    return;
  }
  const chars = Array.from(input);
  const results = [];
  let previous = 0;
  for (const match of found) {
    const gap = chars.slice(previous, match.offset).join('');
    const inserts = [...evaluate(replArg.node, capturesObject(match), replArg.env)];
    for (let ix = 0; ix < inserts.length; ix += 1) {
      const piece = add(gap, inserts[ix]);
      results[ix] = add(results[ix] ?? null, piece);
    }
    previous = match.offset + match.length;
  }
  if (results.length === 0) {
    yield input;
    return;
  }
  const tail = chars.slice(previous).join('');
  for (const result of results) yield add(result, tail);
}

function* subTwoGen(input, [reArg, replArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    yield* substitute(input, re, null, replArg);
  }
}

function* subThreeGen(input, [reArg, replArg, flArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    for (const fl of evaluate(flArg.node, input, flArg.env)) {
      yield* substitute(input, re, fl, replArg);
    }
  }
}

function* gsubTwoGen(input, [reArg, replArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    yield* substitute(input, re, 'g', replArg);
  }
}

function* gsubThreeGen(input, [reArg, replArg, flArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    for (const fl of evaluate(flArg.node, input, flArg.env)) {
      yield* substitute(input, re, add(fl, 'g'), replArg);
    }
  }
}

defineBuiltin({ name: 'sub', arity: 2, gen: subTwoGen });
defineBuiltin({ name: 'sub', arity: 3, gen: subThreeGen });
defineBuiltin({ name: 'gsub', arity: 2, gen: gsubTwoGen });
defineBuiltin({ name: 'gsub', arity: 3, gen: gsubThreeGen });
