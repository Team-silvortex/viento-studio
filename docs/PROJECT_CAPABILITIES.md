# Saved project capability requirements

Viento's long-term direction is a general workload IDE. Content creation and playable 2D games are the first authoring and delivery tasks; the existing 0.5.0 gates remain. Workload-specific views and execution adapters share stable project identities and domain services. A new workload package format, robotics execution and native-host integration remain separate work.

This working-tree slice makes the existing `studioProfile` v1 requirement planner observable through the local editor, HTTP, CLI and Lese. It does not introduce a persistent workload schema or change the six starter packages. See [Studio modules](STUDIO_MODULES.md), [templates](PROJECT_TEMPLATES.md) and [architecture](ARCHITECTURE.md).

## Use in the editor

Open **Project types and templates**, then expand **Project capability requirements**. This section reads saved declarations only when opened or explicitly refreshed. Each requirement shows whether it is required/optional, its API version and its registered provider status. A failed or unsupported declaration does not close the template editor. Refreshing, language changes or a delayed read must not replace the current type or template draft.

The panel distinguishes absent, valid and invalid declarations. An explicitly saved `studioProfile: null` is invalid; it does not mean that requirements were omitted. No declaration or an empty valid requirement list requests no additional capability. Required missing/version-mismatched providers prevent satisfaction; optional gaps are warnings. The original declaration remains untouched.

## Shared saved query

```sh
npm run world -- --root /absolute/workspace --command project.capabilities
npm run world -- --root /absolute/workspace --command project.capabilities \
  --revision sha256:<current-world-digest>
```

The equivalent GET is `/api/world?command=project.capabilities&expectedRevision=…`. No other query arguments are accepted. The same captured workspace and transaction fence used for ordinary World reads provide the declaration; the service never rereads a different manifest to attach a plan to an older revision. Content-hashed external edits, including equal-size changes with restored timestamps, revoke a prior World revision. Pending author recovery still blocks reads.

The result contains `format: "viento-project-capabilities"`, `schemaVersion: 1`, World ID/revision, project ID, `scope: "registered-studio-requirements"`, `hostAvailabilityVerified: false`, `profileState`, a validated `profile` or `null`, and the existing module `plan`. Malformed profile payloads are not returned. A strict data-only receipt capture rechecks identity and recomputes the registered plan; forged readiness, altered providers, diagnostics, accessors and serializers are rejected. Internal receipts have separate bounded data admission; this is not a new author-file size limit.

**Registered support is not host readiness.** The default planner reports the 24 registered modules and 46 contributions as active within its declaration registry. It does not probe tools, verify an engine, grant writes, mount views, load plugins or start jobs. Actual browser composition still applies its own injected ports/features; backend capabilities and tool identity retain their existing owners. A literature or film project can use general document editing without requesting a game runtime. A starter package ID never determines these results.

## Lese control

All three operations require the existing `studio.world.read` grant and the ordinary saved-World request envelope:

| Operation | Result |
| --- | --- |
| `studio.project.capabilities.summary()` | Complete JSON String: identity/scope/profile state, satisfaction, module, registered/requested/directory and diagnostic counts |
| `studio.project.capabilities.page(offset: 0)` | At most 16 IDs from the stable sorted union of registered and requested capabilities; subsequent offsets continue the directory |
| `studio.project.capability.summary(capability: "document.edit")` | Complete JSON String: provider or `null`, matched requirement and diagnostics, plus provenance and scope |

A requested but unregistered ID remains discoverable and returns its missing-provider diagnostic. An ID that is neither registered nor requested fails explicitly. JSON results are never truncated to fit the existing 4 KiB scalar bound. Run-local reads may share one directory; entry/callback/final World checks, cancellation and grant enforcement remain. The new reads create no proposal and invoke no publisher. The previous 23 saved-World signatures and the independent three host-task operations retain their contracts.

```leselang
fn main() = studio.project.capabilities.summary()
```

Use separate programs or the existing supported binding syntax when combining operations; the control profile is not a general application compiler. Runtime preparation and the full request envelope are documented in [Lese control](LESELANG_CONTROL.md).

## Verification and limits

The [acceptance record](test-results/project-capabilities/README.md) separates domain/HTTP/CLI checks, real Rust VM runs, normal project-settings interaction and full application regression. It preserves initial failed fixtures and later fixes. Author hashes, six starter packages, schemas, version manifests and historical evidence are independently checked.

The planner remains portable JavaScript using the existing module registry. This slice adds no Rust computation, Nuis transport, device/robotics support, persistent cache, template migration or installed-application update. Replacing the planner/host later should preserve the query, requirement and authority boundaries; timing and platform acceptance need their own evidence.
