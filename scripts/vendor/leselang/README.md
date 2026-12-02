# LeseLang JavaScript bridge

Unmodified JavaScript generated from the official TypeScript SDK at revision 1122a926b1aa80973dc526dc17180d39ff1fa577. The adjacent MIT LICENSE applies to these runtime modules.

The full runtime module graph is retained; no npm runtime dependencies or tests are bundled. Public entries are index.js, node/index.js, dom/index.js and operations/index.js. The Node entry requires a separately prepared Rust worker.

provenance.json records the official build command, locked compiler version, all source/build-input SHA-256 hashes and each generated runtime module hash. Rebuild from that exact clean checkout with its package-lock.json and npm ci, then npm run build --prefix packages/javascript; copy generated .js files without editing them.
