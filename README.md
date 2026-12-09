# Lonad

by [Florian Simon](https://github.com/floriansimon1), [Marx Jason](https://github.com/xxjasonxx1996)

*Like lodash, but for monads…*

![node](https://img.shields.io/node/v/lonad)
[![npm](https://img.shields.io/npm/v/lonad)](https://www.npmjs.com/package/lonad)
[![TypeScript](https://img.shields.io/badge/TypeScript-%E2%89%A55.4-blue)](https://www.typescriptlang.org/)

## Introduction

Lonad provides `Result<T, E>` and `Optional<T>` types for TypeScript. A `Result` works with both sync and async code, while an `Optional` is always sync. Lonad has no runtime dependencies.

If you are upgrading from 0.3, have a look at [MIGRATION.md](MIGRATION.md). All changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Features

- **Typed errors** - A `Result` has a type for its value and for its error. When steps are chained with `flatMap`, the error types of all steps are combined.
- **Automatic async** - A chain starts out sync. As soon as a callback returns a promise, the rest of the chain becomes async and can be awaited. These callbacks should be `async` functions, see [Use async functions for async callbacks](#use-async-functions-for-async-callbacks).
- **One type for sync and async** - A `Result<T, E>` is either a `SyncResult` or an `AsyncResult`. A function that takes a `Result` works with both.
- **Sync Optional** - An `Optional<T>` is always sync and can be read right away. For async code, use a `Result` instead.
- **No crashes in a Result chain** - If a callback throws or rejects, the chain returns a `Defect` instead of throwing. A `Defect` is not an `Err`, which means a bug is never mistaken for an expected error.
- **No `any`** - A value typed `any`, such as the return value of `JSON.parse`, becomes `unknown` inside a Result or an Optional. It has to be narrowed before it can be used.
- **One rule for missing values** - `from`, `Optional.when` and `prop` treat `undefined` as a missing value and return `None`. `null` is a value like any other.
- **Monad laws** - `map` and `flatMap` follow the monad laws. `map` always wraps what the callback returns, and only `flatMap` and its siblings continue with a returned Result or Optional. See [Monad laws](#monad-laws).

## Table of Contents

- [Installation](#installation)
- [Getting started](#getting-started)
- [Cheat sheet](#cheat-sheet)
- [Result](#result)
- [Optional](#optional)
- [Async chains](#async-chains)
- [Result and Optional together](#result-and-optional-together)
- [Collections](#collections)
- [JSON](#json)
- [Iteration](#iteration)
- [Checking for a Result or an Optional](#checking-for-a-result-or-an-optional)
- [Monad laws](#monad-laws)
- [Types](#types)

## Installation

```sh
npm install lonad
```

Lonad is ESM only and requires Node 22.12 or later. On these versions it can also be loaded from CommonJS with `require()`. The package is written in TypeScript and ships its own type declarations.

The types require [![TypeScript](https://img.shields.io/badge/TypeScript-%E2%89%A55.4-blue)](https://www.typescriptlang.org/) and `moduleResolution` set to `node16`, `nodenext` or `bundler`. The older `node` (`node10`) setting requires the `paths` entries in [Using lonad with `moduleResolution: "node"`](#using-lonad-with-moduleresolution-node).

The types are tested against the following setups on every build:

| TypeScript | ESM with `node16` | ESM with `nodenext` | ESM with `bundler` | CommonJS with `nodenext` | `node` with `paths` |
| --- | --- | --- | --- | --- | --- |
| 5.4 | ✓ | ✓ | ✓ | ✗¹ | ✓ |
| 5.8 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 6.0 | ✓ | ✓ | ✓ | ✓ | ⚠² |
| 7 | ✓ | ✓ | ✓ | ✓ | ✗³ |

1. TypeScript 5.4 does not allow a CommonJS file to `require()` an ES module.
2. TypeScript 6.0 deprecates `moduleResolution: "node"` and requires `"ignoreDeprecations": "6.0"`.
3. TypeScript 7 removes `moduleResolution: "node"`.

Importing lonad from a CommonJS file requires [![TypeScript](https://img.shields.io/badge/TypeScript-%E2%89%A55.8-blue)](https://www.typescriptlang.org/) and `module` set to `nodenext`. On TypeScript 5.9 or later, `node20` works as well.

> With `node16`, TypeScript does not allow a CommonJS file to `require()` an ES module, and reports an error when importing lonad.

### Using lonad with `moduleResolution: "node"`

Projects that compile to CommonJS with `moduleResolution` set to `node` (`node10`) run lonad without changes, for example with `ts-node`. Node loads lonad through `require()`.

TypeScript does not read the `exports` and `imports` fields of `package.json` with this setting, and reports `Cannot find module 'lonad'`. Add both entries to `paths` in your `tsconfig.json`:

```json
{
  "compilerOptions": {
    "module":           "commonjs",
    "moduleResolution": "node",
    "paths": {
      "lonad":    ["./node_modules/lonad/dist/index"],
      "#lonad/*": ["./node_modules/lonad/dist/*"]
    }
  }
}
```

The `lonad` entry finds the type declarations. The `#lonad/*` entry finds the files they import. Without it, every lonad type is `any`. With `skipLibCheck`, TypeScript reports no error for this.

The `lonad` entry has no file extension, so `tsconfig-paths/register` resolves `require('lonad')` to `dist/index.js`. An entry ending in `index.d.ts` makes `require('lonad')` fail at runtime.

> Node 22.12 or later is required. Older versions throw `ERR_REQUIRE_ESM` on `require('lonad')`.

> TypeScript 6.0 deprecates `moduleResolution: "node"` and requires `"ignoreDeprecations": "6.0"`. TypeScript 7 removes it.

## Getting started

For this first example we will write a function that parses an age. If the input is not a valid age, the function returns an error instead of throwing.

```ts
import { Result, type SyncResult } from 'lonad';

class InvalidAge extends Error {
  readonly code = 'INVALID_AGE';
}

function parseAge(input: string): SyncResult<number, InvalidAge> {
  const age = Number(input);

  return Number.isInteger(age) && age >= 0
    ? Result.ok(age)
    : Result.err(new InvalidAge(input));
}

const label = parseAge('42')
  .map((age) => `${age} years`)
  .unwrapOr('unknown age'); // '42 years'
```

The same function can also be built entirely from Results. The chain starts with `fromNullable`, which returns an `Err` if the input is `null` or `undefined` at runtime. Each step after that transforms or checks the value, and the error types of all steps are combined.

```ts
import { Result } from 'lonad';

class InvalidArgument extends Error {
  readonly code = 'INVALID_ARGUMENT';
}

class InvalidAge extends Error {
  readonly code = 'INVALID_AGE';
}

function parseAge(input: string) {
  return Result.fromNullable(input, () => new InvalidArgument('input is missing'))
    .map(Number)
    .filter(
      (age) => Number.isInteger(age) && age >= 0,
      (wrappedInput) => new InvalidAge(String(wrappedInput))
    );
} // SyncResult<number, InvalidArgument | InvalidAge>

const label = parseAge('-1')
  .map((age) => `${age} years`)
  .unwrapOr('unknown age'); // 'unknown age'
```

## Cheat sheet

This section is an overview of which method to use for which task. Each method is explained in more detail in the sections below.

### Result

| You want to… | Use |
|---|---|
| Wrap a value your own code produced | `ok(value)`, `err(error)` |
| Start from a value that could be `null` or `undefined` | `Result.fromNullable(value, () => error)` |
| Run code that could throw | `Result.try(run, onThrow?)` |
| Start from a promise | `Result.fromPromise(promise, onReject?)` |
| Transform the value | `map(fn)` |
| Run a step that can fail | `flatMap(fn)`, or `flatMap(fn, mapError)` to give it its own error |
| Turn a missing value from an Optional into an error | `flatMap(fn)` |
| Turn a value into an error if it fails a check | `filter(predicate, onReject)`, `reject(predicate, onReject)` |
| Run a side effect, such as logging | `tap(fn)`, `tapErr(fn)`, `tapDefect(fn)` |
| Run a step that can fail, but keep the value, such as saving | `flatTap(fn)` |
| Continue with a Result that the Result holds | `flatten()` |
| Replace the error | `mapErr(fn)` |
| Turn an error back into a value | `recover(fn)`, or `recoverIf(predicate, fn)` for some errors only |
| Try something else after an error | `orElse(fn)` |
| Handle a bug (a `Defect`) | `recoverDefect(fn)`, `catchDefect(fn)` |
| Combine several Results | `Result.all`, `Result.any`, `Result.validate`, `Result.partition` |
| Read the value | `isOk()` and then `value`, `match({ ok, err, defect })`, `unwrapOr(fallback)` |

### Optional

| You want to… | Use |
|---|---|
| Start from a value that could be `undefined` | `from(value)` |
| Wrap a value you know is there | `some(value)` |
| Read a nested property | `prop(key)` |
| Transform the value | `map(fn)` |
| Run a step that can return nothing | `flatMap((value) => from(fn(value)))` |
| Run a step that returns an Optional or a Result | `flatMap(fn)` |
| Continue with an Optional that the Optional holds | `flatten()` |
| Use a fallback Optional | `or(other)`, `orElse(fn)` |
| Turn a missing value into an error | `okOr(error)`, `okOrElse(fn)` |
| Run an async step | Convert it to a Result with `okOr(error)`, then use `map(fn)` |
| Read the value | `isSome()` and then `value`, `match({ some, none })`, `unwrapOr(fallback)` |

### Choosing between similar methods

- `map` wraps whatever the callback returns, even a Result. `ok(user).map(save)` returns an `Ok` that holds the Result of `save`. Use `flatMap` for a callback that returns a Result.
- Use `flatMap` when the callback returns the other type. On a Result, it turns `None` into an `Err` with a `NoneError`, while `map` keeps the Optional as the value. On an Optional, it turns an `Err` into `None`.
- Use the second argument of `flatMap` to give a single step its own error. It only replaces the error of that step.
- Use `tap` for a side effect, like logging. It keeps the value and ignores what the side effect returns. If the side effect returns a Result, TypeScript reports an error, since a failed step would be lost.
- `flatten()` is the same as `flatMap((value) => value)`. Use it when a Result holds a Result, for example after `Result.fromPromise` with an async function that returns a Result.
- Use `flatTap` for a step that can fail but does not change the value, like saving. It keeps the value, but if the step returns an `Err`, the chain continues with that `Err`.
- Use `recover` to turn an error into a value, and `orElse` to try another operation that can fail as well.
- `recover`, `recoverIf`, `or` and `orElse` never handle a `Defect`. A `Defect` is a bug and has to be handled explicitly with `recoverDefect` or `catchDefect`.
- In an async chain, `await` the end of the chain. This returns a `SyncResult`, which can be read right away.

## Result

Lonad has three Result types:

- **`SyncResult<T, E>`**: A Result that can be read right away.
- **`AsyncResult<T, E>`**: A Result that is still being computed. It has to be awaited first.
- **`Result<T, E>`**: Either one of them.

A sync function should return a `SyncResult`, so that its callers can read the value without `await`. To write a function that accepts both, see [Functions that work with both](#functions-that-work-with-both).

A `SyncResult<T, E>` is always one of these three variants:

| Variant | Created by | Meaning |
|---|---|---|
| `Ok<T>` | `ok(value)` | The operation succeeded. It holds a value of type `T`. |
| `Err<E>` | `err(error)` | The operation failed in an expected way. It holds an error of type `E`. |
| `Defect` | A callback that throws, or a promise that rejects | The operation failed in an unexpected way, for example because of a bug. It holds the original error as its `cause`. |

`ok` and `err` can be imported directly, or used as `Result.ok` and `Result.err`.

Errors do not need `as const`. Lonad keeps the literal type of an error, so `err('not found')` is typed as `SyncResult<never, 'not found'>`. The same applies to errors returned from a callback, for example `mapErr(() => 'not found')`. Values are widened as usual, so `ok('a')` is a `SyncResult<string, never>`.

Errors that are objects or arrays keep their literals as well:

- An object is made readonly. `err({ code: 'NOT_FOUND' })` is typed as `SyncResult<never, { readonly code: 'NOT_FOUND' }>`.
- An array is not made readonly. This way `mapErr((error) => [error])` can be passed to a function that takes a `string[]`.
- An array inside an object is made readonly together with the object. `{ fields: ['name'] }` becomes `{ readonly fields: readonly ['name'] }`. Declare such fields as `readonly string[]` in your error types.

```ts
import { err, ok, Result } from 'lonad';

const success = ok(1); // SyncResult<number, never>
const failure = err('not found'); // SyncResult<never, 'not found'>
const parsed = Result.try(() => JSON.parse('{"a":1}')); // SyncResult<unknown, never>
```

Suppose you need the error type before there is an error, for example for the start value of a `reduce`. In that case, pass the error type to `ok` as the second type argument:

```ts
import { err, ok } from 'lonad';

const total = [1, 2, 3].reduce(
  (sum, value) => sum.flatMap((current) => value > 0 ? ok(current + value) : err('negative')),
  ok<number, 'negative'>(0),
); // SyncResult<number, 'negative'>
```

If a step of the `reduce` is async, start from an `AsyncResult` with `toAsync()`. This way the start value and the steps have the same type:

```ts
import { ok, type AsyncResult } from 'lonad';

interface User {
  name: string;
}

type NotFound = 'not found';

declare const ids: string[];
declare function fetchUser(id: string): AsyncResult<User, NotFound>;

const users = ids.reduce(
  (list, id) => list.flatMap((found) => fetchUser(id).map((user) => [...found, user])),
  ok<User[], NotFound>([]).toAsync(),
); // AsyncResult<User[], NotFound>
```

When passing `ok`, `err`, `some` and `from` to another function, wrap them in an arrow function. They have several signatures, one of them turns `any` into `unknown`, and TypeScript cannot keep the types of such a function when it is passed by name:

```ts
import { ok, Result } from 'lonad';

declare function fetchCount(): Promise<number>;

[1, 2].map(ok); // SyncResult<unknown, unknown>[]
[1, 2].map((value) => ok(value)); // SyncResult<number, never>[]

Result.fromPromise(fetchCount()); // instead of fetchCount().then(ok, err)
```

### Creating a Result

| Static | Returns |
|---|---|
| `Result.ok(value)` / `ok(value)` | An `Ok` holding the value. Without a value, `ok()` returns a `SyncResult<void, never>`, for a step that has nothing to return. |
| `Result.err(error)` / `err(error)` | An `Err` holding the error. |
| `Result.try(run, onThrow?)` | An `Ok` holding the return value of `run`. If `run` throws, it returns a `Defect`, or an `Err` with the return value of `onThrow`. If `run` is async, it returns an `AsyncResult`. |
| `Result.fromPromise(promise, onReject?)` | An `AsyncResult` holding the resolved value. If the promise rejects, it returns a `Defect`, or an `Err` with the return value of `onReject`. |
| `Result.fromNullable(value, onNullish)` | An `Ok` holding the value. If the value is `null`, `undefined` or `None`, it returns an `Err` with the return value of `onNullish`. An Optional is unwrapped, and a promise makes the Result async. |

`ok` wraps any value, including `null` and `undefined`. It should only be used for values that your own code produced. For values that come from outside, like a request, a file or a caller written in JavaScript, start with `fromNullable`, `try` or `fromPromise` instead. This way a missing value or a failure ends up as an `Err`, and not as an `Ok`.

```ts
import { Result } from 'lonad';

class MalformedJson extends Error {
  readonly code = 'MALFORMED_JSON';
}

function readConfig(text: string) {
  return Result.try(() => JSON.parse(text), (cause) => new MalformedJson('Bad config', { cause }));
} // SyncResult<unknown, MalformedJson>

const port = Result.fromNullable(process.env.PORT, () => 'PORT is not set'); // SyncResult<string, 'PORT is not set'>
```

> `try` and `fromPromise` keep a Result returned by `run` or by the promise as the value. To continue with that Result, chain `flatten()`.

### Transforming

Each of these methods only runs on the variants listed in the "Runs on" column. On all other variants, it returns the Result as it is. For example, `map` on an `Err` returns the same `Err`.

| Method | Runs on | Description |
|---|---|---|
| `map(fn)` | `Ok` | Replaces the value with the return value of `fn`. A Result returned by `fn` becomes the value as well. |
| `flatMap(fn, mapError?)` | `Ok` | Replaces the Result with the Result returned by `fn`, and combines the error types of both. If `mapError` is passed, it replaces the error of the Result returned by `fn`, and only that error. |
| `and(other)` | `Ok` | Replaces the Result with `other`. |
| `zip(other)` | `Ok` | Combines the value with the value of `other` into a pair: `Ok([a, b])`. |
| `filter(predicate, onReject)` | `Ok` | Keeps the value if `predicate` returns `true`. Otherwise it returns an `Err` with the return value of `onReject`. If `predicate` is a type guard, the value type is narrowed. |
| `reject(predicate, onReject)` | `Ok` | The opposite of `filter`. If `predicate` returns `true`, it returns an `Err` with the return value of `onReject`. Otherwise the value is kept. If `predicate` is a type guard, its type is removed from the value type. |
| `mapErr(fn)` | `Err` | Replaces the error with the return value of `fn`. |
| `tap(fn)` / `tapErr(fn)` / `tapDefect(fn)` | `Ok` / `Err` / `Defect` | Runs `fn` as a side effect and returns the Result unchanged. What `fn` returns is ignored. If the `fn` of `tap` returns a Result, `tap` returns a `ResultInTap`, which is a type error as soon as it is used. |
| `flatTap(fn)` | `Ok` | Runs `fn`, which returns a Result, and keeps the value. If that Result is an `Err` or a `Defect`, it is returned instead. The error types of both are combined. |
| `flatten()` | `Ok` | Replaces the Result with the Result that the `Ok` holds, and combines the error types of both. Only works on a Result whose value is a Result, an Optional or a promise of one. |

```ts
import { err, ok, type SyncResult } from 'lonad';

class NotANumber extends Error {
  readonly code = 'NOT_A_NUMBER';
}
class Negative extends Error {
  readonly code = 'NEGATIVE';
}

function parse(input: string): SyncResult<number, NotANumber> {
  const parsed = Number(input);

  return Number.isNaN(parsed)
    ? err(new NotANumber(input))
    : ok(parsed);
}

function positive(value: number): SyncResult<number, Negative> {
  return value < 0
    ? err(new Negative(String(value)))
    : ok(value);
}

const doubled = ok('21')
  .flatMap(parse)
  .flatMap(positive)
  .map((value) => value * 2); // SyncResult<number, NotANumber | Negative>
```

The second argument of `flatMap` replaces the error of a single step. It only receives the error of the Result returned by the callback. An `Err` from an earlier step and a `Defect` are passed through unchanged. This way each step of a long chain can define its own error on its own line:

```ts
const labelled = ok('21')
  .flatMap(parse, () => 'not a number')
  .flatMap(positive, () => 'negative')
  .map((value) => value * 2); // SyncResult<number, 'not a number' | 'negative'>
```

`map` never looks at what its callback returns. If the callback returns a Result, `map` returns an `Ok` that holds it. This is what makes `map` behave the same for every value, including in generic code. A callback that returns a Result belongs in `flatMap`.

For a side effect that can fail, like saving, use `flatTap`. It keeps the value, but if the step returns an `Err`, the chain continues with that `Err`. This way a failed save is never lost. `tap` on the other hand ignores what its callback returns, and is meant for side effects that cannot fail, like logging. If its callback returns a Result, `tap` returns a `ResultInTap` instead of a Result. This type has no methods, so TypeScript reports an error as soon as the chain continues, is returned or is read.

> A chain that ends in `tap(save)` and whose result is never used is not reported, since nothing reads the `ResultInTap`.

```ts
import { err, ok, type SyncResult } from 'lonad';

function save(name: string): SyncResult<string, 'database down'> {
  return name === ''
    ? err('database down')
    : ok(name);
}

const saved = ok('Jane').flatTap(save); // SyncResult<string, 'database down'>
const greeting = ok('Jane')
  .flatMap(save)
  .map((name) => `Hello ${name}`); // SyncResult<string, 'database down'>
const nested = ok('Jane').map(save); // SyncResult<SyncResult<string, 'database down'>, never>
```

An Optional returned by `map` is kept as the value as well. `ok(user).map((user) => from(user.email))` returns a `SyncResult<Optional<string>, never>`. Use `flatMap` if a missing email should become an `Err`.

### Recovering

| Method | Runs on | Description |
|---|---|---|
| `recover(fn)` | `Err` | Turns the `Err` into an `Ok` with the return value of `fn`. |
| `recoverIf(predicate, fn)` | `Err` | Same as `recover`, but only for the errors that `predicate` accepts. If `predicate` is a type guard, the recovered errors are removed from the error type. |
| `or(other)` | `Err` | Replaces the Result with `other`. |
| `orElse(fn)` | `Err` | Replaces the Result with the Result returned by `fn`. |
| `recoverDefect(fn)` | `Defect` | Turns the `Defect` into an `Ok` with the return value of `fn`, which receives the cause. |
| `catchDefect(fn)` | `Defect` | Turns the `Defect` into an `Err` with the return value of `fn`, which receives the cause. The type of that error is added to the error type. |

> `recover`, `recoverIf`, `or` and `orElse` never recover a `Defect`. Only `recoverDefect` and `catchDefect` handle those.

Just like `map`, `recover`, `recoverIf` and `recoverDefect` keep a Result returned by `fn` as the value. To fall back on another Result, use `orElse`.

```ts
import { type Result } from 'lonad';

class NotFound extends Error {
  readonly code = 'NOT_FOUND';
}
class Timeout extends Error {
  readonly code = 'TIMEOUT';
}

function isNotFound(error: unknown): error is NotFound {
  return error instanceof NotFound;
}

declare function loadName(id: string): Result<string, NotFound | Timeout>;

const name = loadName('42').recoverIf(isNotFound, () => 'guest'); // Result<string, Timeout>

const typed = loadName('42')
  .map((found) => JSON.parse(found))
  .catchDefect((cause) => new SyntaxError('Bad name', { cause })); // Result<unknown, NotFound | Timeout | SyntaxError>
```

Each error class above has its own `code`, and yours should too. TypeScript compares classes by their shape, which means two classes without properties of their own are the same type. Without the `code`, `NotFound | Timeout` would become just `Timeout`, and `recoverIf(isNotFound, …)` would remove both from the error type.

### Getting the value out

| Method | Description |
|---|---|
| `isOk()`, `isErr()`, `isDefect()` | Type guards for each variant. After the check, `value`, `error` or `cause` can be read. |
| `isOkAnd(predicate)`, `isErrAnd(predicate)` | Return `true` if the Result is that variant and `predicate` returns `true`. Just like `isOk()` and `isErr()`, they narrow a `SyncResult`, so `value` or `error` can be read afterwards. |
| `unwrap(message?)` | Returns the value. For an `Err`, it throws an `UnwrapError` with the error as its `cause`, and the given message or one that describes the error. For a `Defect`, it throws the original cause. |
| `unwrapErr()` | Returns the error. For an `Ok`, it throws an `UnwrapError`. For a `Defect`, it throws the original cause. |
| `unwrapOr(fallback)`, `unwrapOrElse(fn)` | Return the value, or the fallback for an `Err` or a `Defect`. To build the fallback from the error, use `recover(fn).unwrap()`. A `Defect` then still throws its cause. |
| `merge()` | Returns the value or the error. For a `Defect`, it throws the original cause. |
| `match({ ok, err, defect })` | Calls the handler of the variant and returns its result. All three handlers are required. |

```ts
import { ok } from 'lonad';

const result = ok(2);

if (result.isOk()) {
  console.log(result.value);
}

const message = result.match({
  ok: (value) => `got ${value}`,
  err: (error) => `failed: ${String(error)}`,
  defect: () => 'internal error',
}); // string
```

`match` keeps literal return types without `as const`. `match({ ok: () => 'active', err: () => 'inactive', defect: () => 'broken' })` returns `'active' | 'inactive' | 'broken'`.

An `Err` or a `Defect` has no value type, and an `Ok` has no error type. This means that after a type guard, the narrowed Result can be returned from a function with a different value type:

```ts
import { ok, type SyncResult } from 'lonad';

declare function loadTags(id: string): SyncResult<string[], 'not found'>;

function firstTag(id: string): SyncResult<string, 'not found'> {
  const tags = loadTags(id);

  if (!tags.isOk()) {
    return tags; // an Err or a Defect, which fits any value type
  }

  return ok(tags.value[0] ?? 'untagged');
}
```

### Defects

Every callback passed to a method that returns a Result is wrapped in a `try/catch`, and every promise it returns is caught as well. If something throws or rejects, the method returns a `Defect` that holds the original error, including its stack. This means a Result chain never throws, and awaiting an `AsyncResult` never rejects.

> Methods that return a plain value instead of a Result (`match`, `unwrapOrElse`, `isOkAnd`, …) do not catch their callbacks. `unwrap`, `unwrapErr` and `merge` throw the cause of a `Defect`. On an `AsyncResult`, their promise rejects instead.

A `Defect` is passed through unchanged by every method that does not handle it, such as `map`, `flatMap`, `filter`, `tap`, `flatTap`, `mapErr`, `tapErr`, `recover`, `recoverIf`, `or` and `orElse`. To handle it, use `tapDefect` (for example to log it), `recoverDefect`, `catchDefect`, or the `defect` handler of `match`.

`Result.try` and `Result.fromPromise` also return a `Defect`, unless a function is passed that turns the cause into a typed error.

```ts
import { ok } from 'lonad';

const result = ok('{').map((text) => JSON.parse(text)); // a Defect with the SyntaxError as cause

result
  .tapDefect((cause) => console.error(cause))
  .unwrapOr({});
```

## Optional

An `Optional<T>` is either a `Some<T>`, which holds a value, or `None`, which holds nothing. Unlike a `Result`, an `Optional` is always sync.

```ts
import { from, none, Optional, some } from 'lonad';

some(1); // Optional<number>
some(null); // Optional<null>: null is a value like any other
some(undefined); // Optional<undefined>: some keeps every value
none; // Optional<never>, a frozen value
from(process.env.HOME); // Optional<string>: None when HOME is not set
Optional.when(process.env.DEBUG === '1', () => 'verbose'); // Optional<string>
```

`some`, `none` and `from` can be imported directly, or used as `Optional.some`, `Optional.none` and `Optional.from`.

### Missing values

`from`, `Optional.when` and `prop` are used to read a value that can be missing. They return `None` for `undefined`. This matches how TypeScript marks a missing value: an optional property, `Map.get` and `Array.find` all return `undefined`.

`some` and `map` keep every value, `undefined` included. `some(1).map(() => undefined)` returns a `Some` that holds `undefined`. For a step that can return nothing, use `flatMap` together with `from`:

```ts
import { from, some } from 'lonad';

interface User {
  nickname?: string;
}

declare const user: User;

some(user).map((found) => found.nickname); // Optional<string | undefined>, always a Some
some(user).flatMap((found) => from(found.nickname)); // Optional<string>, None when there is no nickname
some(user).prop('nickname'); // Optional<string>, the same in short
```

`null` on the other hand is a value like any other. `from(null)` returns `Some(null)`. This makes it possible to tell a field that was never set apart from one that was cleared on purpose. If `null` means missing in your data, for example in a JSON response, turn it into `undefined` first: `from(response.deletedAt ?? undefined)`.

Results are not missing values either. `from(err('x'))` is a `Some` holding the `Err`.

### Methods

| Method | Description |
|---|---|
| `map(fn)` | Replaces the value with the return value of `fn`. `undefined` and an Optional returned by `fn` become the value as well. |
| `prop(key)` | Reads a property of the value. If the property is `undefined`, it returns `None`. If the property holds an Optional, that Optional replaces the one `prop` was called on. |
| `flatMap(fn)` | Replaces the Optional with the Optional returned by `fn`. |
| `filter(predicate)` | Keeps the value if `predicate` returns `true`. Otherwise it returns `None`. If `predicate` is a type guard, the value type is narrowed. |
| `reject(predicate)` | The opposite of `filter`. If `predicate` returns `true`, it returns `None`. Otherwise the value is kept. If `predicate` is a type guard, its type is removed from the value type. |
| `tap(fn)` | Runs `fn` as a side effect and returns the Optional unchanged. If `fn` returns a Result, it returns a `ResultInTap`, just like on a Result. |
| `flatTap(fn)` | Runs `fn`, which returns an Optional or a Result, and keeps the value. If `fn` returns `None` or an `Err`, it returns `None`. |
| `flatten()` | Replaces the Optional with the Optional that the `Some` holds. Only works on an Optional whose value is an Optional or a Result. |
| `or(other)`, `orElse(fn)` | Replace `None` with `other`, or with the Optional returned by `fn`. |
| `and(other)` | Replaces a `Some` with `other`. |
| `zip(other)` | Combines both values into a pair: `Some([a, b])`. If either of them is `None`, it returns `None`. |
| `xor(other)` | Returns the `Some` if exactly one of the two is a `Some`. Otherwise it returns `None`. |
| `okOr(error)`, `okOrElse(fn)` | Convert the Optional to a Result: an `Ok` with the value, or an `Err` with the error for `None`. |
| `isSome()`, `isNone()` | Type guards. After `isSome()`, `value` can be read. |
| `isSomeAnd(predicate)` | Returns `true` if the Optional is a `Some` and `predicate` returns `true`. Just like `isSome()`, it narrows the Optional, so `value` can be read afterwards. |
| `unwrap(message?)` | Returns the value. For `None`, it throws an `UnwrapError`. |
| `unwrapOr(fallback)`, `unwrapOrElse(fn)` | Return the value, or the fallback for `None`. |
| `toNullable()`, `toUndefined()` | Return the value, or `null` / `undefined` for `None`. `some(null).toNullable()` also returns `null`. Use `toUndefined()` or `match` to tell it apart from `None`. |
| `match({ some, none })` | Calls the handler of the variant and returns its result. Both handlers are required. |

```ts
import { from } from 'lonad';

interface User {
  address?: {
    city?: string;
  };
}

declare const user: User | undefined;

const city = from(user)
  .prop('address')
  .prop('city')
  .map((name) => name.toUpperCase())
  .unwrapOr('UNKNOWN'); // string
```

### Throwing callbacks

Unlike a Result, an Optional does not catch exceptions. If a callback throws, the exception is thrown further.

If a step must not crash, convert the Optional to a Result with `okOr` or `okOrElse` first. From there on, a throw becomes a `Defect`.

### Promises in an Optional

An `Optional` is always sync, which means it cannot hold a promise. Passing a promise to `from` or `Optional.when`, or returning one from the callback of a method like `map`, `flatMap` or `filter`, throws a `TypeError`. The same applies to `async` callbacks of these methods, even if the Optional is `None`.

Most of these cases are already caught by TypeScript. `map`, `tap`, `prop`, `from` and `Optional.when` return a `PromiseInOptional` instead of an `Optional`, which has no methods. The other methods that return an Optional do not accept a promise at all.

> `some(value)` is the exception. It wraps any value, including a promise. The methods that turn an Optional into something else, like `unwrapOr`, `match` or `okOrElse`, accept a promise as well.

To use the value of a promise, `await` it first:

```ts
import { from } from 'lonad';

interface Profile {
  name: string;
}

declare function fetchProfile(id: string): Promise<Profile | undefined>;

const profile = from(await fetchProfile('42')); // Optional<Profile>
```

If a step in the middle of the chain is async, convert the Optional to a Result using `okOr` and continue from there:

```ts
import { from } from 'lonad';

class MissingAddress extends Error {
  readonly code = 'MISSING_ADDRESS';
}

declare function lookupCity(address: string): Promise<string>;
declare const user: { address?: string };

const city = from(user.address)
  .okOr(new MissingAddress())
  .map(async (address) => lookupCity(address)); // AsyncResult<string, MissingAddress>
```

## Async chains

A Result chain stays sync until one of its callbacks returns a promise, or until a promise is passed as an argument. From that point on, the chain is an `AsyncResult`, which has the same chaining methods.

> This only applies to `Result`. An `Optional` is always sync, see [Promises in an Optional](#promises-in-an-optional).

```ts
import { ok } from 'lonad';

declare function fetchUser(id: string): Promise<{ name: string }>;

const name = ok('42')
  .map(fetchUser) // AsyncResult<{ name: string }, never>
  .map((user) => user.name); // AsyncResult<string, never>

const settled = await name; // SyncResult<string, never>
const text = await name.unwrapOr('anonymous'); // string
```

### Use async functions for async callbacks

We strongly recommend that every callback that returns a promise is an `async` function. Lonad relies on it to keep the runtime in line with the types.

On an `Err`, `map` does not call its callback, so lonad cannot know what the callback would have returned. It can only check whether the function is `async`. For an `async` function, `map` returns an `AsyncResult`, just like the types say. For a regular function that returns a promise, `map` returns the same sync `Err`, while the type still says `AsyncResult`.

Awaiting the chain works in both cases. The problems start when the promise of a method like `unwrap` or `unwrapOr` is used without awaiting it:

```ts
import { err } from 'lonad';

function fetchScore(id: number): Promise<number> {
  return Promise.resolve(id * 2);
}

const result = err('not found').map(fetchScore); // AsyncResult<number, 'not found'>

await result; // works: SyncResult<number, 'not found'>
result.unwrapOr(0); // typed as Promise<number>, but returns the number 0
result.unwrap().catch(handle); // typed as a rejected promise, but unwrap throws right away
```

Once `fetchScore` is an `async` function, both lines behave as their types say:

```ts
async function fetchScore(id: number): Promise<number> {
  return id * 2;
}

err('not found').map(fetchScore).unwrapOr(0); // Promise<number> that resolves to 0
```

The easiest way to never miss one is to let your linter check it. The `promise-function-async` rule reports every function that returns a promise without being `async`. The rule needs type information, so [oxlint](https://oxc.rs/docs/guide/usage/linter/type-aware.html) has to be run with `--type-aware`:

```json
{
  "rules": {
    "typescript/promise-function-async": "error"
  }
}
```

With [typescript-eslint](https://typescript-eslint.io/rules/promise-function-async/), the rule is called `@typescript-eslint/promise-function-async`.

The linter only checks your own functions. Functions from other libraries or from the platform, such as `fetch`, are often regular functions that return a promise. When passing one of them to lonad, wrap it in an `async` arrow function:

```ts
ok(url).map(async (target) => fetch(target)); // instead of ok(url).map(fetch)
```

### Reading an async value

Awaiting an `AsyncResult` returns a `SyncResult`, which can be read right away.

The methods that return a plain value (`unwrap`, `match`, `isOkAnd`, …) are available on an `AsyncResult` as well. They return a promise of that value instead.

The type guards (`isOk`, `isErr`, …), `toJSON` and iteration are not available on an `AsyncResult`. It has to be awaited first.

### Functions that work with both

Use `Result<T, E>` for a function that accepts both a sync and an async Result. Every method returns the same kind of Result it was called on. At runtime, the function below returns a `SyncResult` for a `SyncResult`, and an `AsyncResult` for an `AsyncResult`. Its return type is `Result<string, E>` though, which means its callers have to `await` it, even when they passed a `SyncResult`:

```ts
import { ok, type Result } from 'lonad';

declare function fetchUser(id: string): Promise<{ name: string }>;

function nameOf<E>(user: Result<{ name: string }, E>): Result<string, E> {
  return user.map((found) => found.name);
}

nameOf(ok({ name: 'Ada' })); // works with a SyncResult
nameOf(ok('42').map(fetchUser)); // and with an AsyncResult
```

Inside such a function, all methods that return a Result can be used. To check the variant or read the value, the Result has to be awaited first. `(await user).isOk()` works, since awaiting returns a `SyncResult` in both cases.

On a `Result`, the methods that return a plain value return either the value or a promise of it. Awaiting it works in both cases.

If a callback only returns a promise in some cases, the chain can be either sync or async. Its type is then `Result`.

A sync Result can be awaited as well. `await ok(1)` returns an equal `Ok`. This means a function can return either one, and its callers can always `await` it.

### Promises and rejections

An `AsyncResult` behaves like a promise, with `then`, `catch` and `finally`. It is not an instance of `Promise` though, so `instanceof Promise` returns `false`. It can be returned from a function that is declared to return a `Promise<SyncResult<T, E>>`, and your linter will warn you if one is never awaited.

Awaiting an `AsyncResult` never rejects. It returns a `SyncResult`, which is a `Defect` if something threw or rejected. Only the promises returned by the methods that return a plain value can reject. They reject whenever the same method on the `SyncResult` would throw, for example `unwrap` for an `Err` or a `Defect`, or `match` with a handler that throws.

`toAsync()` turns a `SyncResult` into an `AsyncResult`.

> A skipped callback that returns a promise without being `async` keeps the chain sync, even though its type is async. Always `await` such a chain before calling `unwrap`, `unwrapOr`, `catch` or `finally` on it, see [Use async functions for async callbacks](#use-async-functions-for-async-callbacks).

## Result and Optional together

Wherever a method expects a Result, an Optional can be passed as well, and the other way around. They are converted like this:

| Passed to | `Some(value)` | `None` | `Ok(value)` | `Err` | `Defect` |
|---|---|---|---|---|---|
| A Result method (`flatMap`, `or`, `orElse`, `and`, `zip`, `Result.all`, `any`, `validate`, `partition`) | `Ok(value)` | `Err(new NoneError())` | | | |
| An Optional method (`flatMap`, `or`, `orElse`, `and`, `zip`, `xor`, `Optional.all`, `first`, `values`) and `Optional.fromResult` | | | `Some(value)` | `None` | throws its cause |

A `Defect` is a bug, and an Optional does not catch errors. The bug stays a crash instead of becoming a missing value.

> An `AsyncResult` passed to an Optional method throws a `TypeError`. It has to be awaited first.

```ts
import { from, isNoneError, ok } from 'lonad';

const cache = new Map<string, number>();

const cached = ok('answer')
  .flatMap((key) => from(cache.get(key))) // SyncResult<number, NoneError>
  .recoverIf(isNoneError, () => 42); // SyncResult<number, never>
```

To convert explicitly, use:

- `optional.okOr(error)` or `okOrElse(fn)`, which return a Result.
- `Optional.fromResult(result)`, which returns an Optional. An `AsyncResult` has to be awaited first.
- `Result.fromNullable(optional, onNullish)`, which returns a Result with your own error for `None`.

`ok` and `some` never unwrap a value of the other type. `ok(some(1))` and `some(ok(1))` keep the inner value as it is. The same applies to `ok(1).map(() => some(2))`.

## Collections

The functions below take a tuple, an array or, for `Result.all`, `Result.any`, `Result.validate` and `Optional.all`, a record. For the Result functions, the members can be sync values, async values or promises. If any member is still pending, the result is async. The Optional functions only accept sync values and throw a `TypeError` for a promise.

The members are checked in order, and the first member that decides the outcome ends the check:

- `Result.all` stops at the first failure.
- `Result.any` stops at the first `Ok`.
- `Result.validate` stops at the first `Defect`.
- `Optional.all` stops at the first `None`.
- `Optional.first` stops at the first `Some`.

The members after it are neither awaited nor checked. A slow member does not hold up the result, and a member that rejects later on is ignored. The outcome never depends on which member finishes first.

> A record also counts its symbol keys. A hole in an array counts as a member that is not a Result or an Optional.

| Static | Returns |
|---|---|
| `Result.all(results)` | An `Ok` with all values, in the same shape as the input. If a member failed, the first `Err` or `Defect` in member order. |
| `Result.any(results)` | The first `Ok`. If there is none, the first `Defect`. If there is none of those either, an `Err` with all errors in the same shape as the input. |
| `Result.validate(results)` | An `Ok` with all values, in the same shape as the input. If members failed, an `Err` with the errors of every failed member. For a tuple or an array, the errors are an array in member order. For a record, they are an object with only the failed keys. A `Defect` comes first, just like in `any`. |
| `Result.partition(results)` | An object `{ ok, err, defect }` with the values, the errors and the causes of the defects, each in member order. If a member is pending, a promise of that object. |
| `Optional.all(optionals)` | A `Some` with all values, in the same shape as the input, or `None` if one of them is `None`. |
| `Optional.first(optionals)` | The first `Some`, or `None`. |
| `Optional.values(optionals)` | A plain array with the values of every `Some`. |

```ts
import { err, from, ok, Optional, Result } from 'lonad';

Result.all([ok(1), ok('a')]); // SyncResult<[number, string], never>
Result.all({
  id: ok(1),
  name: err('missing'),
}); // SyncResult<{ id: number; name: never }, 'missing'>

Optional.values([from(1), from(undefined), from(3)]); // [1, 3]
```

Use `Result.validate` to report all errors at once, for example for a form or the body of a request. With a record, the errors are grouped by field:

```ts
import { err, ok, Result } from 'lonad';

Result.validate({
  name: ok('Ada'),
  email: err('must be an email address'),
  age: err('must be a number'),
}); // Err({ email: 'must be an email address', age: 'must be a number' })
```

## JSON

`toJSON` returns a plain object, which `JSON.stringify` uses automatically. To turn the parsed object back into a Result or an Optional, use `fromJSON`.

```ts
import { ok, Optional, Result, some } from 'lonad';

const text = JSON.stringify(ok(1)); // '{"kind":"ok","value":1}'
const result = Result.fromJSON<number, never>(JSON.parse(text)); // SyncResult<number, never>

const optional = Optional.fromJSON<null>(JSON.parse(JSON.stringify(some(null)))); // Some(null)
```

- If the error of an `Err` or the cause of a `Defect` is an `Error`, its name, message and stack are kept. It comes back as a plain `Error` though, not as an instance of its original class. Its other properties, like a `code`, are lost.
- If your error class has a `toJSON` method, lonad uses it, just like `JSON.stringify` would. To keep a `code`, add it in `toJSON`. `fromJSON` then returns the object your `toJSON` returned, since only your code knows how to turn it back into your class.
- `Result.fromJSON` returns a `Defect` with a `TypeError` for anything that is not a serialized Result. `Optional.fromJSON` throws a `TypeError` in that case.
- The class of an error is lost, so check a deserialized error by its `name` or your own `code`, and not with `instanceof` or `isNoneError`. The cause of a `Defect` that JSON cannot write, like a symbol or `undefined`, is lost as well.
- `JSON.stringify` drops values it cannot write, like a function or a symbol. An `Ok` of such a value comes back as an `Ok` of `undefined`, and a `Some` comes back as a `Some` of `undefined`.

## Iteration

An `Ok` or a `Some` yields its value once. All other variants yield nothing.

```ts
import { err, none, ok, some } from 'lonad';

[...ok(1)]; // [1]
[...err('failed')]; // []
[...some(1), ...none]; // [1]
```

## Checking for a Result or an Optional

`Result.isResult` and `Optional.isOptional` check whether a value is a Result or an Optional. This is useful for functions that accept either a plain value or a Result. `Result.isResult` also recognizes an `AsyncResult`, which `instanceof Ok` does not.

```ts
import { ok, Optional, Result, some } from 'lonad';

Result.isResult(ok(1)); // true
Result.isResult(Result.fromPromise(Promise.resolve(1))); // true
Result.isResult(some(1)); // false
Optional.isOptional(some(1)); // true
Optional.isOptional(ok(1)); // false
```

## Monad laws

`Result` and `Optional` follow the monad laws. This means that every chain behaves the same for every value, and that a chain can be split into smaller functions, or merged into one, without changing what it returns. Lonad tests these laws for every variant.

| Law | Result | Optional |
|---|---|---|
| Left identity | `ok(a).flatMap(f)` returns the same as `f(a)`. | `some(a).flatMap(f)` returns the same as `f(a)`. |
| Right identity | `m.flatMap(ok)` returns the same as `m`. | `m.flatMap(some)` returns the same as `m`. |
| Associativity | `m.flatMap(f).flatMap(g)` returns the same as `m.flatMap((a) => f(a).flatMap(g))`. | The same. |
| Functor identity | `m.map((a) => a)` returns the same as `m`. | The same. |
| Functor composition | `m.map(f).map(g)` returns the same as `m.map((a) => g(f(a)))`. | The same. |

To keep these laws, the methods follow a few rules:

- `map`, `recover`, `recoverIf`, `recoverDefect`, `Result.try` and `Result.fromPromise` wrap what they get. They never look at whether it is a Result or an Optional.
- Only `flatMap`, `flatTap`, `flatten`, `orElse`, `or`, `and`, `zip` and the collection functions continue with a returned Result or Optional.
- `some` and `map` keep `undefined`. Only `from`, `Optional.when` and `prop` treat it as missing.

There are two deliberate exceptions on a Result:

- A callback that throws returns a `Defect`. This is what keeps a Result chain from crashing.
- A callback that returns a promise makes the chain async, and the promise is awaited. This is what makes [automatic async](#async-chains) possible.

## Types

| Type | Description |
|---|---|
| `Result<T, E>` | Any Result, either a `SyncResult` or an `AsyncResult`. |
| `SyncResult<T, E>`, `Ok`, `Err`, `Defect` | A Result that can be read right away, and its three variants. |
| `AsyncResult<T, E>` | A Result that is still pending. |
| `Optional<T>`, `Some`, `None` | An Optional and its two variants. |
| `PromiseInOptional` | The type returned by `map`, `tap`, `prop`, `from` and `Optional.when` when they receive a promise. It has no methods, so any use of it is a type error. |
| `ResultInTap` | The type returned by `tap` when its callback returns a Result. It has no methods, so any use of it is a type error. Use `flatTap` instead. |
| `OkOf<R>`, `ErrOf<R>`, `ValueOf<O>` | The value or error type of a Result or an Optional. All three also accept an `AsyncResult` or a promise. |
| `ResultLike`, `OptionalLike` | All types that the chaining methods accept. |
| `LiftResult`, `ModeResult` | The return types of the Result methods, which are either sync or async. |
| `Defined<T>` | `T` without `undefined` and `void`. This is the type that `from`, `Optional.when` and `prop` keep. |
| `PresentValue<T>` | `T` without `undefined`, with an Optional unwrapped. This is the type that `from` keeps. |
| `AllOk<R>`, `AllErr<R>`, `ValidateErr<R>` | The values returned by `Result.all`, the errors returned by `Result.any`, and the errors returned by `Result.validate`, for a collection `R`. |
| `AllValues<O>` | The values returned by `Optional.all`, for a collection `O`. |
| `ResultCollection`, `OptionalCollection` | The collections that `Result.all`, `Result.any`, `Result.validate` and `Optional.all` take. |
| `ResultPartition<T, E>` | The object returned by `Result.partition`. |
| `ResultMatcher`, `OptionalMatcher` | The handlers passed to `match`. |
| `ResultJSON<T, E>`, `OptionalJSON<T>` | The objects returned by `toJSON`. |
| `ErrorJSON` | An `Error` inside a `ResultJSON`. |
| `UnwrapError`, `NoneError`, `isNoneError` | The errors that lonad throws or creates, and the type guard for `NoneError`. |

## License

MIT
