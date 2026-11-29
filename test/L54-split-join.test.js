// L54-split-join: split(s) on a plain string separator and join(s), over every input type, and jq's
// messages for a non-string split argument, a non-iterable join input, and a non-string separator or
// an array/object element in join.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('splits on a plain string separator, non-overlapping left to right', () => {
  assert.deepEqual(run('split(",")', 'a,b,c'), [['a', 'b', 'c']]);
  assert.deepEqual(run('split(",")', 'a,b,'), [['a', 'b', '']]);
  assert.deepEqual(run('split(",")', ',a,b'), [['', 'a', 'b']]);
  assert.deepEqual(run('split(",")', ','), [['', '']]);
  assert.deepEqual(run('split("x")', 'abc'), [['abc']]);
  assert.deepEqual(run('split("--")', 'a--b--c'), [['a', 'b', 'c']]);
  assert.deepEqual(run('split("aa")', 'aaa'), [['', 'a']]);
  assert.deepEqual(run('split("aa")', 'aaaa'), [['', '', '']]);
  assert.deepEqual(run('split("ab")', 'abab'), [['', '', '']]);
  assert.deepEqual(run('split("bc")', 'abcabc'), [['a', 'a', '']]);
  assert.deepEqual(run('split("a")', 'a'), [['', '']]);
  assert.deepEqual(run('split("aa")', 'a'), [['a']]);
  assert.deepEqual(run('split("abcd")', 'abc'), [['abc']]);
  assert.deepEqual(run('split(".")', 'a.b.c'), [['a', 'b', 'c']]);
  assert.deepEqual(run('split("*")', 'a*b*c'), [['a', 'b', 'c']]);
  assert.deepEqual(run('split("🎉")', 'a🎉b🎉c'), [['a', 'b', 'c']]);
  assert.deepEqual(run('split("\n")', 'a\nb'), [['a', 'b']]);
});

test('an empty input splits to [], an empty separator splits into code points', () => {
  assert.deepEqual(run('split(",")', ''), [[]]);
  assert.deepEqual(run('split("")', ''), [[]]);
  assert.deepEqual(run('split("")', 'abc'), [[ 'a', 'b', 'c' ]]);
  assert.deepEqual(run('split("")', 'héllo🎉world'), [['h', 'é', 'l', 'l', 'o', '🎉', 'w', 'o', 'r', 'l', 'd']]);
  assert.deepEqual(run('split("")', '😀😃'), [['😀', '😃']]);
});

test('errors when either split argument is not a string', () => {
  fails('split(",")', 1, 'split input and separator must be strings');
  fails('split(",")', null, 'split input and separator must be strings');
  fails('split(",")', [1, 2], 'split input and separator must be strings');
  fails('split(",")', { a: 1 }, 'split input and separator must be strings');
  fails('split(",")', true, 'split input and separator must be strings');
  fails('split(1)', 'a,b', 'split input and separator must be strings');
  fails('split(null)', 'a,b', 'split input and separator must be strings');
  fails('split(["x"])', 'a,b', 'split input and separator must be strings');
  assert.deepEqual(run('try split(",") catch .', 1), ['split input and separator must be strings']);
});

test('joins strings, numbers, booleans and nulls, and round-trips through split', () => {
  assert.deepEqual(run('join(",")', ['a', 'b', 'c']), ['a,b,c']);
  assert.deepEqual(run('join(",")', []), ['']);
  assert.deepEqual(run('join(",")', ['a']), ['a']);
  assert.deepEqual(run('join(",")', ['']), ['']);
  assert.deepEqual(run('join(",")', ['', '']), [',']);
  assert.deepEqual(run('join(",")', [1, 2, 3]), ['1,2,3']);
  assert.deepEqual(run('join(",")', [true, false]), ['true,false']);
  assert.deepEqual(run('join(",")', [1.5, -0, 0.1]), ['1.5,-0,0.1']);
  assert.deepEqual(run('join(",")', [null]), ['']);
  assert.deepEqual(run('join(",")', [null, null]), [',']);
  assert.deepEqual(run('join(",")', ['a', null, 'b']), ['a,,b']);
  assert.deepEqual(run('join("-")', ['a', 1, true, null]), ['a-1-true-']);
  assert.deepEqual(run('join("")', ['a', 'b']), ['ab']);
  assert.deepEqual(run('join(null)', ['a', 'b']), ['ab']);
  assert.deepEqual(run('join(",")', { a: 1, b: 2 }), ['1,2']);
  assert.deepEqual(run('join("-")', { a: 'x', b: 'y' }), ['x-y']);
  assert.deepEqual(run('split(",") | join(";")', 'a,b'), ['a;b']);
  assert.deepEqual(run('split("🎉") | join("-")', 'a🎉b'), ['a-b']);
});

test('join errors on a non-iterable input, a non-string separator, and an array or object element', () => {
  fails('join(",")', 'abc', 'Cannot iterate over string ("abc")');
  fails('join(",")', 1, 'Cannot iterate over number (1)');
  fails('join(",")', null, 'Cannot iterate over null (null)');
  fails('join(",")', true, 'Cannot iterate over boolean (true)');
  fails('join(1)', ['a', 'b'], 'string ("a") and number (1) cannot be added');
  fails('join(1.5)', ['a', 'b'], 'string ("a") and number (1.5) cannot be added');
  fails('join(true)', ['a', 'b'], 'string ("a") and boolean (true) cannot be added');
  fails('join([1])', ['a', 'b'], 'string ("a") and array ([1]) cannot be added');
  fails('join({"x":1})', ['a', 'b'], 'string ("a") and object ({"x":1}) cannot be added');
  fails('join(",")', ['a', [1]], 'string ("a,") and array ([1]) cannot be added');
  fails('join(",")', ['a', { b: 1 }], 'string ("a,") and object ({"b":1}) cannot be added');
  fails('join(",")', [[1], [2]], 'string ("") and array ([1]) cannot be added');
  fails('join(",")', [[1, 2]], 'string ("") and array ([1,2]) cannot be added');
  fails('join(",")', { a: [1] }, 'string ("") and array ([1]) cannot be added');
  assert.deepEqual(run('try join(",") catch .', ['a', [1]]), ['string ("a,") and array ([1]) cannot be added']);
});
