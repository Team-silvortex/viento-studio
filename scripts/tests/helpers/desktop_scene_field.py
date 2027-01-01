"""One scene occurrence in an imported project on the private Linux display."""
import hashlib
import os
from pathlib import Path
import re
from desktop_playtest import one, read


def edit_instance(ui, work):
    assert ui.label == 'crossing'
    relative = 'documents/scenes/crossing.json'
    file = work / relative
    before = file.read_bytes()
    assert before.count(b'"speed": 220') == 1
    after = before.replace(b'"speed": 220', b'"speed": 237.5')
    changed = {relative: hashlib.sha256(after).hexdigest()}
    runner = read(file)['actors'][0]
    actions = ui.report['actions']

    def text(label):
        entry = ui.seek(label, roles=('entry', 'text'))
        assert entry.get_state_set().contains(ui.Atspi.StateType.FOCUSED)
        return ui.Atspi.Text.get_text(entry, 0, entry.get_character_count()).encode()

    def choose(key):
        target = ui.seek('Build target', roles=('combo box',))
        assert target.grab_focus()
        ui.key(key)

    def instance(speed):
        ui.click(re.compile(re.escape(runner['instanceId'][:8]) + '$'), roles=('toggle button', 'button', 'push button'))
        ui.click('Edit Speed for this instance only')
        assert text('Speed (pixels/second)') == speed
        ui.seek(re.compile(re.escape(runner['instanceId'])), roles=None, enabled=False)

    ui.click('Build and run')
    choose('s')
    ui.click('Scene preview', roles=('page tab', 'push button', 'button'))
    instance(b'220')
    ui.key('Control_L', 'a')
    ui.paste('237.5')
    ui.click('Preview change')
    ui.seek('Apply to source draft')
    for speed in ['220', '237.5']:
        ui.seek(re.compile(re.escape(speed + ' · Scene value')), roles=None, enabled=False)
    ui.trace('field-review')
    actions.append('preview')
    ui.click('Apply to source draft')
    ui.seek('Save changes')
    assert text('Document source') == after
    ui.verify_content(work)
    ui.trace('field-draft')
    actions.append('draft')
    for keys, expected, action in [
        (('Control_L', 'z'), before, 'undo'),
        (('Control_L', 'Shift_L', 'z'), after, 'redo'),
    ]:
        ui.key(*keys)
        ui.wait_for(lambda: text('Document source') == expected, action)
        ui.verify_content(work)
        actions.append(action)

    ui.click('Save changes')
    ui.wait_for(lambda: file.read_bytes() == after, 'save the single speed')
    ui.verify_content(work, changed)
    actions.append('save')
    ui.click('Build and run')
    instance(b'237.5')
    ui.click('Cancel change')
    actions.append('reopen')

    ui.click('Build task', roles=('page tab', 'push button', 'button'))
    choose('p')
    ui.click('Check plan')
    ui.seek('Build project', timeout=60)
    actions.append('plan')
    ui.click('Build project')
    ui.click('View project details', timeout=120)
    ui.seek('Window preview', timeout=40)
    cache = Path(os.environ['XDG_CACHE_HOME']) / 'io.viento.studio/builds/editor'
    folder = one(cache.glob('*/org.viento.godot4/*/build.json')).parent
    build = read(folder / 'build.json')
    assert build['status'] == 'succeeded'
    plan = read(folder / 'snapshot.json')['plan']
    assert plan['assembly']['objectId'] == ui.target
    rows = []
    for scene in plan['scenes']:
        member = scene['scene']
        generated = read(folder / 'project/scenes' / member['objectId'] / 'scene.json')
        origin = work / member['sourcePath']
        assert member['sourceRevision'] == 'sha256:' + ui.sha(origin)
        for row in (scene, generated):
            assert [(actor['instanceId'], actor['speed']) for actor in row['actors']] == [
                (actor['instanceId'], actor['speed']) for actor in read(origin)['actors']]
        rows.append({'path': member['sourcePath'], 'revision': member['sourceRevision'],
                     'instanceId': generated['actors'][0]['instanceId'], 'speed': generated['actors'][0]['speed']})
    assert not list(folder.glob('sessions/*'))
    ui.report['field'] = {'path': relative, 'before': hashlib.sha256(before).hexdigest(),
                          'after': changed[relative], 'snapshot': build['snapshotId'], 'members': rows}
    ui.trace('field-built')
    actions.append('build')
    return changed
