// L73-sub-gsub: sub and gsub with two and three arguments, named captures bound as the replacement's input, a
// replacement that yields a stream. Every expected value is what jq-1.8.2 answers.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const gives = (filter, input, ...outputs) => assert.deepEqual(run(filter, input), outputs);
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('sub replaces the first match, gsub every match', () => {
  gives('sub("b"; "X")', 'abc', 'aXc');
  gives('sub("z"; "X")', 'abc', 'abc');
  gives('sub("a"; "X")', 'aaa', 'Xaa');
  gives('gsub("a"; "X")', 'aaa', 'XXX');
  gives('sub("a"; "X"; "g")', 'aaa', 'XXX');
  gives('gsub("a"; "X"; "g")', 'aaa', 'XXX');
  gives('sub("a"; "")', 'banana', 'bnana');
  gives('gsub("a"; "")', 'banana', 'bnn');
  gives('sub("a+"; "X")', 'baab', 'bXb');
  gives('gsub("a+"; "X")', 'baab', 'bXb');
  gives('sub("^a"; "X")', 'aa', 'Xa');
  gives('sub("a$"; "X")', 'aa', 'aX');
  gives('sub("."; "X")', '', '');
  gives('gsub("a"; "X")', '', '');
});

test('empty matches insert between characters', () => {
  gives('sub(""; "-")', 'abc', '-abc');
  gives('gsub(""; "-")', 'abc', '-a-b-c-');
  gives('gsub("x*"; "-")', 'abc', '-a-b-c-');
  gives('gsub("a*"; "-")', 'baab', '-b--b-');
  gives('gsub("a*"; "-"; "n")', 'baab', 'b-b');
  gives('sub("a"; "b"; "n")', 'aaa', 'baa');
  gives('gsub(""; "-"; "n")', 'abc', 'abc');
  gives('gsub("a??"; "X")', 'aaa', 'XaXaXaX');
  gives('sub("a??"; "X")', 'aaa', 'Xaaa');
});

test('a replacement stream gives one result per output, zipped by index', () => {
  gives('sub("a"; ("x","y"))', 'aaa', 'xaa', 'yaa');
  gives('gsub("a"; ("x","y"))', 'aaa', 'xxx', 'yyy');
  gives('gsub("a"; ("x", "y", "z"))', 'aa', 'xx', 'yy', 'zz');
  gives('gsub("(?<d>[0-9])"; (.d, "X"))', 'a1b2', 'a1b2', 'aXbX');
  gives('gsub("(?<d>[0-9])"; if .d == "1" then "X" else ("Y", "Z") end)', 'a1b2', 'aXbY', 'bZ');
  gives('gsub("(?<d>[0-9])"; if .d == "1" then ("X", "W") else "Y" end)', 'a1b2', 'aXbY', 'aW');
  gives('gsub("(?<d>[0-9])"; if .d == "2" then empty else "X" end)', 'a1b2', 'aX');
  gives('[sub("a"; ("x","y"))]', 'aaa', ['xaa', 'yaa']);
});

test('a replacement with no output gives the input unchanged', () => {
  gives('sub("a"; empty)', 'aaa', 'aaa');
  gives('gsub("a"; empty)', 'aaa', 'aaa');
  gives('sub("z"; ("x","y"))', 'a', 'a');
  gives('sub("z"; error("boom"))', 'a', 'a');
});

test('named captures are the replacement input object', () => {
  gives('sub("(?<x>a)(?<y>b)"; "\\(.y)\\(.x)")', 'ab', 'ba');
  gives('sub("(?<x>a)b"; "\\(.x)")', 'ab', 'a');
  gives('sub("(?<n>[0-9]+)"; "\\(.n)0")', 'a12b', 'a120b');
  gives('gsub("(?<n>[0-9]+)"; "\\(.n)0")', 'a12b34', 'a120b340');
  gives('gsub("(?<d>[0-9])"; (.d | tonumber + 1 | tostring))', 'a1b2', 'a2b3');
  gives('gsub("(?<w>\\\\w+)"; .w | ascii_upcase)', 'hello world', 'HELLO WORLD');
  gives('sub("(?<x>a)?b"; "\\(.x)")', 'ab', 'a');
  gives('sub("(?<x>a)?b"; "\\(.x)")', 'b', 'null');
  gives('sub("(?<x>a)|(?<x>b)"; .x)', 'ab', 'b');
  gives('sub("(?<n>[0-9]+)"; "\\(.n | tonumber * 2)")', 'a12', 'a24');
});

test('flags', () => {
  gives('sub("a"; "b"; "i")', 'A', 'b');
  gives('gsub("a"; "X"; "i")', 'AaA', 'XXX');
  gives('sub("a"; "b"; "l")', 'aaa', 'baa');
  gives('sub("aa"; "b"; "l")', 'aaa', 'ba');
  gives('gsub("a|aa"; "X"; "l")', 'aaa', 'XX');
  gives('gsub("a|aa"; "X")', 'aaa', 'XXX');
  gives('sub("a.b"; "X"; "m")', 'a\nb', 'X');
  gives('sub("a.b"; "X"; "s")', 'a\nb', 'a\nb');
  gives('sub("a.b"; "X"; "p")', 'a\nb', 'X');
  gives('sub("^a"; "X"; "m")', 'b\na', 'b\na');
  gives('sub(" a "; "X"; "x")', ' a ', ' X ');
  gives('sub("a b"; "X"; "x")', 'a b', 'a b');
  gives('sub("a"; "b"; "")', 'a', 'b');
  gives('sub("a"; "X"; null)', 'a', 'X');
  gives('gsub("a"; "X"; null)', 'aa', 'XX');
  gives('sub("a"; "b"; "gg")', 'aa', 'bb');
});

test('regex and flags arguments are streams, the regex outermost', () => {
  gives('sub(("a","b"); "X")', 'ab', 'Xb', 'aX');
  gives('sub("a"; "X"; ("","g"))', 'aa', 'Xa', 'XX');
  gives('sub(("a","b"); "X"; ("","g"))', 'ab', 'Xb', 'Xb', 'aX', 'aX');
  gives('sub(("a", empty); "X")', 'a', 'X');
  gives('sub("a"; "X"; ("g", "i"))', 'aA', 'XA', 'XA');
  gives('sub(empty; "X")', 'a');
  gives('sub("a"; "X"; empty)', 'a');
});

test('unicode offsets count code points', () => {
  gives('sub("a"; "b")', 'é🎉a', 'é🎉b');
  gives('gsub("🎉"; "X")', 'é🎉a', 'éXa');
  gives('gsub("\\\\d+"; "N")', 'a12b34', 'aNbN');
  gives('sub("\\\\b\\\\w"; "X")', 'hi there', 'Xi there');
  gives('gsub("\\\\s"; "_")', 'a b  c', 'a_b__c');
});

test('errors', () => {
  fails('sub("a"; "b")', 1, 'number (1) cannot be matched, as it is not a string');
  fails('sub(1; "b")', 'a', 'number (1) is not a string');
  fails('sub("a"; 1)', 'a', 'string ("") and number (1) cannot be added');
  fails('sub("a"; 1)', 'xxa', 'string ("xx") and number (1) cannot be added');
  fails('sub("a"; "b"; 1)', 'a', 'number (1) is not a string');
  fails('sub("a"; "b"; "z")', 'a', 'z is not a valid modifier string');
  fails('sub("a"; "b"; "q")', 'a', 'q is not a valid modifier string');
  fails('gsub("a"; "X"; 1)', 'a', 'number (1) and string ("g") cannot be added');
  fails('sub("a"; error("boom"))', 'a', 'boom');
  fails('gsub("a"; .)', 'aXa', 'string ("") and object ({}) cannot be added');
  fails('sub("a"; ("x", 1))', 'a', 'string ("") and number (1) cannot be added');
  fails('sub("\\\\d+"; .string | tonumber + 1 | tostring)', 'a12b', 'null (null) cannot be parsed as a number');
});
