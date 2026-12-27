import assert from 'node:assert/strict';
import { LESELANG_PROFILE } from '../../../engine/leselang-control.mjs';

// Exercise catalog and preflight decisions without discovering a local worker.
// Execution tests use the real runtime and must never receive this adapter.
export function inspectionOnly(available) {
  return {
    describe: async () => ({ id: 'inspection-test', profile: LESELANG_PROFILE, available }),
    createHost() { assert.fail('Inspection must stop before starting a Lese VM'); },
  };
}
