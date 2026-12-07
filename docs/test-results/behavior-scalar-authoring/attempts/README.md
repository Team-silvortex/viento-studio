# Earlier attempts

These failures are retained separately from final acceptance; they are test-driver/author-fixture corrections, not evidence of a successful run.

1. The first scalar browser route reused a behavior-JSON-only button wait while opening ordinary TXT. It timed out at `#sceneBehaviorsBtn enabled` before customizing the source. The driver now explicitly skips that behavior-only wait for TXT. Original failure log and compressed browser receipt are retained.
2. The initial native run used a custom retry source with no exported `score_goal`, `enabled` or `caption`, even though the typed form saved those three keys. The real runtime correctly rejected `score_goal` with `runtime_behavior_parameter`. The final driver adds those three explicit exports through the ordinary source editor and normal Save, then recreates the entire author workspace; no generated runtime was patched. The original window log is retained.
3. Two intermediate browser runs passed but precede the final translation/export corrections. Their redundant author workspaces/screenshots are not copied into repository evidence. The final browser receipt records final source hashes and three-language discard-all assertions; its retained author workspace is the sole native input.

Final acceptance is the parent report's final browser/native receipts. None of these attempts is added to test totals.
