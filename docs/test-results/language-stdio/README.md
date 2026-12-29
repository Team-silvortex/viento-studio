# Language server pipe checks

Linux x86_64 · 2026-12-29 · working tree based on `375bff3f` (0.4.5)

The [earlier editor run](../editor-draft-guard/README.md#scope-and-checks) recorded seven failures in [source-language-ports](../../../scripts/tests/source-language-ports.test.mjs). With Node 24.21.0 the same seven failed in a restricted environment and passed on the ordinary host before the fix. A child echo probe received an immediate end of input through `process.stdin`. Reading and writing the inherited descriptors directly returned the complete UTF-8 payload, including emoji.

The [test server](../../../scripts/tests/helpers/language-stdio-fixture.mjs) now opens streams on descriptors 0 and 1. The real child process, [production channel](../../../scripts/adapters/lsp-channel.mjs), assertions, cleanup deadlines and Lese grants are unchanged. The seven checks cover a successful exchange, unsupported encoding, invalid range, premature exit, malformed frame, overlapping edits and cancellation. They check that the private source mirror is removed.

## Results

| Run | Observed result |
| --- | --- |
| Clean 0.4.5 source subset, restricted host, Node 24, all three tools enabled | 5 passed and the same 7 failed. Replacing only the test server produced 12 passes with identical test assertions and zero skips. |
| Node 24, no optional tools, restricted and ordinary hosts | 9 passed on each, 3 optional checks skipped on each |
| Restricted host, Node 22.22.1 and Node 24.21.0, TypeScript 5.7.3, rust-analyzer 0.3.3121 and clangd 19.1.2 | 12 passed on each, zero skipped |
| Restricted host, Node 24, source checks below with TypeScript 6.0.3, the same Rust and C++ tools and the Rust Lese worker | 274 passed, zero skipped |
| Ordinary host, Node 24, [language service, folder and module tests](../../TESTING.md#source-language-services) with the same tools | 48 passed, zero skipped. The folder HTTP test needs a loopback listener, which returned `EPERM` in the restricted environment. |

The runs overlap. The [Lese checks](../../../scripts/tests/source-language-lese.test.mjs) exercised permission denial, stale revisions, cancellation and formatting proposals without writing author files. Separate probes on both Node versions received the shutdown reply and observed exit code 0 after either an exit notification or end of input.

## Repeat the source checks

Set the [four absolute test paths](../../TESTING.md#source-language-services) and run from the repository root in Bash with Node 24. The server still runs in a child process when test isolation is disabled.

```bash
node --test --test-isolation=none scripts/tests/source-language-ports.test.mjs
node --test --test-isolation=none \
  scripts/tests/source-{diagnostic*,history,indentation*,language*,location*,position*,reveal,search*}.test.mjs
```

On Node 22.22.1 use `--experimental-test-isolation=none` for the focused check. Only disposable source folders were used. This run covers Linux command-line tests and excludes installed applications and other operating systems.
