# Worked examples

These are small illustrations, not new project requirements. Use the project's own runner and conventions.

## A successful command that missed the regression

The contract says a missing port defaults to 8080, but an explicit zero requests an available port. The original implementation returns `value || 8080`.

```js
// port.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { portFor } from './port.mjs';

test('keeps explicit port zero', () => assert.equal(portFor(0), 0));
test('uses default for missing port', () => assert.equal(portFor(undefined), 8080));
```

1. **Red:** `node --test port.test.mjs` fails on the first case with actual 8080 and expected 0. The second case passes.
2. **Misleading pass:** on Node.js 26.15.1, `node --test --test-name-pattern="keeps port zero" port.test.mjs` exits successfully. The pattern misses the word “explicit”. The file passes without running the regression case.
3. **Green:** return `value ?? 8080` for this numeric or undefined input. Rerun the original command and confirm both named cases pass.

The test covers port selection, not whether a server can bind a socket.

## A compiler diagnostic that is the regression

An existing C caller uses `read_port("localhost")`. The supported one-argument declaration was accidentally replaced with `int read_port(char *host, int flags);`.

```c
/* consumer.c */
#include "api.h"
int main(void) { return read_port("localhost"); }
```

Run `clang -std=c17 -fsyntax-only consumer.c` against the affected header. The diagnostic “too few arguments” at that call demonstrates the incompatibility. A missing header would not. Restore the supported declaration `int read_port(char *host);` and rerun unchanged. A pass establishes source compatibility for that call, not linking, binary compatibility, or runtime behavior.

## An older response overwrites a newer one

The latest search must stay visible even if an older request finishes last. Use a controlled search client that lets the test complete requests independently.

1. Start search A, then B. Wait until both requests have reached the client.
2. Complete B and observe its result. Complete A and await its handling.
3. Assert that B is still visible. Seeing A instead demonstrates the bug.
4. Fix the stale update at the point where the application accepts results. Repeat the same sequence and assertion.

Don't check only the display immediately after B returns. That would pass even with the bug. This case covers one ordering, not all concurrent activity.
