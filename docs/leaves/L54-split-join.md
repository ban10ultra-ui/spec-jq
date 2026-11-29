# L54-split-join

`split(s)` splits a string on a plain string separator, non-overlapping left to
right; an empty input splits to `[]`, and an empty separator splits into the
string's code points. Either argument not a string raises `split input and
separator must be strings`.

`join(s)` joins the input's elements with the separator, iterating the input
the way `.[]` iterates it (an object's values, in key order; a non-iterable
input raises the iteration error). Scalars join as their text, null joins as
nothing, and the separator and each element are folded in with jq's `+`, so a
non-string separator or an array/object element raises the `+` error on the
accumulator as it stands.
