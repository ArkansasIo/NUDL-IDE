// Tests for the standalone ide.html interpreter (our own code, no deps).
// Run: node --test ide.test.mjs   (from this folder)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('./ide.html', import.meta.url), 'utf8');
const m = html.match(/<script>([\s\S]*)<\/script>/);
assert.ok(m, 'ide.html must contain a script block');
assert.ok(!/src=|href="http|cdn/i.test(html.replace(/<!--[\s\S]*?-->/g, '')), 'ide.html must be dependency-free (no external src/href)');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const Noodle = ctx.Noodle;
assert.ok(Noodle && typeof Noodle.run === 'function');

const run = (src) => Noodle.run(src);
const out = (src) => { const r = run(src); assert.equal(r.error, null, r.error || ''); return [...r.output]; }; // spread: vm-realm arrays fail deepStrictEqual

test('hello / print / main auto-call', () => {
  assert.deepEqual(out('fn main() -> i64 { print("Hello, Noodle 0.3!"); return 0; }'), ['Hello, Noodle 0.3!']);
});
test('functions, typed params, precedence', () => {
  assert.deepEqual(out('fn add(a: i64, b: i64) -> i64 { return a + b; } fn main() { print(add(20, 22)); print(2 + 3 * 4); print((2 + 3) * 4); }'), ['42', '14', '20']);
});
test('loops: while, for, for-in, break/continue', () => {
  assert.deepEqual(out('fn main() { let s = 0; let i = 1; while (i <= 10) { s = s + i; i = i + 1; } print(s); }'), ['55']);
  assert.deepEqual(out('fn main() { for (let k = 0; k < 3; k = k + 1) { print(k); } for (x in [10,20]) { print(x); } }'), ['0', '1', '2', '10', '20']);
  assert.deepEqual(out('fn main() { let i = 0; while (true) { i += 1; if (i == 2) { continue; } if (i > 3) { break; } print(i); } }'), ['1', '3']);
});
test('arrays, indexing, assignment, builtins', () => {
  assert.deepEqual(out('fn main() { let a = [10,20,30,40,50]; print(a); print(a[0]); print(len(a)); print(average(a)); a[1] = 99; print(a[1]); }'),
    ['[10, 20, 30, 40, 50]', '10', '5', '30', '99']);
});
test('conditionals, recursion, strings, logic', () => {
  assert.deepEqual(out('fn fib(n: i64) -> i64 { if (n < 2) { return n; } return fib(n-1) + fib(n-2); } fn main() { print(fib(15)); print("a" + "b"); print(!true || false); }'),
    ['610', 'ab', 'false']);
});
test('top-level statements without main', () => {
  assert.deepEqual(out('let v = [10,20,30]; print(v[2]);'), ['30']);
});
test('structs, schema/data, regex, math', () => {
  assert.deepEqual(out('struct Point { x: f64; y: f64; } fn main() { let p = Point { x: 12.5, y: 24.0 }; print(p.x); }'), ['12.5']);
  assert.match(out(Noodle.EXAMPLES['Schema & data']).join('\n'), /TEMP-A/);
  assert.deepEqual(out('fn main() { print(regex.is_match("^a+$", "aaa")); print(math.sqrt(144)); }'), ['true', '12']);
});
test('errors are reported with line, not thrown', () => {
  assert.match(run('fn main() { print(10 / 0); }').error, /Division by zero \(line 1/);
  assert.match(run('fn add(a: i64, b: i64) { return a+b; } fn main() { print(add(1)); }').error, /expected 2 arguments, but received 1/);
  assert.match(run('fn main() { print(nope); }').error, /Undefined variable 'nope'/);
  assert.match(run('fn main() { print("unfinished); }').error, /Unterminated string/);
  assert.match(run('fn main() { let a = [1]; print(a[5]); }').error, /out of bounds/);
  assert.match(run('fn main() { while (true) { } }').error, /safety limit/);
  // output before the error is preserved
  const r = run('fn main() { print("before"); print(1/0); }');
  assert.deepEqual([...r.output], ['before']);
});
test('every bundled example runs (except Error demo, which must error cleanly)', () => {
  for (const [name, src] of Object.entries(Noodle.EXAMPLES)) {
    const r = run(src);
    if (name === 'Error demo') assert.match(r.error, /Division by zero/);
    else assert.equal(r.error, null, name + ': ' + r.error);
    assert.ok(r.output.length > 0, name + ' produced no output');
  }
});
