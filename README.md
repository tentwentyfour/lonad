# Lonad

by [Florian Simon](https://github.com/floriansimon1), [Marx Jason](https://github.com/xxjasonxx1996)

*Like lodash, but for monads…*

![node](https://img.shields.io/node/v/lonad)
[![npm](https://img.shields.io/npm/v/lonad)](https://www.npmjs.com/package/lonad)

## Introduction

Lonad gives you a `Result<T, E>` and an `Optional<T>` for TypeScript. Both work the same way whether your code is sync or async, and the package has no runtime dependencies.

If you are upgrading from 0.3, have a look at [MIGRATION.md](MIGRATION.md). Every change is also listed in [CHANGELOG.md](CHANGELOG.md).

## Features

- **Typed errors** - A `Result` knows the type of its error, not only the type of its value. When you chain steps with `flatMap`, the error types of all steps are combined.
- **Automatic async** - A chain starts out synchronous. As soon as one of the callbacks returns a promise, the rest of the chain becomes async, and you can simply `await` it.
- **One type for sync and async** - A `Result<T, E>` is either a `SyncResult` or an `AsyncResult`, so a function that takes a `Result` works with both. The same goes for `Optional<T>`.
- **No crashes in a Result chain** - If a callback throws or rejects, you get back a `Defect` instead of an exception. A `Defect` is not an `Err`, so a bug can never be mistaken for an expected error.
- **No `any`** - A value typed `any`, such as the return value of `JSON.parse`, becomes `unknown` once it is inside a Result or an Optional. This forces you to narrow it before you use it.
- **A predictable `Optional`** - `map` never turns a value into `None`. Only `from`, `mapNullable` and `prop` treat `null` and `undefined` as missing.

## Table of Contents

- [Installation](#installation)
- [Getting started](#getting-started)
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

## Result

Lonad has three Result types. A `SyncResult<T, E>` is a Result you can read right away. An `AsyncResult<T, E>` is a Result that is still being computed, so you have to `await` it first. A `Result<T, E>` can be either one of them.

Use `Result<T, E>` for a function that does not care whether it gets a sync or an async Result. Every method gives you back the same kind it was called on, so the function below returns a `SyncResult` for a `SyncResult`, and an `AsyncResult` for an `AsyncResult`:

```ts
import { ok, type Result } from 'lonad';

declare function fetchUser(id: string): Promise<{ name: string }>;

function nameOf<E>(user: Result<{ name: string }, E>): Result<string, E> {
  return user.map((found) => found.name);
}

nameOf(ok({ name: 'Ada' })); // works with a SyncResult
nameOf(ok('42').map(fetchUser)); // and with an AsyncResult
```

If your own function is synchronous, it should return a `SyncResult`. This way its callers can read the value without `await`.

A `SyncResult<T, E>` is always one of these three:

| Variant | Created by | Meaning |
|---|---|---|
| `Ok<T>` | `ok(value)` | The operation succeeded, and holds a value of type `T`. |
| `Err<E>` | `err(error)` | The operation failed in a way you expected, and holds an error of type `E`. |
| `Defect` | A callback that throws, or a promise that rejects | The operation failed in a way nobody expected, for example because of a bug. It holds the original error as its `cause`. |

You can import `ok` and `err` directly, or use them as `Result.ok` and `Result.err`.

You no longer need `as const` for your errors. Lonad keeps the literal type of an error, so `err('not found')` will be typed as `SyncResult<never, 'not found'>`. The same goes for errors returned from a callback, for example `mapErr(() => 'not found')`.

If the error is an object, it will be made readonly, and its literals are kept as well: `err({ code: 'NOT_FOUND' })` is typed as `SyncResult<never, { readonly code: 'NOT_FOUND' }>`. Values on the other hand are widened as usual, so `ok('a')` is a `SyncResult<string, never>`.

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

### Creating a Result

| Static | Returns |
|---|---|
| `Result.ok(value)` / `ok(value)` | An `Ok` holding the value. |
| `Result.err(error)` / `err(error)` | An `Err` holding the error. |
| `Result.try(run, onThrow?)` | An `Ok` holding the return value of `run`. If `run` throws, you get a `Defect`, or an `Err` with the return value of `onThrow` if you passed it. If `run` is async, you get an `AsyncResult`. |
| `Result.fromPromise(promise, onReject?)` | An `AsyncResult` holding the resolved value. If the promise rejects, you get a `Defect`, or an `Err` with the return value of `onReject` if you passed it. |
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
| `map(fn)` | `Ok` | Replaces the value with the return value of `fn`. If `fn` returns a Result, it will not be flattened; use `flatMap` for that. |
| `flatMap(fn, mapError?)` | `Ok` | Replaces the Result with the Result returned by `fn`, and combines the error types of both. If you pass `mapError`, it replaces the error of the Result returned by `fn`, and only that one. |
| `and(other)` | `Ok` | Replaces the Result with `other`. |
| `zip(other)` | `Ok` | Combines the value with the value of `other` into a pair: `Ok([a, b])`. |
| `filter(predicate, onReject)` | `Ok` | Keeps the value if `predicate` returns `true`. Otherwise you get an `Err` with the return value of `onReject`. If `predicate` is a type guard, the value type is narrowed. |
| `reject(predicate, onReject)` | `Ok` | The opposite of `filter`. If `predicate` returns `true`, you get an `Err` with the return value of `onReject`, otherwise the value is kept. If `predicate` is a type guard, its type is removed from the value type. |
| `mapErr(fn)` | `Err` | Replaces the error with the return value of `fn`. |
| `tap(fn)` / `tapErr(fn)` / `tapDefect(fn)` | `Ok` / `Err` / `Defect` | Runs `fn` for its side effect, and returns the Result unchanged. |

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

### Recovering

| Method | Runs on | Description |
|---|---|---|
| `recover(fn)` | `Err` | Turns the `Err` into an `Ok` with the return value of `fn`. |
| `recoverIf(predicate, fn)` | `Err` | Same as `recover`, but only for the errors that `predicate` accepts. If `predicate` is a type guard, the recovered errors are removed from the error type. |
| `orElse(fn)` | `Err` | Replaces the Result with the Result returned by `fn`. |
| `recoverDefect(fn)` | `Defect` | Turns the `Defect` into an `Ok` with the return value of `fn`, which receives the cause. |
| `catchDefect(fn)` | `Defect` | Turns the `Defect` into an `Err` with the return value of `fn`, which receives the cause. The type of that error is added to the error type. |

Keep in mind that `recover`, `recoverIf` and `orElse` will never recover a `Defect`. Only `recoverDefect` and `catchDefect` handle those.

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

### Getting the value out

| Method | Description |
|---|---|
| `isOk()`, `isErr()`, `isDefect()` | Type guards for each variant. After the check you can read `value`, `error` or `cause`. |
| `isOkAnd(predicate)`, `isErrAnd(predicate)` | Return `true` if the Result is that variant and `predicate` returns `true`. |
| `unwrap()` | Returns the value. For an `Err` it throws an `UnwrapError` (with the error as its `cause`), and for a `Defect` it throws the original cause. |
| `unwrapErr()` | Returns the error. For an `Ok` it throws an `UnwrapError`, and for a `Defect` it throws the original cause. |
| `unwrapOr(fallback)`, `unwrapOrElse(fn)` | Return the value, or the fallback for an `Err` or a `Defect`. |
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

### Defects

Every callback you pass to a Result method is wrapped in a `try/catch`, and every promise it returns is caught as well. If something throws or rejects, you get back a `Defect` that holds the original error, including its stack. This means that a Result chain will never throw, and an `AsyncResult` will never reject.

There is one exception: methods that return a plain value instead of a Result (`match`, `unwrapOrElse`, `isOkAnd`, …) do not catch their callbacks. Whatever those callbacks do is up to you.

A `Defect` passes through `map`, `flatMap`, `mapErr`, `tapErr`, `recover`, `recoverIf` and `orElse` without being touched. To handle it, use `tapDefect` (for example to log it), `recoverDefect`, `catchDefect`, or the `defect` handler of `match`.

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
some(undefined); // SyncOptional<undefined>: Some holds any value, undefined included
none; // SyncOptional<never>, a frozen value
from(process.env.HOME); // SyncOptional<string>: None for null and undefined
Optional.when(process.env.DEBUG === '1', () => 'verbose'); // SyncOptional<string>
```

You can import `some`, `none` and `from` directly, or use them as `Optional.some`, `Optional.none` and `Optional.from`.

### Missing values

Only three functions treat `null`, `undefined` and `None` as missing, and turn them into `None`:

- `from(value)`;
- `mapNullable(fn)`, for the return value of `fn`;
- `prop(key)`, for the property it reads.

Every other method keeps the value as it is, so `some(1).map(() => undefined)` gives you `Some(undefined)`. This keeps `map` predictable, and it lets you represent a value that is present but `undefined`, for example a `Map` entry that was stored as `undefined`.

Results are not treated as missing values either: `from(err('x'))` is a `Some` holding the `Err`.

### Methods

| Method | Description |
|---|---|
| `map(fn)` | Replaces the value with the return value of `fn`. The Optional will never be turned into `None`. |
| `mapNullable(fn)` | Same as `map`, but if `fn` returns `null`, `undefined` or `None`, you get `None`. |
| `prop(key)` | Reads a property of the value. If the property is missing, you get `None`. |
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
| `isSomeAnd(predicate)` | Returns `true` if the Optional is a `Some` and `predicate` returns `true`. |
| `unwrap(message?)` | Returns the value. For `None` it throws an `UnwrapError`. |
| `unwrapOr(fallback)`, `unwrapOrElse(fn)` | Return the value, or the fallback for `None`. |
| `toNullable()`, `toUndefined()` | Return the value, or `null` / `undefined` for `None`. |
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

A few things to keep in mind:

- If you `await` an `AsyncResult`, you get a `SyncResult`, and if you `await` an `AsyncOptional`, you get a `SyncOptional`. Methods that return a plain value (`unwrap`, `match`, `isOkAnd`, …) return a promise of that value instead.
- On a `Result` or an `Optional` that can be either one, those methods give you the value or a promise of it. If you `await` it, it works in both cases.
- If a callback only sometimes returns a promise, the chain can be either one as well, and you get back a `Result` or an `Optional`.
- The type guards (`isOk`, `isSome`, …) are not available on the async types, since a value that is still pending cannot be narrowed. You have to `await` it first.
- `toJSON` and iteration are not available on the async types either.
- An `AsyncResult` will never reject. An `AsyncOptional` rejects if one of its callbacks threw or rejected.
- `toAsync()` turns a sync value into an async one.
- You can also `await` a value that is already sync: `await ok(1)` gives you an equal `Ok`. This means a function can return either one, and its callers can always `await` the result.

## Result and Optional together

Wherever a method expects another Result, you can also pass it an Optional, and the other way around. They are converted like this:

| Passed to | `Some(value)` | `None` | `Ok(value)` | `Err` / `Defect` |
|---|---|---|---|---|
| A Result method (`flatMap`, `orElse`, `and`, `zip`, `Result.all`, `any`, `partition`) | `Ok(value)` | `Err(new NoneError())` | | |
| An Optional method (`flatMap`, `or`, `orElse`, `and`, `zip`, `xor`, `Optional.all`, `first`, `values`) | | | `Some(value)` | `None` |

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

| Static | Returns |
|---|---|
| `Result.all(results)` | An `Ok` with all values, in the same shape as the input. If a member failed, you get the first `Err` or `Defect` instead, in the order of the members. |
| `Result.any(results)` | The first `Ok`. If there is none, you get the first `Defect`, and if there is none of those either, an `Err` with all errors in the same shape as the input. |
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

Optional.values([from(1), from(null), from(3)]); // [1, 3]
```

## JSON

`toJSON` gives you a plain object, which `JSON.stringify` uses automatically. To turn the parsed object back into a Result or an Optional, use `fromJSON`.

```ts
import { ok, Optional, Result, some } from 'lonad';

const text = JSON.stringify(ok(1)); // '{"kind":"ok","value":1}'
const result = Result.fromJSON<number, never>(JSON.parse(text)); // SyncResult<number, never>

const optional = Optional.fromJSON<undefined>(JSON.parse(JSON.stringify(some(undefined)))); // Some(undefined)
```

- If the cause of a `Defect` is an `Error`, its name, message and stack are kept. It comes back as a plain `Error` though, not as an instance of its original class.
- If you pass something that is not a serialized Result to `Result.fromJSON`, you get a `Defect` with a `TypeError`. `Optional.fromJSON` throws a `TypeError` in that case.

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
| `PresentValue<T>` | `T` without `null` and `undefined`, with an Optional unwrapped. This is the type that `from` keeps. |
| `ResultJSON<T, E>`, `OptionalJSON<T>`, `ErrorJSON` | The shapes that `toJSON` returns. |
| `UnwrapError`, `NoneError`, `isNoneError` | The errors that lonad throws or creates, and the type guard for `NoneError`. |

## License

MIT
