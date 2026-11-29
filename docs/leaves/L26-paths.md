# L26-paths

Path expressions, the builtins `path(f)`, `getpath(p)`, `paths` and `paths(f)`, and path mode for `.`, `|`, `,`,
access, slices, iteration, calls, `as` and def.

A path is an array of keys — a string or number, or a `{start, end}` slice object — or `null` for a value that is
no path of the input. `path(f)` yields the path of each output of `f` run in path mode on `{path: [], value}`,
and raises `Invalid path expression with result <value>` for an output that is no path. An index or slice on a
non-path raises `Invalid path expression near attempt to access element <key> of <value>`; an iteration on a
non-path raises `Invalid path expression near attempt to iterate through <value>`. Each quotes its value with
`dumpTrunc` (a 30-byte buffer). An index or slice's own error (`Cannot index ...`, a slice's integer error) still
propagates, and `?` drops only that error, never the invalid-path one. The key (or a slice's bounds, start
outermost) runs on the term's input before the term, so the key's outputs are outermost and the term's fastest.
A slice appends its raw bounds (`{start, end}`, open ends `null`); an out-of-range index still yields its path.

`getpath(p)` folds `indexValue` over the path array (`Path must be specified as an array` otherwise); in path
mode it appends the argument path to the current path, or yields a non-path when the current path is `null`.
`paths` yields every non-root path depth-first, a parent before its children. `paths(f)` yields a path once per
truthy output of `f` on that path's value, the root excluded.

A user definition's body runs in path mode on the same pair, its `$x` parameters bound in value mode on the
call's input and its filter parameters bound as closures. A builtin with a `paths(pv, args, env)` generator uses
it, a jq-source builtin runs its compiled body in path mode, and any other builtin falls back to the identity
rule. `as` binds the patterns against each source pair's value and runs its body in path mode on the binder's
own input pair, not the source's. `getPath(value, path)` and `pathsOf(node, value, env)` are exported for later
leaves.
