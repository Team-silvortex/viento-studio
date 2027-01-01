"""The only file edited here belongs to the imported test library."""
import hashlib
import json
import re
import time


def review_defaults(ui, work):
    assert ui.label == 'courtyard'
    relative = 'documents/projections/player-game.json'
    scene = 'documents/scenes/level.json'
    source = (work / scene).read_bytes()
    player = json.loads(source)['actors'][0]
    assert player['useProjectionDefaults'] and 'speed' not in player
    file = work / relative
    original = file.read_bytes()
    assert original.count(b'"speed": 260') == original.count(b'"health": 100') == 1
    external = original.replace(b'"speed": 260', b'"speed": 270').replace(b'"health": 100', b'"health": 120')
    after = external.replace(b'"speed": 270', b'"speed": 315')
    digest = lambda data: hashlib.sha256(data).hexdigest()
    actions = ui.report['actions']

    def visible(label):
        return ui.seek(label, roles=None, enabled=False)

    def number(label, expected):
        # WebKit can append the current number to the accessible name.
        control = ui.seek(re.compile('^' + re.escape(label) + r'(?: [0-9]+)?$'), roles=('spin button', 'entry', 'text'))
        value = ui.Atspi.Text.get_text(control, 0, control.get_character_count()) if 'Text' in control.get_interfaces() else control.get_current_value()
        assert float(value) == expected, (label, value, expected)
        return control

    def focused_text(label):
        entry = ui.seek(label, roles=('entry', 'text'))
        assert entry.get_state_set().contains(ui.Atspi.StateType.FOCUSED)
        return ui.Atspi.Text.get_text(entry, 0, entry.get_character_count()).encode()

    def impact():
        counts = re.compile(r'Instances · (\d+) affected · (\d+) unchanged')
        summary = visible(counts)
        affected, unchanged = map(int, counts.search(ui.texts(summary)[1]).groups())
        assert (affected, unchanged) == (1, 0)
        visible(re.compile(re.escape(player['instanceId'])))
        visible(re.compile(re.escape(scene)))
        ui.seek('Save changes')
        return affected

    def preview():
        ui.click('Preview change')
        impact()

    ui.click('World & objects')
    search = ui.seek('Search objects', ['entry', 'text', 'search box'])
    assert search.grab_focus()
    time.sleep(.2)
    ui.paste(relative)
    ui.click(re.compile(re.escape(relative) + r'\Z'), roles=['toggle button', 'button'])
    ui.click('Edit projection settings')
    speed = number('Movement speed', 260)
    assert speed.grab_focus()
    ui.key('Control_L', 'a')
    ui.paste('315')
    number('Movement speed', 315)
    actions.append('inspect')
    preview()
    ui.verify_content(work)
    actions.append('preview')

    # Keep this detour inside the first review. A return must refresh it
    # automatically, without another Preview click or a scene save.
    steps = []
    edit_speed = re.compile(r'^Edit Speed for this instance only · .+ · Instance 1$')
    ui.click(edit_speed)
    inherited = focused_text('Speed (pixels/second)')
    assert inherited == b'260'
    visible(re.compile(re.escape(player['instanceId'])))
    assert not ui.find('Apply to source draft')
    ui.click('Preview change')
    ui.seek('Apply to source draft')
    visible(re.compile('260 · Inherited from projection'))
    visible(re.compile('260 · Overridden by this instance'))
    ui.verify_content(work)
    ui.trace('instance-preview')
    steps.append('preview')

    ui.click('Apply to source draft')
    back = 'Return to projection review'
    visible(re.compile(re.escape('Shared draft · ' + json.loads(original)['title'])))
    visible(re.compile('Save or undo your scene changes before returning to the projection'))
    ui.seek(back, enabled=False)
    assert not ui.find(back)
    ui.seek('Save changes')
    draft = focused_text('Document source')
    marker = b'"useProjectionDefaults": true'
    assert draft == source.replace(marker, marker + b',\n      "speed": 260', 1)
    override = json.loads(draft)['actors'][0]['speed']
    assert override == 260
    ui.verify_content(work)
    ui.trace('instance-draft')
    steps.append('draft')

    ui.key('Control_L', 'z')
    ui.wait_for(lambda: focused_text('Document source') == source, 'undo only the instance speed')
    visible(re.compile(re.escape('The preview will use the saved scene when you return. The projection is still unsaved.')))
    ui.seek(back)
    undone = focused_text('Document source')
    assert undone == source
    ui.verify_content(work)
    ui.trace('instance-undo')
    steps.append('undo')

    ui.click(back)
    visible(re.compile(re.escape('Projection draft restored. Check which instances are affected before saving.')))
    affected = impact()
    number('Movement speed', 315)
    ui.seek(edit_speed)
    ui.verify_content(work)
    ui.trace('instance-return')
    steps.append('return')

    file.write_bytes(external)
    ui.click('Save changes')
    visible(re.compile('The project changed. Your projection draft is preserved'))
    assert file.read_bytes() == external
    number('Movement speed', 315)
    actions.append('conflict')
    ui.click('Reload project')
    # WebKit reads both values as a single list item. Check their pairing.
    visible(re.compile(r'Movement speed\s+Saved · 270\s+Draft · 315'))
    number('Health', 120)
    assert not ui.find('Save changes') and not ui.find('Preview change')
    ui.trace('choice')
    ui.click('Movement speed · Keep my change')
    actions.append('choose')
    preview()
    ui.trace('impact')
    ui.verify_content(work, {relative: digest(external)})
    actions.append('review')
    ui.click('Save changes')
    visible(re.compile('Projection settings saved. Return to the object'))
    ui.click('Back to object')
    # The shared edit uses a World transaction. Check its receipt as well as
    # the author bytes, then pin both through closing the editor.
    head = '.viento/world-transactions/head.json'
    receipt = (work / head).read_bytes()
    record = json.loads(receipt)
    assert (record['format'], record['schemaVersion'], record['state']) == ('viento-transaction-receipt', 1, 'committed')
    assert all(re.fullmatch('sha256:[a-f0-9]{64}', record[k]) for k in ('baseRevision', 'revision'))
    assert record['revision'] != record['baseRevision']
    changed = {relative: digest(after), head: digest(receipt)}
    ui.verify_content(work, changed)
    actions.append('save')
    ui.click('Edit projection settings')
    number('Movement speed', 315)
    number('Health', 120)
    ui.click('Cancel change')
    ui.click('Back to editor')
    actions.append('reopen')
    ui.report['impact'] = dict(path=relative, scene=scene, instanceId=player['instanceId'],
                               visit=dict(steps=steps, inherited=int(inherited), override=override, affected=affected,
                                          source=digest(source), draft=digest(draft), undo=digest(undone)),
                               before=digest(original), external=digest(external), after=digest(after),
                               baseRevision=record['baseRevision'], revision=record['revision'])
    return changed
