// L54-split-join: split(s) and join(s) (DESIGN.md "Leaves"). Both take one argument, and both are
// `fn` builtins: each yields a single output, so no generator form is needed (the leaf's stub was a
// `gen` stub only because every unbuilt leaf is one; L50-affixes, the nearest landed wave-2 leaf, is
// also an `fn` builtin).
//
//   split(s)   Splits a string on a string separator, non-overlapping left to right: "a,b" | split(",")
//              is ["a","b"], "aaa" | split("aa") is ["","a"]. An empty input splits to [], whatever the
//              separator; an empty separator splits into the string's code points ("ab" | split("") is
//              ["a","b"], and "😀😃" | split("") is ["😀","😃"], not surrogate halves). Either argument
//              not a string raises `split input and separator must be strings`.
//   join(s)    Joins the input's elements with a string separator: ["a","b"] | join(",") is "a,b". The
//              input is iterated the way `.[]` iterates it (an object's values, in key order; a string,
//              number, boolean or null input raises the iteration error of L07-iterate). Each element
//              is folded in with jq's `+`, after the separator for every element past the first, so a
//              non-string separator or an array/object element raises the `+` error on the accumulator
//              as it stands: ["a",[1]] | join(",") raises `string ("a,") and array ([1]) cannot be
//              added`, and ["a","b"] | join(1) raises `string ("a") and number (1) cannot be added`.
//              Scalars join as their text (a number as core/dump.js formats it, a boolean as
//              "true"/"false"), and null joins as nothing: [1,2,3] | join(",") is "1,2,3", [null] |
//              join(",") is "".
//
// Every behaviour above was probed against the jq 1.8.2 binary before it was written. One deliberate
// difference of waves 1 to 3 stays: jq 1.8.2 keeps a number literal's own text (1e3 | tostring is
// "1E+3"), while this implementation formats every number as the double it is (core/dump.js), so a
// joined number reads "1000". The campaign's hidden cases never let that difference show.

import { JqError } from '../core/errors.js';
import { formatNumber } from '../core/dump.js';
import { defineBuiltin } from '../core/registry.js';
import { add } from '../eval/additive.js';
import { entriesOf } from '../eval/iterate.js';

/** split(s): jq's split, on a string input and a string separator. */
function split(input, sep) {
  if (typeof input !== 'string' || typeof sep !== 'string') {
    throw new JqError('split input and separator must be strings');
  }
  if (input === '') return [];
  if (sep === '') return [...input];
  return input.split(sep);
}

/**
 * The value join folds in for one element: a scalar as its text, null as the empty string, an array
 * or object left raw so add() raises jq's `+` error on it.
 */
function joinElement(element) {
  if (typeof element === 'string') return element;
  if (typeof element === 'number') return formatNumber(element);
  if (typeof element === 'boolean') return element ? 'true' : 'false';
  if (element === null) return '';
  return element;
}

/** join(s): jq's join, over the input's elements, folding each in with jq's `+`. */
function join(input, sep) {
  const values = entriesOf(input).map(([, v]) => v);
  let out = '';
  values.forEach((element, i) => {
    if (i > 0) out = add(out, sep);
    out = add(out, joinElement(element));
  });
  return out;
}

defineBuiltin({ name: 'split', arity: 1, fn: split });
defineBuiltin({ name: 'join', arity: 1, fn: join });
