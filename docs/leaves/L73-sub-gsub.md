# L73-sub-gsub

`sub`, `gsub` with two and three arguments. All of it is in `src/builtins/sub-gsub.js`, checked against the
`jq-1.8.2` binary.

## Shape

- `sub(re; repl)`, `sub(re; repl; flags)`, `gsub(re; repl)`, `gsub(re; repl; flags)`. The regex and flags arguments
  are streams: the regex varies outermost, the flags innermost, as a jq `def` binds its `$` parameters
  (`sub(("a","b"); "X"; ("","g"))` on `"ab"` gives `"Xb"`, `"Xb"`, `"aX"`, `"aX"`). `gsub` joins its flags as
  `flags + "g"` with jq's `+`, so `gsub("a"; "X"; 1)` raises `number (1) and string ("g") cannot be added`.
- The matches come from L70's `matches`, so flags (`g i x n`, `m` and `p` both making `.` match a newline, `s`
  changing nothing, `l` the longest match anywhere) and the longest match behave as `test` and `match` do.

## How it works

This is jq's own definition (`builtin.jq`'s `sub`) transliterated. For each match, in order:

- the gap is the input from the previous match's end to this match's offset, counted in code points;
- the replacement `repl` runs on the object of the match's named captures only (`{"x": "a", "y": "b"}`; a group
  that does not take part is `null`; an unnamed group is absent; a name used twice is set by each group in order,
  so the later one wins even when it is `null`);
- every output of the replacement is appended by `+` to the result of that output's index, the gap first
  (`string ("g") and number (1) cannot be added` is the gap plus a replacement that is no string);
- a match with no output for an index leaves that result untouched, but the cursor still moves past the match, so
  `gsub("(?<d>[0-9])"; if .d == "1" then "X" else ("Y", "Z") end)` on `"a1b2"` gives `"aXbY"` and `"bZ"`;
- at the end every result gets the tail after the last match.

With no match at all, or with every replacement empty, there is no result to append to, and the input is returned
unchanged (`sub("a"; empty)` on `"aaa"` gives `"aaa"`). The replacement is never evaluated when there is no match
(`sub("z"; error("boom"))` gives its input), and an error in it aborts the whole substitution before any output,
because the reduce runs to completion first.

## Errors

- An input that is no string: `<type> (<value>) cannot be matched, as it is not a string`.
- A regex or flags value that is no string: `<type> (<value>) is not a string`.
- A flags string with a letter outside `gimsxlnp`: `<flags> is not a valid modifier string`.
- An invalid regex, and a `(?P<name>...)` group, behave as L70's `test` and `match` do on them.

## Left to other leaves

- An empty-matching pattern on a string with a multi-byte character is L70's limit, inherited here: jq advances
  past an empty match by one UTF-8 byte, so it finds a match at every byte (`gsub(""; "-")` on `"🎉a"` is
  `"-🎉----a-"`), while L70's `matches` advances by one code point (`"-🎉-a-"`). A pattern that cannot match empty,
  and every pattern on an ASCII input, is exact.
- `capture`, `scan` are L71's; `split(re; flags)` is L72's.
