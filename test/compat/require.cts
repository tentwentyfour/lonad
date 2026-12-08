import {
  ok,
  type SyncResult,
} from 'lonad';

import type {
  Equal,
  Expect,
} from './assert.js';

export const required = ok(1).map((value) => `${value}`);

export type RequireChecks = [
  Expect<Equal<typeof required, SyncResult<string, never>>>,
];
