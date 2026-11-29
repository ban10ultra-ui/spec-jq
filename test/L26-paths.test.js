// L26-paths: path expressions, the builtins path(f), getpath(p), paths and paths(f), and path mode for `.`, `|`,
// `,`, access, slices, iteration, calls, `as` and def. Every expectation here was checked against jq-1.8.2.
// (Bare literals in path mode are not cased: DESIGN.md "Where a JavaScript clone parts from jq-1.8.2" documents
// that `1 | path(1)` gives `[]` here where jq raises; the cases never look there.)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';
import { Env } from '../src/core/env.js';
import { getPath, pathsOf } from '../src/eval/paths.js';

const run = (filter, input) => JSON.parse(JSON.stringify([...jq(filter, input)]));
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('path of identity, fields and nesting', () => {
  assert.deepEqual(run('path(.)', 1), [[]]);
  assert.deepEqual(run('path(.)', { a: 1 }), [[]]);
  assert.deepEqual(run('path(.a)', { a: 1 }), [['a']]);
  assert.deepEqual(run('path(.a.b)', { a: { b: 2 } }), [['a', 'b']]);
  assert.deepEqual(run('path(.a | .b)', { a: { b: 1 } }), [['a', 'b']]);
  assert.deepEqual(run('path(.a | .)', { a: 1 }), [['a']]);
  assert.deepEqual(run('path(.a | .a)', { a: { a: 1 } }), [['a', 'a']]);
  assert.deepEqual(run('path(.["a"])', { a: 1 }), [['a']]);
  assert.deepEqual(run('path(.a["b"])', { a: { b: 2 } }), [['a', 'b']]);
});

test('path of indices, slices and iteration', () => {
  assert.deepEqual(run('path(.[0])', [10, 20]), [[0]]);
  assert.deepEqual(run('path(.[5])', [1, 2, 3]), [[5]]);
  assert.deepEqual(run('path(.a[0])', { a: [10, 20] }), [['a', 0]]);
  assert.deepEqual(run('path(.a[0][1])', { a: [[1, 2], [3, 4]] }), [['a', 0, 1]]);
  assert.deepEqual(run('path(.[1:3])', [0, 1, 2, 3, 4]), [[{ start: 1, end: 3 }]]);
  assert.deepEqual(run('path(.[:2])', [0, 1, 2, 3, 4]), [[{ start: null, end: 2 }]]);
  assert.deepEqual(run('path(.[1:])', [0, 1, 2, 3, 4]), [[{ start: 1, end: null }]]);
  assert.deepEqual(run('path(.[-1:])', [1, 2, 3]), [[{ start: -1, end: null }]]);
  assert.deepEqual(run('path(.[0.5:2])', [1, 2, 3]), [[{ start: 0.5, end: 2 }]]);
  assert.deepEqual(run('path(.s[1:3])', { s: 'hello' }), [['s', { start: 1, end: 3 }]]);
  assert.deepEqual(run('path(.[1:2])', null), [[{ start: 1, end: 2 }]]);
  assert.deepEqual(run('path(.[(0,1):(2,3)])', [0, 1, 2, 3, 4]), [
    [{ start: 0, end: 2 }], [{ start: 0, end: 3 }], [{ start: 1, end: 2 }], [{ start: 1, end: 3 }],
  ]);
  assert.deepEqual(run('path(.a[(0,1)])', { a: [10, 20] }), [['a', 0], ['a', 1]]);
  assert.deepEqual(run('path(.a[[1,2]])', { a: [1, 2, 1, 2] }), [['a', [1, 2]]]);
  assert.deepEqual(run('path(.[])', [1, 2]), [[0], [1]]);
  assert.deepEqual(run('path(.[] | .)', [1, 2]), [[0], [1]]);
  assert.deepEqual(run('path(.[] | .a)', [{ a: 1 }, { b: 2 }]), [[0, 'a'], [1, 'a']]);
  assert.deepEqual(run('path(.a[0:2][1])', { a: [10, 20, 30] }), [['a', { start: 0, end: 2 }, 1]]);
});

test('path of commas and pipes', () => {
  assert.deepEqual(run('path(.a, .b)', { a: 1, b: 2 }), [['a'], ['b']]);
  assert.deepEqual(run('path(.a, .b | .c)', { a: { c: 1 }, b: { c: 2 } }), [['a', 'c'], ['b', 'c']]);
  assert.deepEqual(run('path((.a, .b) | .c)', { a: { c: 1 }, b: { c: 2 } }), [['a', 'c'], ['b', 'c']]);
  assert.deepEqual(run('path(.a | (.b, .c))', { a: { b: 1, c: 2 } }), [['a', 'b'], ['a', 'c']]);
  assert.deepEqual(run('path(.a | .[] | .b)', { a: [{ b: 1 }, { b: 2 }] }), [['a', 0, 'b'], ['a', 1, 'b']]);
});

test('optional access drops only its own error', () => {
  assert.deepEqual(run('path(.a?)', { a: 1 }), [['a']]);
  assert.deepEqual(run('path(.a?)', null), [['a']]);
  assert.deepEqual(run('path(.a?)', 1), []);
  assert.deepEqual(run('path(.a[]?)', { a: 1 }), []);
  assert.deepEqual(run('path(.a[0]?)', { a: 1 }), []);
  assert.deepEqual(run('path(.a | .b?)', { a: null }), [['a', 'b']]);
  assert.deepEqual(run('path(.a.b?)', { a: 1 }), []);
  assert.deepEqual(run('path(.a | .a?)', { a: 1 }), []);
  assert.deepEqual(run('path(.[]?)', 1), []);
  fails('path(1 | .a?)', null, 'Invalid path expression near attempt to access element "a" of 1');
  fails('path((1,2) | .[]?)', null, 'Invalid path expression near attempt to iterate through 1');
  fails('path((1,2) | .[0:1]?)', null, 'Invalid path expression near attempt to access element {"start":0,"end":1} of 1');
});

test('a non-path raises jq’s invalid-path errors', () => {
  fails('path((1,2) | .a)', null, 'Invalid path expression near attempt to access element "a" of 1');
  fails('path((1,2) | .[])', null, 'Invalid path expression near attempt to iterate through 1');
  fails('path((1,2) | .[0:1])', null, 'Invalid path expression near attempt to access element {"start":0,"end":1} of 1');
  fails('path(.a | getpath(["b"]))', { a: 1 }, 'Cannot index number with string ("b")');
  fails('path(.a | .[0])', { a: 1 }, 'Cannot index number with number (0)');
  fails('path(.a.b)', { a: 1 }, 'Cannot index number with string ("b")');
  fails('path(.[0])', { a: 1 }, 'Cannot index object with number (0)');
  fails('path(.a)', 1, 'Cannot index number with string ("a")');
  fails('path(.a[.b])', { a: { b: 2 } }, 'Cannot index object with null (null)');
  fails('path(.["a":"b"])', { a: 1 }, 'Cannot index object with object ({"start":"a","end":"b"})');
  fails('path(.[] | .[0:1])', [1, 2, 3], 'Cannot index number with object ({"start":0,"end":1})');
  fails('path(.a[])', { a: 1 }, 'Cannot iterate over number (1)');
  fails('path(.[])', null, 'Cannot iterate over null (null)');
  fails('path(path(.a))', { a: 1 }, 'Invalid path expression with result ["a"]');
  fails('path(not)', true, 'Invalid path expression with result false');
  fails('path((.a + 1) | getpath([]))', { a: 1 }, 'Invalid path expression with result 2');
  fails('path("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")', null,
    'Invalid path expression with result "aaaaaaaaaaaaaaaaaaaaaaaa..."');
  fails('path(.a | . + "cccccccccccccccccccccccccccccc")', { a: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' },
    'Invalid path expression with result "bbbbbbbbbbbbbbbbbbbbbbbb..."');
});

test('path yields the paths before a non-path raises', () => {
  assert.throws(() => run('path(.a, 1)', { a: 1 }), (e) => e.name === 'JqError'
    && e.value === 'Invalid path expression with result 1');
  assert.deepEqual(run('try path(.a, 1) catch .', { a: 1 }),
    [['a'], 'Invalid path expression with result 1']);
  fails('[path(.a, .b, 1)]', { a: 1, b: 2 }, 'Invalid path expression with result 1');
  assert.deepEqual(run('try [path(.a, .b)] catch .', { a: 1, b: 2 }), [[['a'], ['b']]]);
});

test('the key runs before the path check', () => {
  fails('path((1,2) | .[1/0])', null, 'number (1) and number (0) cannot be divided because the divisor is zero');
});

test('path through def, calls and as', () => {
  assert.deepEqual(run('path(def f: .a; f)', { a: { b: 1 } }), [['a']]);
  assert.deepEqual(run('path(def f: .a; f | .b)', { a: { b: 1 } }), [['a', 'b']]);
  fails('path(def f($x): .a | $x; f(.b))', { a: 1 }, 'Invalid path expression with result null');
  assert.deepEqual(run('path(def f(g): g | .a; f(.))', { a: 1 }), [['a']]);
  assert.deepEqual(run('path(def f(g): .a | g; f(.b))', { a: { b: 1 } }), [['a', 'b']]);
  assert.deepEqual(run('path(.a as $x | .b)', { a: { b: 1 } }), [['b']]);
  assert.deepEqual(run('path(. as $x | $x)', { a: 1 }), [[]]);
  assert.deepEqual(run('path(.a | . as $x | $x)', { a: 1 }), [['a']]);
  assert.deepEqual(run('path(.a | .b | .)', { a: { b: 1 } }), [['a', 'b']]);
  fails('path(.a as $x | $x)', { a: 1 }, 'Invalid path expression with result 1');
  fails('path(.[] as $x | $x)', [1, 2], 'Invalid path expression with result 1');
  fails('path(. as $x | .a | $x)', { a: 1 }, 'Invalid path expression with result {"a":1}');
  assert.deepEqual(run('path(.a as $x | .a | $x)', { a: 1 }), [['a']]);
  assert.deepEqual(run('path(.k as $p | getpath([$p]))', { k: 'a', a: 1 }), [['a']]);
  assert.deepEqual(run('path(.a | .b as $x | .c)', { a: { b: 1, c: 2 } }), [['a', 'c']]);
  fails('path(.a | .b as $x | $x)', { a: { b: 1 } }, 'Invalid path expression with result 1');
});

test('getpath in value mode', () => {
  assert.deepEqual(run('getpath(["a"])', { a: 1 }), [1]);
  assert.deepEqual(run('getpath(["a","b"])', { a: { b: 2 } }), [2]);
  assert.deepEqual(run('getpath([])', { a: 1 }), [{ a: 1 }]);
  assert.deepEqual(run('getpath([-1])', [1, 2, 3]), [3]);
  assert.deepEqual(run('getpath([5])', [1, 2]), [null]);
  assert.deepEqual(run('getpath(["a","b"])', { a: null }), [null]);
  assert.deepEqual(run('getpath([{"start":1,"end":3}])', [0, 1, 2, 3, 4]), [[1, 2]]);
  assert.deepEqual(run('getpath(["a", [1,2]])', { a: [1, 2, 1, 2] }), [[0, 2]]);
  assert.deepEqual(run('getpath(["a", {"start":0,"end":2}, 0])', { a: [[1, 2], [3, 4]] }), [[1, 2]]);
  assert.deepEqual(run('getpath(["a", .k])', { a: [10, 20], k: 1 }), [20]);
  assert.deepEqual(run('getpath((["a"],["b"]))', { a: 1, b: 2 }), [1, 2]);
  assert.deepEqual(run('getpath(["a"]) | .b', { a: { b: 2 } }), [2]);
  fails('getpath(["a"])', 1, 'Cannot index number with string ("a")');
  fails('getpath(["a","b"])', { a: 1 }, 'Cannot index number with string ("b")');
  fails('getpath([0])', { a: 1 }, 'Cannot index object with number (0)');
  fails('getpath(["a", 0])', { a: 1 }, 'Cannot index number with number (0)');
  fails('getpath([true])', { a: 1 }, 'Cannot index object with boolean (true)');
  fails('getpath(1)', 1, 'Path must be specified as an array');
  fails('getpath("a")', { a: 1 }, 'Path must be specified as an array');
});

test('getpath in path mode', () => {
  assert.deepEqual(run('path(getpath(["a"]))', { a: 1 }), [['a']]);
  assert.deepEqual(run('path(getpath(["a","b"]))', { a: { b: 2 } }), [['a', 'b']]);
  assert.deepEqual(run('path(.a | getpath([]))', { a: 1 }), [['a']]);
  assert.deepEqual(run('path(.a | getpath(["b"]) | .)', { a: { b: 1 } }), [['a', 'b']]);
  assert.deepEqual(run('path(getpath((["a"], ["b"])))', { a: 1, b: 2 }), [['a'], ['b']]);
  assert.deepEqual(run('path(.a | getpath([{"start":0,"end":1}]))', { a: [1, 2, 3] }),
    [['a', { start: 0, end: 1 }]]);
  assert.deepEqual(run('path(getpath(["a", {"start":0,"end":2}]))', { a: [1, 2, 3] }),
    [['a', { start: 0, end: 2 }]]);
  assert.deepEqual(run('path(getpath(["a", .k]))', { a: [10, 20], k: 1 }), [['a', 1]]);
  fails('path(getpath(["a"]))', 1, 'Cannot index number with string ("a")');
  fails('path(.a | getpath(["b"]))', { a: 1 }, 'Cannot index number with string ("b")');
});

test('paths lists every non-root path, depth-first', () => {
  assert.deepEqual(run('paths', { a: 1 }), [['a']]);
  assert.deepEqual(run('paths', 1), []);
  assert.deepEqual(run('paths', {}), []);
  assert.deepEqual(run('paths', []), []);
  assert.deepEqual(run('paths', [null]), [[0]]);
  assert.deepEqual(run('paths', { a: null }), [['a']]);
  assert.deepEqual(run('paths', { a: { b: 2 }, c: [3] }), [['a'], ['a', 'b'], ['c'], ['c', 0]]);
  assert.deepEqual(run('paths', { a: [null, { b: 1 }] }), [['a'], ['a', 0], ['a', 1], ['a', 1, 'b']]);
  assert.deepEqual(run('path(.a | paths)', { a: 1 }), []);
  fails('path(paths)', { a: 1 }, 'Invalid path expression with result ["a"]');
  fails('path(paths(. == 1))', { a: 1 }, 'Invalid path expression with result ["a"]');
});

test('paths(f) yields a path once per truthy output, root excluded', () => {
  assert.deepEqual(run('paths(.)', { a: 1 }), [['a']]);
  assert.deepEqual(run('paths(.)', 1), []);
  assert.deepEqual(run('paths(true)', { a: 1 }), [['a']]);
  assert.deepEqual(run('paths(false)', { a: 1 }), []);
  assert.deepEqual(run('paths(empty)', { a: 1 }), []);
  assert.deepEqual(run('paths(1)', { a: 1 }), [['a']]);
  assert.deepEqual(run('paths(. == 1)', { a: 1 }), [['a']]);
  assert.deepEqual(run('paths((., .))', { a: 1 }), [['a'], ['a']]);
  assert.deepEqual(run('paths(. > 1)', { a: [1, 2] }), [['a'], ['a', 1]]);
  assert.deepEqual(run('paths(. == null)', { a: null, b: 1 }), [['a']]);
  assert.deepEqual(run('paths(length > 1)', { a: [1, 2], b: 1 }), [['a'], ['a', 1]]);
  fails('paths(.b.c)', { a: 1 }, 'Cannot index number with string ("b")');
  // paths/1 yields ["a"] and then the filter errors on 1, so the run throws.
  assert.throws(() => run('paths(.b == 1)', { a: { b: 1 } }), (e) => e.name === 'JqError');
});

test('the exported helpers', () => {
  assert.equal(getPath({ a: { b: 2 } }, ['a', 'b']), 2);
  assert.equal(getPath([1, 2, 3], [-1]), 3);
  assert.throws(() => getPath(1, 1), (e) => e.name === 'JqError' && e.value === 'Path must be specified as an array');
  assert.deepEqual([...pathsOf({ kind: 'Identity' }, { a: 1 }, Env.empty())], [[]]);
});
