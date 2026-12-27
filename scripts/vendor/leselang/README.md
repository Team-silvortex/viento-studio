# LeseLang JavaScript bridge

Studio uses [LeseLang 0.5.1](https://github.com/Team-silvortex/leselang/blob/7e864cd7b05cdbe26a2fa516f19ab72f2d561539/project/version.json). The registration points to the [implementation commit](https://github.com/Team-silvortex/leselang/tree/8452f423459db66140f47a055ff5073d23055693). Build both the JavaScript SDK and the registered Rust worker from that exact implementation. Its own release index still names the previous baseline.

The 39 JavaScript files are unmodified output of the official TypeScript SDK. The adjacent MIT license covers these files. The package exposes the root, Node, DOM, operations and WebAssembly entries. Studio uses the Node operations host with the external worker on protocol 4. The WebAssembly entry is a JavaScript adapter. Studio ships no Lese WebAssembly binary and does not run a second VM in the browser.

## Reproduce the package

Use a clean checkout at the recorded source revision. Run these commands at its root.

```sh
node scripts/check-version.mjs --candidate 0.5.1
npm ci --prefix packages/javascript --ignore-scripts
npm run build --prefix packages/javascript
```

Copy only the JavaScript files under `packages/javascript/dist`, preserving relative paths, and the package license. Keep tests, declarations, build dependencies and workers outside this directory. The build adds no npm runtime dependency to Studio.

`provenance.json` records the registration file separately from the source revision, compiler, build inputs and output hashes. Run `node --test scripts/tests/leselang-tool.test.mjs` in Studio to check the pin, license, full module inventory and all five entries. See the [control guide](../../../docs/LESELANG_CONTROL.md#prepare-the-local-execution-tool) for the native worker.
