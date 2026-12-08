# Lonad

by [Florian Simon](https://github.com/floriansimon1), [Marx Jason](https://github.com/xxjasonxx1996)

*Like lodash, but for monads…*

![node](https://img.shields.io/node/v/lonad)
[![npm](https://img.shields.io/npm/v/lonad)](https://www.npmjs.com/package/lonad)
[![TypeScript](https://img.shields.io/badge/TypeScript-%E2%89%A55.4-blue)](https://www.typescriptlang.org/)

## Introduction

Lonad gives you a `Result<T, E>` and an `Optional<T>` for TypeScript. Both work the same way whether your code is sync or async, and the package has no runtime dependencies.

If you are upgrading from 0.3, have a look at [MIGRATION.md](MIGRATION.md). Every change is also listed in [CHANGELOG.md](CHANGELOG.md).

## Features

- **Typed errors** - A `Result` knows the type of its error, not only the type of its value. When you chain steps with `flatMap`, the error types of all steps are combined.
- **Automatic async** - A chain starts out synchronous. As soon as one of the callbacks returns a promise, the rest of the chain becomes async, and you can simply `await` it. Make sure those callbacks are `async` functions, as explained in [Use async functions for async callbacks](#use-async-functions-for-async-callbacks).
- **One type for sync and async** - A `Result<T, E>` is either a `SyncResult` or an `AsyncResult`, so a function that takes a `Result` works with both. The same goes for `Optional<T>`.
- **No crashes in a Result chain** - If a callback throws or rejects, you get back a `Defect` instead of an exception. A `Defect` is not an `Err`, so a bug can never be mistaken for an expected error.
- **No `any`** - A value typed `any`, such as the return value of `JSON.parse`, becomes `unknown` once it is inside a Result or an Optional. This forces you to narrow it before you use it.
- **One rule for missing values** - `undefined` is always missing and gives you `None`, in every function and method. `null` is a value like any other.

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
- [Types](#types)

## Installation

```sh
npm install lonad
```

Lonad is ESM only and requires Node 22.12 or later. On those versions you can still load it from CommonJS with `require()`. The package is written in TypeScript and ships its own type declarations.

For the types, you need [![TypeScript](https://img.shields.io/badge/TypeScript-%E2%89%A55.4-blue)](https://www.typescriptlang.org/), and `moduleResolution` set to `node16`, `nodenext` or `bundler`. The older `node10` setting cannot find them.

The table below shows which setups we test the types against on every build:

| TypeScript | ESM with `node16` | ESM with `nodenext` | ESM with `bundler` | CommonJS with `nodenext` |
| --- | --- | --- | --- | --- |
| 5.4 | ✓ | ✓ | ✓ | ✗ |
| 5.8 | ✓ | ✓ | ✓ | ✓ |
| 6.0 | ✓ | ✓ | ✓ | ✓ |
| 7 | ✓ | ✓ | ✓ | ✓ |

If you import lonad from a CommonJS file, you need [![TypeScript](https://img.shields.io/badge/TypeScript-%E2%89%A55.8-blue)](https://www.typescriptlang.org/) and `module` set to `nodenext`. On TypeScript 5.9 or later, `node20` works as well. With `node16`, TypeScript does not let a CommonJS file `require()` an ES module, so it reports an error when you import lonad.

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

The same function can also be built entirely from Results. Here the chain starts with `fromNullable`, so if the input turns out to be `null` or `undefined` at runtime (despite its type), you get back an `Err` with its own error type. Each step after that transforms or checks the value, and the error types of all steps are combined.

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

This section gives you an overview of what to use for which task. Every method is explained in more detail in the sections below.

### Result

| You want to… | Use |
|---|---|
| Wrap a value your own code produced | `ok(value)`, `err(error)` |
| Start from a value that could be `null` or `undefined` | `Result.fromNullable(value, () => error)` |
| Run code that could throw | `Result.try(run, onThrow?)` |
| Start from a promise | `Result.fromPromise(promise, onReject?)` |
| Transform the value, or run a step that can fail | `map(fn)` |
| Run a step that can fail, and give it its own error | `flatMap(fn, mapError)` |
| Turn a missing value from an Optional into an error | `flatMap(fn)` |
| Turn a value into an error if it fails a check | `filter(predicate, onReject)`, `reject(predicate, onReject)` |
| Run a side effect, such as logging or saving | `tap(fn)`, `tapErr(fn)`, `tapDefect(fn)` |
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
| Transform the value, or run a step that can come back empty | `map(fn)` |
| Run a step that returns a Result | `flatMap(fn)` |
| Use a fallback Optional | `or(other)`, `orElse(fn)` |
| Turn a missing value into an error | `okOr(error)`, `okOrElse(fn)` |
| Read the value | `isSome()` and then `value`, `match({ some, none })`, `unwrapOr(fallback)` |

### Choosing between similar methods

- `map` and `flatMap` both flatten a Result returned by your callback, so `map(save)` does not give you a Result inside a Result. On an Optional, both flatten a returned Optional in the same way.
- Use `flatMap` when your callback returns the other kind. On a Result, it turns a `None` into an `Err` of a `NoneError`, while `map` would keep the Optional as the value. On an Optional, it turns an `Err` into `None`.
- Use the error function of `flatMap` to give a single step its own error. It only replaces the error of that one step.
- Use `tap` rather than `map` for a side effect. It keeps the value, but if your side effect returns an `Err`, the chain continues with that `Err`.
- Use `recover` to turn an error into a value, and `orElse` to try another operation that can fail as well.
- `recover`, `recoverIf` and `orElse` never handle a `Defect`. A `Defect` is a bug, so you handle it on purpose with `recoverDefect` or `catchDefect`.
- In an async chain, `await` the end of the chain. You get back a `SyncResult` or a `SyncOptional`, which you can read right away.

## Result

Lonad has three Result types. A `SyncResult<T, E>` is a Result you can read right away. An `AsyncResult<T, E>` is a Result that is still being computed, so you have to `await` it first. A `Result<T, E>` can be either one of them.

If your own function is synchronous, it should return a `SyncResult`. This way its callers can read the value without `await`. If you want to write a function that accepts both, have a look at [Functions that work with both](#functions-that-work-with-both).

A `SyncResult<T, E>` is always one of these three:

| Variant | Created by | Meaning |
|---|---|---|
| `Ok<T>` | `ok(value)` | The operation succeeded, and holds a value of type `T`. |
| `Err<E>` | `err(error)` | The operation failed in a way you expected, and holds an error of type `E`. |
| `Defect` | A callback that throws, or a promise that rejects | The operation failed in a way nobody expected, for example because of a bug. It holds the original error as its `cause`. |

You can import `ok` and `err` directly, or use them as `Result.ok` and `Result.err`.

You don't need `as const` for your errors. Lonad keeps the literal type of an error, so `err('not found')` will be typed as `SyncResult<never, 'not found'>`. The same goes for errors returned from a callback, for example `mapErr(() => 'not found')`. Values on the other hand are widened as usual, so `ok('a')` is a `SyncResult<string, never>`.

Errors that are objects or arrays keep their literals as well:

- An object is made readonly. `err({ code: 'NOT_FOUND' })` is typed as `SyncResult<never, { readonly code: 'NOT_FOUND' }>`.
- An array is not made readonly. This way `mapErr((error) => [error])` can be passed on to a function that takes a `string[]`.
- An array inside an object is made readonly together with the object. `{ fields: ['name'] }` becomes `{ readonly fields: readonly ['name'] }`, so you should declare such fields as `readonly string[]` in your error types.

```ts
import { err, ok, Result } from 'lonad';

const success = ok(1); // SyncResult<number, never>
const failure = err('not found'); // SyncResult<never, 'not found'>
const parsed = Result.try(() => JSON.parse('{"a":1}')); // SyncResult<unknown, never>
```

If you need the error type before there is an error, for example for a variable you assign later or the start value of a `reduce`, you can pass it to `ok` as the second type argument:

```ts
import { err, ok } from 'lonad';

const total = [1, 2, 3].reduce(
  (sum, value) => sum.flatMap((current) => value > 0 ? ok(current + value) : err('negative')),
  ok<number, 'negative'>(0),
); // SyncResult<number, 'negative'>
```

If a step of the `reduce` is async, start from an `AsyncResult` with `toAsync()`, so that the start value and the steps have the same type:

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

Pass `ok`, `err`, `some` and `from` to other functions inside an arrow function, and not on their own. They have several signatures, one of them to turn `any` into `unknown`, and TypeScript cannot carry the types of such a function through a callback:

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
| `Result.ok(value)` / `ok(value)` | An `Ok` holding the value. Without a value, `ok()` gives you a `SyncResult<void, never>`, for a step that has nothing to return. |
| `Result.err(error)` / `err(error)` | An `Err` holding the error. |
| `Result.try(run, onThrow?)` | An `Ok` holding the return value of `run`, or the Result that `run` returned. If `run` throws, you get a `Defect`, or an `Err` with the return value of `onThrow` if you passed it. If `run` is async, you get an `AsyncResult`. |
| `Result.fromPromise(promise, onReject?)` | An `AsyncResult` holding the resolved value, or the Result the promise resolved to. If the promise rejects, you get a `Defect`, or an `Err` with the return value of `onReject` if you passed it. |
| `Result.fromNullable(value, onNullish)` | An `Ok` holding the value. If the value is `null`, `undefined` or `None`, you get an `Err` with the return value of `onNullish`. An Optional will be unwrapped, and a promise makes the Result async. |

`ok` wraps whatever you give it, including `null` and `undefined`. You should only use it for values that your own code produced. For anything that comes from outside (a request, a file, or a caller written in JavaScript), start with `fromNullable`, `try` or `fromPromise` instead. That way a missing value or a failure ends up as an `Err`, and not as an `Ok`.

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

### Transforming

Each of these methods only runs on the variants listed in the "Runs on" column. On every other variant it does nothing and returns the Result as it is, so `map` on an `Err` simply returns the same `Err`.

| Method | Runs on | Description |
|---|---|---|
| `map(fn)` | `Ok` | Replaces the value with the return value of `fn`. If `fn` returns a Result, the Result replaces the one you called `map` on. |
| `flatMap(fn, mapError?)` | `Ok` | Replaces the Result with the Result returned by `fn`, and combines the error types of both. If you pass `mapError`, it replaces the error of the Result returned by `fn`, and only that one. |
| `and(other)` | `Ok` | Replaces the Result with `other`. |
| `zip(other)` | `Ok` | Combines the value with the value of `other` into a pair: `Ok([a, b])`. |
| `filter(predicate, onReject)` | `Ok` | Keeps the value if `predicate` returns `true`. Otherwise you get an `Err` with the return value of `onReject`. If `predicate` is a type guard, the value type is narrowed. |
| `reject(predicate, onReject)` | `Ok` | The opposite of `filter`. If `predicate` returns `true`, you get an `Err` with the return value of `onReject`, otherwise the value is kept. If `predicate` is a type guard, its type is removed from the value type. |
| `mapErr(fn)` | `Err` | Replaces the error with the return value of `fn`. |
| `tap(fn)` / `tapErr(fn)` / `tapDefect(fn)` | `Ok` / `Err` / `Defect` | Runs `fn` for its side effect, and returns the Result unchanged. If the `fn` of `tap` returns an `Err` or a `Defect`, you get that one instead. |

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

The second argument of `flatMap` lets you replace the error of a single step. It only receives the error of the Result returned by the callback. An `Err` from an earlier step is passed through untouched, and so is a `Defect`. This way each step of a long chain can define its own error on its own line:

```ts
const labelled = ok('21')
  .flatMap(parse, () => 'not a number')
  .flatMap(positive, () => 'negative')
  .map((value) => value * 2); // SyncResult<number, 'not a number' | 'negative'>
```

A Result never holds another Result, just like a promise never holds another promise. If a callback of `map`, `recover`, `recoverIf`, `recoverDefect` or `Result.try` returns a Result, that Result takes the place of the one you called the method on, and its error type is added. The same goes for a promise that `Result.fromPromise` receives.

This also applies to `tap`. If your side effect returns an `Err`, the chain continues with that `Err`, so a failed save is never lost.

```ts
import { err, ok, type SyncResult } from 'lonad';

function save(name: string): SyncResult<string, 'database down'> {
  return name === ''
    ? err('database down')
    : ok(name);
}

const saved = ok('Jane').tap(save); // SyncResult<string, 'database down'>
const greeting = ok('Jane')
  .map(save)
  .map((name) => `Hello ${name}`); // SyncResult<string, 'database down'>, not an Ok holding a Result
```

An Optional is not a Result, so `ok(user).map((user) => from(user.email))` gives you a `SyncResult<SyncOptional<string>, never>`. Use `flatMap` if you want a missing email to become an `Err`. The constructors are not affected either: `ok(err('x'))` is still an `Ok` that holds an `Err`.

### Recovering

| Method | Runs on | Description |
|---|---|---|
| `recover(fn)` | `Err` | Turns the `Err` into an `Ok` with the return value of `fn`. If `fn` returns a Result, you get that Result. |
| `recoverIf(predicate, fn)` | `Err` | Same as `recover`, but only for the errors that `predicate` accepts. If `predicate` is a type guard, the recovered errors are removed from the error type. |
| `or(other)` | `Err` | Replaces the Result with `other`. |
| `orElse(fn)` | `Err` | Replaces the Result with the Result returned by `fn`. |
| `recoverDefect(fn)` | `Defect` | Turns the `Defect` into an `Ok` with the return value of `fn`, which receives the cause. If `fn` returns a Result, you get that Result. |
| `catchDefect(fn)` | `Defect` | Turns the `Defect` into an `Err` with the return value of `fn`, which receives the cause. The type of that error is added to the error type. |

Keep in mind that `recover`, `recoverIf`, `or` and `orElse` will never recover a `Defect`. Only `recoverDefect` and `catchDefect` handle those.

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

Each error class above has a `code` of its own, and yours should too. TypeScript compares classes by their shape, so two classes without properties of their own are the same type to it: `NotFound | Timeout` would become just `Timeout`, and `recoverIf(isNotFound, …)` would remove both from the error type.

### Getting the value out

| Method | Description |
|---|---|
| `isOk()`, `isErr()`, `isDefect()` | Type guards for each variant. After the check you can read `value`, `error` or `cause`. |
| `isOkAnd(predicate)`, `isErrAnd(predicate)` | Return `true` if the Result is that variant and `predicate` returns `true`. Just like `isOk()` and `isErr()`, they narrow a `SyncResult`, so you can read `value` or `error` afterwards. |
| `unwrap(message?)` | Returns the value. For an `Err` it throws an `UnwrapError` with the error as its `cause`, and the message you pass, or one that describes the error. For a `Defect` it throws the original cause. |
| `unwrapErr()` | Returns the error. For an `Ok` it throws an `UnwrapError`, and for a `Defect` it throws the original cause. |
| `unwrapOr(fallback)`, `unwrapOrElse(fn)` | Return the value, or the fallback for an `Err` or a `Defect`. To build the fallback from the error, use `recover(fn).unwrap()`: a `Defect` then still throws its cause. |
| `merge()` | Returns the value or the error. For a `Defect` it throws the original cause. |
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

`match` keeps literal return types, so `match({ ok: () => 'active', err: () => 'inactive', defect: () => 'broken' })` gives you `'active' | 'inactive' | 'broken'`, without `as const`.

An `Err` or a `Defect` doesn't carry a value type, and an `Ok` doesn't carry an error type. This means that after a type guard, you can return the narrowed Result from a function with a different value type:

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

Every callback you pass to a Result method is wrapped in a `try/catch`, and every promise it returns is caught as well. If something throws or rejects, you get back a `Defect` that holds the original error, including its stack. This means that a Result chain will never throw, and an `AsyncResult` will never reject.

There is one exception: methods that return a plain value instead of a Result (`match`, `unwrapOrElse`, `isOkAnd`, …) do not catch their callbacks. Whatever those callbacks do is up to you.

A `Defect` passes through `map`, `flatMap`, `mapErr`, `tapErr`, `recover`, `recoverIf`, `or` and `orElse` without being touched. To handle it, use `tapDefect` (for example to log it), `recoverDefect`, `catchDefect`, or the `defect` handler of `match`.

`Result.try` and `Result.fromPromise` also give you a `Defect`, unless you pass a function that turns the cause into a typed error.

```ts
import { ok } from 'lonad';

const result = ok('{').map((text) => JSON.parse(text)); // a Defect with the SyntaxError as cause

result
  .tapDefect((cause) => console.error(cause))
  .unwrapOr({});
```

## Optional

A `SyncOptional<T>` is either a `Some<T>`, which holds a value, or `None`, which holds nothing. Just like for Result, there is also an `AsyncOptional<T>`, and an `Optional<T>` that can be either one of them.

```ts
import { from, none, Optional, some } from 'lonad';

some(1); // SyncOptional<number>
some(null); // SyncOptional<null>: null is a value like any other
some(undefined); // SyncOptional<never>: undefined is always missing, so this is None
none; // SyncOptional<never>, a frozen value
from(process.env.HOME); // SyncOptional<string>: None when HOME is not set
Optional.when(process.env.DEBUG === '1', () => 'verbose'); // SyncOptional<string>
```

You can import `some`, `none` and `from` directly, or use them as `Optional.some`, `Optional.none` and `Optional.from`.

### Missing values

A `Some` never holds `undefined`. Wherever a value enters an Optional, whether through `some`, `from`, `Optional.when`, the return value of a `map` callback or a property read by `prop`, `undefined` gives you `None`. This matches how TypeScript itself marks a missing value: an optional property, `Map.get` and `Array.find` all give you `undefined`.

`null`, on the other hand, is a value like any other, so `some(1).map(() => null)` gives you `Some(null)`. This lets you tell apart a field that was never set from one that was cleared on purpose. If `null` means missing in your data, for example in a JSON response, turn it into `undefined` first, as in `from(response.deletedAt ?? undefined)`.

A callback that returns nothing gives you `None` as well, so use `tap` rather than `map` for a side effect.

Results are not treated as missing values either, so `from(err('x'))` is a `Some` holding the `Err`.

### Methods

| Method | Description |
|---|---|
| `map(fn)` | Replaces the value with the return value of `fn`. If `fn` returns `undefined`, you get `None`, and if it returns an Optional, that Optional replaces the one you called `map` on. |
| `prop(key)` | Reads a property of the value. If the property is `undefined`, you get `None`, and if it holds an Optional, that Optional replaces the one you called `prop` on. |
| `flatMap(fn)` | Replaces the Optional with the Optional returned by `fn`. |
| `filter(predicate)` | Keeps the value if `predicate` returns `true`, otherwise you get `None`. If `predicate` is a type guard, the value type is narrowed. |
| `reject(predicate)` | The opposite of `filter`. If `predicate` returns `true`, you get `None`, otherwise the value is kept. If `predicate` is a type guard, its type is removed from the value type. |
| `tap(fn)` | Runs `fn` for its side effect, and returns the Optional unchanged. |
| `or(other)`, `orElse(fn)` | Replace `None` with `other`, or with the Optional returned by `fn`. |
| `and(other)` | Replaces a `Some` with `other`. |
| `zip(other)` | Combines both values into a pair: `Some([a, b])`. If either of them is `None`, you get `None`. |
| `xor(other)` | Returns the `Some` if exactly one of the two is a `Some`, otherwise `None`. |
| `okOr(error)`, `okOrElse(fn)` | Convert the Optional to a Result: an `Ok` with the value, or an `Err` with the error for `None`. |
| `isSome()`, `isNone()` | Type guards. After `isSome()` you can read `value`. |
| `isSomeAnd(predicate)` | Returns `true` if the Optional is a `Some` and `predicate` returns `true`. Just like `isSome()`, it narrows a `SyncOptional`, so you can read `value` afterwards. |
| `unwrap(message?)` | Returns the value. For `None` it throws an `UnwrapError`. |
| `unwrapOr(fallback)`, `unwrapOrElse(fn)` | Return the value, or the fallback for `None`. |
| `toNullable()`, `toUndefined()` | Return the value, or `null` / `undefined` for `None`. Since `null` is a value, `some(null).toNullable()` also gives you `null`. Use `toUndefined()` or `match` if you need to tell it apart from `None`. |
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

Unlike Result, Optional does not catch exceptions. If a callback throws, the exception is thrown further, and if the callback of an `AsyncOptional` rejects, the `AsyncOptional` rejects as well.

If a step must not crash, convert the Optional to a Result with `okOr` or `okOrElse` first. From there on, a throw becomes a `Defect`.

## Async chains

A chain stays synchronous until one of its callbacks returns a promise, or until you pass a promise as an argument. From that point on, you have an `AsyncResult` or an `AsyncOptional`, which has the same methods.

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

The reason is that lonad does not call every callback. On an `Err`, `map` skips its callback, and on `None`, the Optional methods do the same. Lonad cannot know what a skipped callback would have returned. It can only tell whether the function is `async`, since it can check that without calling it. For an `async` function, you get an `AsyncResult` back, just like the types say. For a regular function that happens to return a promise, lonad cannot tell the difference, so you get the same sync `Err` back, while the type still says `AsyncResult`.

Awaiting the chain works in both cases. The problems start when you use the promise of a method like `unwrap` or `unwrapOr` without awaiting it:

```ts
import { err } from 'lonad';

function fetchScore(id: number): Promise<number> {
  return Promise.resolve(id * 2);
}

const result = err('not found').map(fetchScore); // AsyncResult<number, 'not found'>

await result; // works: SyncResult<number, 'not found'>
result.unwrapOr(0); // typed as Promise<number>, but you get the number 0
result.unwrap().catch(handle); // typed as a rejected promise, but unwrap throws right away
```

Once `fetchScore` is an `async` function, both lines behave exactly as their types say:

```ts
async function fetchScore(id: number): Promise<number> {
  return id * 2;
}

err('not found').map(fetchScore).unwrapOr(0); // Promise<number> that resolves to 0
```

The easiest way to never miss one is to let your linter check it for you. The `promise-function-async` rule reports every function that returns a promise without being `async`. It needs type information, so in [oxlint](https://oxc.rs/docs/guide/usage/linter/type-aware.html) you have to run it with `--type-aware`:

```json
{
  "rules": {
    "typescript/promise-function-async": "error"
  }
}
```

With [typescript-eslint](https://typescript-eslint.io/rules/promise-function-async/), the rule is called `@typescript-eslint/promise-function-async`.

The linter only checks the functions you write yourself. Functions from other libraries or from the platform, such as `fetch`, are often regular functions that return a promise. If you pass one of them to lonad by name, wrap it in an `async` arrow function:

```ts
ok(url).map(async (target) => fetch(target)); // instead of ok(url).map(fetch)
```

### Reading an async value

If you `await` an `AsyncResult`, you get a `SyncResult`, and if you `await` an `AsyncOptional`, you get a `SyncOptional`. From there on, you can use everything a sync value offers.

The methods that return a plain value (`unwrap`, `match`, `isOkAnd`, …) are available on the async types as well. They return a promise of that value instead.

The type guards (`isOk`, `isSome`, …) are not available on the async types, since a value that is still pending cannot be narrowed. You have to `await` it first. The same goes for `toJSON` and iteration.

### Functions that work with both

Use `Result<T, E>` for a function that does not care whether it gets a sync or an async Result. Every method gives you back the same kind it was called on, so at runtime the function below returns a `SyncResult` for a `SyncResult`, and an `AsyncResult` for an `AsyncResult`. Its return type stays `Result<string, E>` though, so its callers have to `await` it, even when they passed a `SyncResult`:

```ts
import { ok, type Result } from 'lonad';

declare function fetchUser(id: string): Promise<{ name: string }>;

function nameOf<E>(user: Result<{ name: string }, E>): Result<string, E> {
  return user.map((found) => found.name);
}

nameOf(ok({ name: 'Ada' })); // works with a SyncResult
nameOf(ok('42').map(fetchUser)); // and with an AsyncResult
```

Inside such a function, you can use every method that returns a Result again. To check the variant or read the value, you have to `await` the Result first. `(await user).isOk()` works, since `await` gives you a `SyncResult` in both cases. The same applies to `Optional<T>`.

On a `Result` or an `Optional` that can be either one, the methods that return a plain value give you the value or a promise of it. If you `await` it, it works in both cases.

If a callback only sometimes returns a promise, the chain can be either one as well, and you get back a `Result` or an `Optional`.

You can also `await` a value that is already sync. `await ok(1)` gives you an equal `Ok`, so a function can return either one, and its callers can always `await` the result. Since `await` gives you an equal value and not the same one, you should check for `None` with `isNone()` rather than with `=== none`.

### Promises and rejections

An `AsyncResult` and an `AsyncOptional` behave like promises, with `then`, `catch` and `finally`. They are not instances of `Promise` though, so `instanceof Promise` gives you `false`. You can return one from a function that is declared to return a `Promise<SyncResult<T, E>>`, and your linter will warn you if you forget to `await` one.

An `AsyncResult` will never reject. An `AsyncOptional` on the other hand rejects if one of its callbacks threw or rejected.

To turn a sync value into an async one, use `toAsync()`.

Lonad can only tell that a callback is async if it is an `async` function. When a plain function that returns a promise is skipped, like `map(fetchUser)` on an `Err`, the chain stays sync even though its type is async. Methods like `unwrapOr` then return the value itself instead of a promise. So you should always `await` the end of such a chain, rather than calling `then` on it.

## Result and Optional together

Wherever a method expects another Result, you can also pass it an Optional, and the other way around. They are converted like this:

| Passed to | `Some(value)` | `None` | `Ok(value)` | `Err` | `Defect` |
|---|---|---|---|---|---|
| A Result method (`flatMap`, `or`, `orElse`, `and`, `zip`, `Result.all`, `any`, `partition`) | `Ok(value)` | `Err(new NoneError())` | | | |
| An Optional method (`flatMap`, `or`, `orElse`, `and`, `zip`, `xor`, `Optional.all`, `first`, `values`) and `Optional.fromResult` | | | `Some(value)` | `None` | throws its cause |

Since a `Some` never holds `undefined`, an `Ok(undefined)`, like the one `ok()` gives you, becomes `None` on the Optional side.

A `Defect` is a bug, and an Optional does not catch, so the bug stays a crash instead of turning into a missing value.

```ts
import { from, isNoneError, ok } from 'lonad';

const cache = new Map<string, number>();

const cached = ok('answer')
  .flatMap((key) => from(cache.get(key))) // SyncResult<number, NoneError>
  .recoverIf(isNoneError, () => 42); // SyncResult<number, never>
```

If you want to convert explicitly, you can use:

- `optional.okOr(error)` or `okOrElse(fn)`, which give you a Result;
- `Optional.fromResult(result)`, which gives you an Optional (and an `AsyncOptional` for an `AsyncResult`);
- `Result.fromNullable(optional, onNullish)`, which gives you a Result with your own error for `None`.

Functions that wrap a value will never unwrap one. `ok(some(1))`, `some(ok(1))` and `ok(1).map(() => some(2))` all keep the inner value as it is.

## Collections

The functions below take a tuple, an array or, for `all` and `any`, a record. The members can be sync values, async values or promises. If any member is still pending, you get back an async value.

The members are checked in their order, and the first one that decides the outcome ends it: `Result.all` stops at the first failure, `Result.any` at the first `Ok`, `Result.validate` at the first `Defect`, `Optional.all` at the first `None` and `Optional.first` at the first `Some`. The members after it are neither awaited nor checked, so a slow one does not hold you up, and one that rejects later on is ignored. The outcome never depends on which member finishes first. A record also counts its symbol keys, and a hole in an array counts as a member that is not a Result or an Optional.

| Static | Returns |
|---|---|
| `Result.all(results)` | An `Ok` with all values, in the same shape as the input. If a member failed, you get the first `Err` or `Defect` instead, in the order of the members. |
| `Result.any(results)` | The first `Ok`. If there is none, you get the first `Defect`, and if there is none of those either, an `Err` with all errors in the same shape as the input. |
| `Result.validate(results)` | An `Ok` with all values, in the same shape as the input. If a member failed, you get an `Err` with the errors of every member that failed: an array in the order of the members for a tuple or an array, and an object with only the keys that failed for a record. A `Defect` comes first, just like in `any`. |
| `Result.partition(results)` | An object `{ ok, err, defect }` with the values, the errors and the causes of the defects, each in the order of the members. If a member is pending, you get a promise of that object. |
| `Optional.all(optionals)` | A `Some` with all values, in the same shape as the input, or `None` if one of them is `None`. |
| `Optional.first(optionals)` | The first `Some`, or `None`. |
| `Optional.values(optionals)` | A plain array with the values of every `Some`. If a member is pending, you get a promise of that array. |

```ts
import { err, from, ok, Optional, Result } from 'lonad';

Result.all([ok(1), ok('a')]); // SyncResult<[number, string], never>
Result.all({
  id: ok(1),
  name: err('missing'),
}); // SyncResult<{ id: number; name: never }, 'missing'>

Optional.values([from(1), from(undefined), from(3)]); // [1, 3]
```

Use `Result.validate` when you want to report every error at once, for example for a form or the body of a request. With a record, you get the errors by field:

```ts
import { err, ok, Result } from 'lonad';

Result.validate({
  name: ok('Ada'),
  email: err('must be an email address'),
  age: err('must be a number'),
}); // Err({ email: 'must be an email address', age: 'must be a number' })
```

## JSON

`toJSON` gives you a plain object, which `JSON.stringify` uses automatically. To turn the parsed object back into a Result or an Optional, use `fromJSON`.

```ts
import { ok, Optional, Result, some } from 'lonad';

const text = JSON.stringify(ok(1)); // '{"kind":"ok","value":1}'
const result = Result.fromJSON<number, never>(JSON.parse(text)); // SyncResult<number, never>

const optional = Optional.fromJSON<null>(JSON.parse(JSON.stringify(some(null)))); // Some(null)
```

- If the error of an `Err` or the cause of a `Defect` is an `Error`, its name, message and stack are kept. It comes back as a plain `Error` though, not as an instance of its original class, and its other properties, like a `code`, are lost.
- If your error class has a `toJSON` method, lonad leaves the error to it, just like `JSON.stringify` would. So if you want to keep a `code`, add it in `toJSON`. `fromJSON` then gives you back the object your `toJSON` returned, since only you know how to turn it back into your class.
- If you pass something that is not a serialized Result to `Result.fromJSON`, you get a `Defect` with a `TypeError`. `Optional.fromJSON` throws a `TypeError` in that case.
- Since the class of an error is lost, check a deserialized error by its `name` or by a `code` of your own, and not with `instanceof` or `isNoneError`. The same goes for a `Defect` whose cause is not an `Error`: if JSON cannot write it, like a symbol or `undefined`, the cause is lost.
- `JSON.stringify` drops a value it cannot write, like a function or a symbol. An `Ok` of such a value comes back as an `Ok` of `undefined`, and a `Some` as `None`, since a `Some` never holds `undefined`.

## Iteration

An `Ok` or a `Some` yields its value once. Every other variant yields nothing.

```ts
import { err, none, ok, some } from 'lonad';

[...ok(1)]; // [1]
[...err('failed')]; // []
[...some(1), ...none]; // [1]
```

## Checking for a Result or an Optional

With `Result.isResult` and `Optional.isOptional` you can check whether a value is a Result or an Optional. This is useful for functions that accept either a plain value or a Result. Both also recognize the async types, which `instanceof Ok` or `instanceof Some` would miss.

```ts
import { from, ok, Optional, Result, some } from 'lonad';

Result.isResult(ok(1)); // true
Result.isResult(Result.fromPromise(Promise.resolve(1))); // true
Result.isResult(some(1)); // false
Optional.isOptional(from(Promise.resolve(1))); // true
```

## Types

| Type | Description |
|---|---|
| `Result<T, E>` | Any Result, either a `SyncResult` or an `AsyncResult`. |
| `SyncResult<T, E>`, `Ok`, `Err`, `Defect` | A Result you can read right away, and its three variants. |
| `AsyncResult<T, E>` | A Result that is still pending. |
| `Optional<T>` | Any Optional, either a `SyncOptional` or an `AsyncOptional`. |
| `SyncOptional<T>`, `Some`, `None` | An Optional you can read right away, and its two variants. |
| `AsyncOptional<T>` | An Optional that is still pending. |
| `OkOf<R>`, `ErrOf<R>`, `ValueOf<O>` | The value type or error type of a Result, an Optional, their async versions, or a promise of one of them. |
| `ResultLike`, `OptionalLike` | Everything the chaining methods accept. |
| `LiftResult`, `LiftOptional`, `ModeResult`, `ModeOptional` | The return types of the methods, which are either sync or async. |
| `Defined<T>` | `T` without `undefined`. This is the type that a `Some` holds. |
| `PresentValue<T>` | `T` without `undefined`, with an Optional unwrapped. This is the type that `from` keeps. |
| `AllOk<R>`, `AllErr<R>`, `ValidateErr<R>` | The values that `Result.all` gives, the errors that `Result.any` gives, and the errors that `Result.validate` gives, each for a collection `R`. |
| `ResultJSON<T, E>`, `OptionalJSON<T>`, `ErrorJSON` | The shapes that `toJSON` returns. |
| `UnwrapError`, `NoneError`, `isNoneError` | The errors that lonad throws or creates, and the type guard for `NoneError`. |

## License

MIT
