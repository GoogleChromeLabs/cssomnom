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
import {
  parse,
  parseSelectorAST,
  getCascadedStyle,
  resolveVariables,
  CSS,
  CSSStyleSheet,
  CSSStyleValue,
  CSSNumericValue,
  CSSStyleDeclaration,
} from '../src/entry/index.ts';
import { MediaParser } from '../src/MediaParser.ts';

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

test('nesting depth: other parsing entry points do not overflow the stack', () => {
  const n = 50_000;

  const sheet = new CSSStyleSheet();
  sheet.replaceSync('('.repeat(n));
  assert.strictEqual(sheet.cssRules.length, 0);

  assert.strictEqual(typeof CSS.supports(nest('(', 'color: red', ')', n)), 'boolean');
  assert.strictEqual(parseSelectorAST(nest(':is(', 'a', ')', n))?.type, 'selector-list');
  assert.ok(Array.isArray(MediaParser.parse(nest('(', 'min-width: 1px', ')', n))));

  const unparsed = CSSStyleValue.parse('--x', '('.repeat(n));
  assert.ok(unparsed);

  assert.throws(
    () => CSSNumericValue.parse(nest('calc(', '1px', ')', n)),
    (err: unknown) => err instanceof Error && err.name === 'SyntaxError'
  );
});

const mockDiv = {
  nodeType: 1 as const,
  tagName: 'DIV',
  localName: 'div',
  attributes: [],
  getAttribute: () => null,
  parentElement: null,
  parentNode: null,
  ownerDocument: null,
  children: [],
};

test('nesting depth: deep custom property and env() chains do not overflow the stack', () => {
  const n = 5_000;

  const chainDecls = Array.from({ length: n }, (_, i) => `--v${i}: var(--v${i + 1});`).join('') + `--v${n}: red; color: var(--v0);`;
  const chainSheet = parse(`div { ${chainDecls} }`);
  const chainStyle = getCascadedStyle(mockDiv, Array.from(chainSheet.cssRules));
  assert.strictEqual(typeof chainStyle.getPropertyValue('color'), 'string');

  const fbDecls = Array.from({ length: n }, (_, i) => `--v${i}: var(--missing, var(--v${i + 1}));`).join('') + `--v${n}: blue; color: var(--v0);`;
  const fbSheet = parse(`div { ${fbDecls} }`);
  const fbStyle = getCascadedStyle(mockDiv, Array.from(fbSheet.cssRules));
  assert.strictEqual(typeof fbStyle.getPropertyValue('color'), 'string');

  const decl = new CSSStyleDeclaration();
  decl.setProperty('--x', 'env(a)');
  assert.strictEqual(resolveVariables(decl, '--x', { a: 'env(a)' }), '');
  assert.strictEqual(resolveVariables(decl, '--x', { a: 'calc(env(a))' }), '');
});

test('nesting depth: 200-step custom property chain is preserved', () => {
  const n = 200;
  const decls = Array.from({ length: n }, (_, i) => `--v${i}: var(--v${i + 1});`).join('') + `--v${n}: rgb(0, 128, 0); color: var(--v0);`;
  const sheet = parse(`div { ${decls} }`);
  const style = getCascadedStyle(mockDiv, Array.from(sheet.cssRules));
  assert.strictEqual(style.getPropertyValue('color'), 'rgb(0, 128, 0)');
});
