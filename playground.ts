import {
  err,
  from,
  None,
  none,
  ok,
  Optional,
  Result,
  some,
} from '#lonad/index';
import { defect } from '#lonad/result/result-core';

const parsed = Result.try(() => JSON.parse('{"answer":"123"}'))
  .filter((value) => typeof value === 'object' && value !== null && 'answer' in value, () => 'Missing answer property')
  .map(async (value) => value.answer)
  .filter((answer) => typeof answer === 'number', () => 'Invalid answer type')
  .recoverIf((error) => error === 'Missing answer property', () => 0)
  .recoverIf((error) => error === 'Invalid answer type', () => 5);

console.log(await parsed);

const pending = ok(1).map(async (value) => value + 1);

console.log(await pending);

console.log(Optional.values([some(1), none, from(null)]), err('failed'));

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
} // Result<number, InvalidArgument | InvalidAge>

const label = parseAge("8")
  .map((age) => `${age} years`)

console.log(label);

type Employee = {
  id: string;
  name: string;
  age: number;
}

type Company = {
  name: string;
  employees: Employee[];
}

function findEmployee(id: string) {
  return Result.fromNullable(id, () => '10 - employee not found')
  .filter(
    (id) => typeof id === 'string' && id.trim() !== '',
    () => '11 - Invalid employee ID'
  )
  .map((id) => ({ id, name: 'John Doe', age: 30 }) as Employee)
}

function findCompany(employee: Employee) {
  return Result.fromNullable(employee, () => '12 - company not found')
    .map((employee) => ({ name: 'Acme Corp', employees: [employee] } as Company))
    .filter(
      (company) => company.employees.length > 0,
      () => '13 - company has no employees'
    )
}

const company = Result.fromNullable(5, () => '09 - no id')
  .map(String)
  .flatMap(findEmployee, (cause) => new Error("Failed to find employee", { cause }))
  .flatMap(findCompany, (cause) => new Error("Failed to find company", { cause }));

console.log(company);

type Context = {
  params: Record<string, string | undefined>;
}

type Person = {
  id: string;
  role: 'admin' | 'employee';
}

type Timetable = {
  month: string;
  locked: boolean;
  hours: number;
}

class Response<T extends number> {
  readonly status: number;
  readonly cause?: string;

  constructor(status: number, cause?: string) {
    this.status = status;
    if (cause) {
      this.cause = cause;
    }
  }

  static badRequest(cause?: string): Response<400> {
    return new Response(400, cause);
  }

  static forbidden(cause?: string): Response<403> {
    return new Response(403, cause);
  }

  static notFound(cause?: string): Response<404> {
    return new Response(404, cause);
  }

  static serverError(cause?: string): Response<500> {
    return new Response(500, cause);
  }
}

const Parameters = {
  get(context: Context, name: string) {
    return from(context.params[name])
  },
};

const PersonRepository = {
  async getById(id: string) {
    return id === '000000000000000000000001'
      ? ok({ id, role: 'admin' } as Person)
      : err('employee not found');
  },
};

const TimetableRepository = {
  async getMonth(month: string) {
    return month === '2026-13'
      ? err('database-error')
      : ok({ month, locked: month < '2026-12', hours: 160 });
  },
};

function isValidObjectId(id: string): boolean {
  return /^[\da-f]{24}$/.test(id);
}

function canEditTimetable(person: Person): boolean {
  return person.role === 'admin';
}

function applyOperation(timetable: Timetable): Timetable {
  return { ...timetable, hours: timetable.hours + 8 };
}

function updateTimetable(context: Context) {
  return Result.fromNullable(Parameters.get(context, 'employee'), Response.badRequest)
    .filter(isValidObjectId, Response.badRequest)
    .flatMap(PersonRepository.getById, Response.notFound)
    .filter(canEditTimetable, () => Response.forbidden())
    .flatMap(() => Parameters.get(context, 'month'), () => Response.badRequest())
    .flatMap((month) => TimetableRepository.getMonth(month), () => Response.serverError())
    .filter((timetable) => !timetable.locked, () => Response.forbidden())
    .map(applyOperation);
}

const contexts: Context[] = [
  { params: { employee: '000000000000000000000001', month: '2026-12' } },
  { params: { month: '2026-12' } },
  { params: { employee: 'nope', month: '2026-12' } },
  { params: { employee: '000000000000000000000002', month: '2026-12' } },
  { params: { employee: '000000000000000000000001' } },
  { params: { employee: '000000000000000000000001', month: '2026-13' } },
  { params: { employee: '000000000000000000000001', month: '2026-11' } },
];

function identity<T>(value: T): T {
  const rng = Math.random();

  if (rng < 0.5) {
    throw new Error('random failure');
  }

  return value;
}

// await Result.all(contexts.map(updateTimetable));

for (const context of contexts) {
  console.log(await updateTimetable(context));
}

function same<T, E>(result: Result<T, E>) {
  return result.map(identity);
}

function notSame<T, E>(result: Result<T, E>) {
  return result.map(identity);
}

const e = (await same(notSame(ok({}).toAsync()))).unwrap();

console.log(e);

function check(flag: boolean) { return flag ? ok(1) : err('x'); }

const result = check(true).map((n) => n + 1);
