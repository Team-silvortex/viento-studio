# Viento Studio 0.3.8

13 December 2026 · Source release

Review a saved scene or assembly, follow matching problems across files, and pick up where you left off after a repair. Studio keeps the original review target even when you edit another scene in the assembly.

## Inspect problems across files

- [Compare changes by file](PROJECT_BUILD.md#compare-changes-by-file) across two consecutive plans. Select a filename to narrow the report and its resolved history. Choose a **Remaining** or **New** count to inspect the whole group, then choose **Restore previous filters** to resume your search. Resolved locations stay read-only.
- [Switch files in the source editor](PROJECT_BUILD.md#visit-another-file-from-the-source-editor). If two scenes have a `/speed` error, search for `/speed`, open one result and choose **Next file** to visit the other scene’s first matching saved location. **F8** and **Shift+F8** still step through individual problems in the active scope.
- [Back to problems](PROJECT_BUILD.md#return-to-the-same-report) returns to the same row without running another plan. Unsaved edits block navigation. If the project, task or backend has changed, request a fresh review.

## Continue after saving

Choose **Save**, then [Review target again](PROJECT_BUILD.md#continue-after-a-repair). When the plans are comparable, Studio keeps your file, change, severity and search filters. It highlights the edited issue if it remains. Otherwise it follows the previous report order, wrapping once, before considering new issues.

For example, fixing speed might leave a color error and introduce a size error. Even if size appears first in the new report, Studio focuses **Open source** for color. Press **Enter** or **F8** to inspect it. If your selected file has no matches left and another file does, Studio offers **Next file**. Interacting with the dialog while the review runs keeps focus where you put it.

[Two-scene walkthrough](test-results/build-diagnostic-editor-files/README.md) · [Repair and recheck results](test-results/build-diagnostic-continuation/README.md)

## Read the same results through Lese

The [host-task scope](LESELANG_CONTROL.md#host-task-read-scope) now has eight read operations. The six existing signatures are unchanged.

| New operation | Result |
| --- | --- |
| [`studio.task.diagnostic_sources`](LESELANG_CONTROL.md#read-changes-by-file) | Paged counts of resolved, remaining and new issues by source path. |
| [`studio.task.source_diagnostic_indices`](LESELANG_CONTROL.md#filter-diagnostic-indices-by-source-file) | Original indices of navigable matches for one exact source path. |

Both use the existing `studio.task.read` grant. A host can [reproduce the recommendation](LESELANG_CONTROL.md#continue-after-a-saved-repair) by retaining the original issue identities and reading the new report. The host controls navigation, saving and task submission.

## Delivery

**World & objects** now waits for the initial project index before becoming available. The [source verification record](test-results/release-0.3.8/README.md) covers this release. The [last locally accepted Linux installation](STATUS.md#versions-and-delivery) remains 0.2.0. Installed desktop and mobile acceptance are separate from these source checks.
