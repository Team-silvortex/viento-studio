// Browser actions shared by the complete platformer path. Reads of disk
// registrations verify the identity and bytes that Studio actually saved.
import { saveOrdinaryDocument } from './ordinary-editor-save.mjs';

export function editorPorts(browser, { wait, fill, read, ...context }) {
  const { click, evaluate, ready } = browser;
  const state = "(await import('/web/modules/app-state.js')).appState";
  const savedIdle = () => wait(() => evaluate('((s) => !s.isSaving && !s.isRebuilding && !s.isLoadingSource && !s.editHasUnsavedChanges)(' + state + ')'),
    'saved editor state');
  const buildOpen = () => evaluate("document.querySelector('#projectBuildDialog')?.open");
  const closeBuild = async () => {
    if (await buildOpen()) await click('#projectBuildClose');
    await wait(async () => !await buildOpen(), 'build dialog closed');
  };
  const selectScene = async record => {
    if (!await buildOpen()) await click('#projectBuildBtn');
    const id = record.id;
    await wait(() => evaluate("Array.from(document.querySelector('#projectBuildScene').options).some(o=>o.value===" + JSON.stringify(id) + ')'),
      'scene in build catalog');
    await fill('#projectBuildScene', id);
  };
  const leaveEditor = async () => {
    await savedIdle();
    if (await evaluate(state + '.isEditing')) {
      await click('#docEditBtn');
      await wait(() => evaluate('!' + state + '.isEditing'), 'end editing');
    }
  };
  const openDocument = async record => {
    await closeBuild();
    await leaveEditor();
    const row = state + '.docs.find(d=>d.id===' + JSON.stringify(record.id) + ')';
    await wait(() => evaluate('Boolean(' + row + ')'), 'indexed ' + record.sourcePath);
    const active = JSON.stringify(await evaluate(row + '.path'));
    const button = "Array.from(document.querySelectorAll('#docList button[data-path]')).find(b=>b.dataset.path===" + active + ')';
    await wait(() => evaluate('Boolean(' + button + ')'), 'sidebar entry for ' + record.sourcePath);
    await evaluate(button + '.click()');
    await wait(() => evaluate(state + '.activePath===' + active + ' && !' + state + '.isLoadingSource'), 'sidebar selection');
    if (!await evaluate(state + '.isEditing')) await click('#docEditBtn');
    await wait(() => evaluate(state + '.isEditing && ' + state + '.activeEditSource.endsWith(' + JSON.stringify(record.sourcePath) + ')'),
      'source editing ' + record.sourcePath);
    await click('#docEditSourceModeBtn');
    await ready('#docSourceEditor');
  };
  const saveOrdinary = file => saveOrdinaryDocument({ author: context.author, click, wait, evaluate }, file);
  return { ...browser, ...context, wait, fill, read, saveOrdinary, savedIdle, openDocument, leaveEditor, closeBuild, selectScene };
}
