// L26-paths: path expressions, the builtins path(f), getpath(p), paths and paths(f), and path mode for `.`, `|`, `,`,
// access, slices, iteration, calls, `as` and def. Its row is in DESIGN.md "Leaves"; path mode is DESIGN.md "Path
// mode". A path is an array of keys (a string or number, or a {start, end} slice object), or null for a value that
// is no path of the input; a pair is {path, value}. The three errors jq raises for a value that is no path are
// built here, each quoting its value with dumpTrunc (a 30-byte buffer):
//   Invalid path expression with result <value>                             (path/1, on a non-path output)
//   Invalid path expression near attempt to access element <key> of <value>  (an index or slice on a non-path)
//   Invalid path expression near attempt to iterate through <value>         (an iteration on a non-path)
// An index or slice's own error (Cannot index ..., a slice's integer error) still propagates, and `?` drops only
// that error, never the invalid-path one. The key (or a slice's bounds, start outermost) runs on the term's input
// before the term, so the key's outputs are outermost and the term's fastest, as in value mode.

import { JqCompileError, JqError } from '../core/errors.js';
import { dumpTrunc } from '../core/dump.js';
import { evaluate, evaluatePaths } from '../core/eval.js';
import { bindPatterns } from '../core/patterns.js';
import { builtinOf, defineBuiltin, definePaths } from '../core/registry.js';
import { identical, isObject, newObject, truthy } from '../core/value.js';
import { indexValue, sliceValue } from './access.js';
import { callDefinition, sourceDefinition } from './call.js';
import { entriesOf } from './iterate.js';

// --- the errors -----------------------------------------------------------------------------------------------------

function invalidResult(value) {
  return new JqError(`Invalid path expression with result ${dumpTrunc(value)}`);
}

function invalidAccess(key, value) {
  return new JqError(`Invalid path expression near attempt to access element ${dumpTrunc(key)} of ${dumpTrunc(value)}`);
}

function invalidIterate(value) {
  return new JqError(`Invalid path expression near attempt to iterate through ${dumpTrunc(value)}`);
}

// --- path mode for the node kinds -----------------------------------------------------------------------------------

definePaths('Identity', function* identityPaths(_node, pv, _env) {
  yield pv;
});

definePaths('Pipe', function* pipePaths(node, pv, env) {
  for (const pair of evaluatePaths(node.left, pv, env)) yield* evaluatePaths(node.right, pair, env);
});

definePaths('Comma', function* commaPaths(node, pv, env) {
  yield* evaluatePaths(node.left, pv, env);
  yield* evaluatePaths(node.right, pv, env);
});

definePaths('Index', function* indexPaths(node, pv, env) {
  for (const key of evaluate(node.key, pv.value, env)) {
    for (const pair of evaluatePaths(node.target, pv, env)) {
      if (pair.path === null) throw invalidAccess(key, pair.value);
      let value;
      try {
        value = indexValue(pair.value, key);
      } catch (err) {
        if (node.optional && err instanceof JqError) continue;
        throw err;
      }
      yield { path: [...pair.path, key], value };
    }
  }
});

// The key jq's gen_slice_index builds for `.[from:to]`, the path element a slice appends (raw bounds, open ends null).
function sliceKey(from, to) {
  const slice = newObject();
  slice.start = from;
  slice.end = to;
  return slice;
}

const OPEN = [null];

definePaths('Slice', function* slicePaths(node, pv, env) {
  for (const from of node.from === null ? OPEN : evaluate(node.from, pv.value, env)) {
    for (const to of node.to === null ? OPEN : evaluate(node.to, pv.value, env)) {
      for (const pair of evaluatePaths(node.target, pv, env)) {
        if (pair.path === null) throw invalidAccess(sliceKey(from, to), pair.value);
        let value;
        try {
          value = sliceValue(pair.value, from, to);
        } catch (err) {
          if (node.optional && err instanceof JqError) continue;
          throw err;
        }
        // A fresh key object per pair: a yielded path must not share its slice element with another pair's.
        yield { path: [...pair.path, sliceKey(from, to)], value };
      }
    }
  }
});

definePaths('Iterate', function* iteratePaths(node, pv, env) {
  for (const pair of evaluatePaths(node.target, pv, env)) {
    if (pair.path === null) throw invalidIterate(pair.value);
    let entries;
    try {
      entries = entriesOf(pair.value);
    } catch (err) {
      if (node.optional && err instanceof JqError) continue;
      throw err;
    }
    for (const [key, value] of entries) yield { path: [...pair.path, key], value };
  }
});

definePaths('Call', function* callPaths(node, pv, env) {
  const definition = env.getFunc(node.name, node.args.length);
  if (definition !== undefined) {
    yield* callDefinition(definition, node.args, pv.value, env, (bound) => evaluatePaths(definition.body, pv, bound));
    return;
  }
  const builtin = builtinOf(node.name, node.args.length);
  if (builtin === undefined) throw new JqCompileError(`${node.name}/${node.args.length} is not defined`);
  const closures = node.args.map((arg) => ({ node: arg, env }));
  if (builtin.paths !== undefined) {
    yield* builtin.paths(pv, closures, env);
    return;
  }
  if (builtin.body !== undefined) {
    const source = sourceDefinition(builtin);
    yield* callDefinition(source, node.args, pv.value, env, (bound) => evaluatePaths(source.body, pv, bound));
    return;
  }
  // A fn or gen builtin with no paths generator: the identity rule.
  for (const value of evaluate(node, pv.value, env)) {
    yield { path: identical(value, pv.value) ? pv.path : null, value };
  }
});

definePaths('FuncDef', function* funcDefPaths(node, pv, env) {
  const definition = { params: node.params, body: node.body, env: null };
  const nextEnv = env.withFunc(node.name, node.params.length, definition);
  definition.env = nextEnv;
  yield* evaluatePaths(node.rest, pv, nextEnv);
});

definePaths('Bind', function* bindPaths(node, pv, env) {
  for (const pair of evaluatePaths(node.source, pv, env)) {
    yield* bindPatterns(node.patterns, pair.value, env, (bound) => evaluatePaths(node.body, pv, bound));
  }
});

// --- the shared helpers -------------------------------------------------------------------------------------------

/** getPath(value, path): jq's getpath of one path array on one value. */
export function getPath(value, path) {
  if (!Array.isArray(path)) throw new JqError('Path must be specified as an array');
  let current = value;
  for (const key of path) current = indexValue(current, key);
  return current;
}

/** pathsOf(node, value, env): the path arrays `path(node)` yields on `value` in `env`, with jq's "Invalid path
 *  expression with result ..." error for a result that is no path. */
export function* pathsOf(node, value, env) {
  for (const pair of evaluatePaths(node, { path: [], value }, env)) {
    if (pair.path === null) throw invalidResult(pair.value);
    yield pair.path;
  }
}

// --- the builtins ---------------------------------------------------------------------------------------------------

defineBuiltin({
  name: 'path',
  arity: 1,
  gen: function* pathGen(input, args, _env) {
    yield* pathsOf(args[0].node, input, args[0].env);
  },
});

defineBuiltin({
  name: 'getpath',
  arity: 1,
  gen: function* getpathGen(input, args, _env) {
    for (const path of evaluate(args[0].node, input, args[0].env)) yield getPath(input, path);
  },
  paths: function* getpathPaths(pv, args, _env) {
    for (const path of evaluate(args[0].node, pv.value, args[0].env)) {
      const value = getPath(pv.value, path);
      yield { path: pv.path === null ? null : [...pv.path, ...path], value };
    }
  },
});

// Every non-root path of `value`, depth-first, a parent before its children.
function* walkPaths(value, prefix) {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const path = [...prefix, i];
      yield path;
      yield* walkPaths(value[i], path);
    }
  } else if (isObject(value)) {
    for (const key of Object.keys(value)) {
      const path = [...prefix, key];
      yield path;
      yield* walkPaths(value[key], path);
    }
  }
}

defineBuiltin({
  name: 'paths',
  arity: 0,
  gen: function* pathsGen(input, _args, _env) {
    yield* walkPaths(input, []);
  },
});

defineBuiltin({
  name: 'paths',
  arity: 1,
  gen: function* pathsFilterGen(input, args, _env) {
    for (const path of walkPaths(input, [])) {
      for (const out of evaluate(args[0].node, getPath(input, path), args[0].env)) {
        if (truthy(out)) yield path;
      }
    }
  },
});
