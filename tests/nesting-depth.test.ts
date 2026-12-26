/**
 * @license
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { test } from 'node:test';
import assert from 'node:assert';
import { parse } from '../src/parser.ts';

const nest = (open: string, inner: string, close: string, n: number) => open.repeat(n) + inner + close.repeat(n);

test('nesting depth: deeply nested input does not overflow the stack', () => {
  const n = 50_000;
  for (const css of [
    '('.repeat(n),
    `a { width: ${nest('calc(', '1px', ')', n)} }`,
    nest('a{', 'color:red', '}', n),
    nest('@media all{', '', '}', n),
    `${nest(':is(', 'a', ')', n)} { color: red }`,
  ]) {
    const sheet = parse(css);
    for (const rule of sheet.cssRules) assert.strictEqual(typeof rule.cssText, 'string');
  }
});

test('nesting depth: rules after a too deeply nested value are kept', () => {
  const sheet = parse(`a { --x: ${nest('(', '[}]', ')', 1000)}; color: red } b { color: blue }`);
  assert.strictEqual(sheet.cssRules.length, 2);
  assert.match(sheet.cssRules[0].cssText, /color: red/);
  assert.match(sheet.cssRules[1].cssText, /color: blue/);
});

test('nesting depth: 200 levels are preserved', () => {
  const value = nest('(', 'x', ')', 200);
  assert.ok(parse(`a { --x: ${value} }`).cssRules[0].cssText.includes(value));
});
