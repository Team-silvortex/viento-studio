"""Check a named member of a clean assembly in a disposable native editor."""
import hashlib
import json
import os
from pathlib import Path
import re
from desktop_reference_window import ReferenceWindow
from desktop_playtest import find_game, one, read, window


def compare(ui, work):
    assert ui.label == 'crossing'
    path = 'documents/scenes/retry.json'
    member = work / path
    assert member.resolve() == member and member.is_file()
    raw = member.read_bytes()
    assert raw.count(b'        480,') == 1
    external = raw.replace(b'        480,', b'        496,')
    # At the default x=480 the menu covers the actor. Put the author edit
    # outside its right edge so a screenshot can verify it as well as a receipt.
    saved = raw.replace(b'        480,', b'        840,')
    actions = ui.report['actions']
    title = 'Sky Crossing - Second Chance'
    jump = 'Open scene source · #2 Out of health'
    row = '#2 Out of health Scene source changed · Actor data'
    recheck = 'Review target again'

    def expect(text):
        return ui.seek(text, roles=None, enabled=False)

    def status(message):
        # WebKit exposes the target and its status as one accessible section.
        ui.seek(re.compile('^' + re.escape('Build target: ' + title) + r'\s+' + re.escape(message)),
                roles=('section',), enabled=False)

    def plan():
        ui.seek('Go to Build and run', timeout=60)
        expect('Project assembly · ' + title)
        expect('documents/projects/crossing.json')
        expect('Entry scene: Sky Crossing')
        snap = expect(re.compile(r'^Snapshot: sha256:[\da-f]{64}$'))
        return ui.texts(snap)[1].split(' ', 1)[1]

    def edits(content):
        return {path: hashlib.sha256(content).hexdigest()}

    def open_source(expected):
        ui.click(jump)
        ui.seek(recheck)
        source = ui.seek('Document source', roles=('entry', 'text'))
        assert source.get_state_set().contains(ui.Atspi.StateType.FOCUSED)
        assert ui.Atspi.Text.get_text(source, 0, source.get_character_count()).encode() == expected

    def refresh_review():
        ui.click('Refresh')
        expect(re.compile(r'documents/projects/crossing\.json\Z'))
        if not ui.find('Review build plan'):
            ui.click('Actions and outputs')
        ui.click('Review build plan')
        return plan()

    def back_to_world():
        if ui.find('Back to World & objects'):
            ui.click('Back to World & objects')
        else:
            # A recheck returns to the editor that requested it.
            ui.click('Back to source')
            ui.click('World & objects')
            expect(re.compile(r'documents/projects/crossing\.json\Z'))
        ui.seek('Refresh')

    snapshots = [plan()]
    assert not ui.find(jump, enabled=False)
    back_to_world()
    # Simulate an external move in this imported copy. Leave the editor
    # catalog in place and require a verified handoff in both directions.
    registration, = [p for p in (work / 'metadata/documents').glob('*.json')
                     if json.loads(p.read_bytes()).get('sourcePath') == path]
    original = registration.read_bytes()
    assert original.count(path.encode()) == 1
    moved = member.with_name('harbor.json')
    assert not moved.exists()
    relative = str(moved.relative_to(work))
    baseline = ui.tree(work)
    relocated = {**baseline, relative: baseline[path]}
    del relocated[path]
    changed = original.replace(path.encode(), relative.encode())
    relocated[str(registration.relative_to(work))] = hashlib.sha256(changed).hexdigest()
    moves = []
    for source, destination, record, expected in [
        (member, moved, changed, relocated), (moved, member, original, baseline)
    ]:
        source.rename(destination)
        registration.write_bytes(record)
        snapshot = refresh_review()
        ui.seek('#2 Out of health Scene file moved or renamed', roles=('list item',), enabled=False)
        expect('Unchanged inputs (1)')
        assert (snapshot == snapshots[0]) == (destination == member)
        ui.trace('member-returned' if destination == member else 'member-moved')
        open_source(raw)
        ui.click(recheck)
        assert plan() == snapshot
        expect('Unchanged inputs (2)')
        assert ui.tree(work) == expected
        moves.append({'path': str(destination.relative_to(work)), 'snapshot': snapshot})
        back_to_world()
    ui.report['memberMoves'] = moves
    ui.verify_content(work)
    # An independent edit in the imported copy, never in the reference ZIP.
    member.write_bytes(external)
    snapshots.append(refresh_review())
    expect('Since the previous review')
    expect('Changed scenes (1)')
    ui.seek(row, roles=('list item',), enabled=False)
    expect('Unchanged inputs (1)')
    ui.verify_content(work, edits(external))
    ui.trace('member')
    actions.append('compare')

    open_source(external)
    ui.trace('member-source')
    actions.append('source')
    ui.key('Control_L', 'a')
    ui.paste(saved.decode())
    status('Save your changes to review this target again.')
    assert not ui.seek(recheck, enabled=False).get_state_set().contains(ui.Atspi.StateType.ENABLED)
    ui.verify_content(work, edits(external))
    ui.trace('member-draft')
    actions.append('draft')

    ui.click('Save changes')
    status('Changes saved. The plan has not been checked again.')
    ui.verify_content(work, edits(saved))
    ui.trace('member-saved')
    actions.append('save')
    ui.click(recheck)
    snapshots.append(plan())
    assert len(set(snapshots)) == 3
    ui.seek(row, roles=('list item',), enabled=False)
    expect('Unchanged inputs (1)')
    ui.trace('member-recheck')
    actions.append('recheck')
    open_source(saved)
    actions.append('reopen')
    ui.report['comparison'] = {
        'snapshots': snapshots, 'member': path,
        'sourceDigests': [edits(body)[path] for body in [raw, external, saved]],
        'draftBlocked': True, 'reopened': True,
    }
    if os.environ.get('VIENTO_TEST_SCENE_WINDOW') == '1':
        ui.click(recheck)
        assert plan() == snapshots[-1]
        expect('Unchanged inputs (2)')
        ui.trace('same-plan')
        actions.append('unchanged')
        preview(ui, snapshots[-1], member)
    return edits(saved)


def play_to_retry(ui, game):
    """Read this fixture's health bar and sprite before sending another movement."""
    view = ReferenceWindow(game)

    health = []
    backed_up = False
    for _ in range(20):
        value, x, frame = ui.wait_for(view.crossing, 'Runner and health bar or retry menu', 6)
        if not health or value != health[-1]:
            assert value == 2 - len(health), (health, value, x)
            health.append(value)
            frame.save(['edited-scene.png', 'hurt.png', 'entry.png'][value])
        if value == 0:
            return health
        if value == 1 and x <= 130:
            backed_up = True
        # Let the character leave the spikes once, then walk into them again.
        ui.key('Left' if value == 1 and not backed_up else 'Right', hold=0.15)
    raise AssertionError(('Did not reach the edited retry screen', health, x))


def preview(ui, snapshot, member):
    """Follow a second, unchanged recheck into a new build and the edited scene."""
    ui.click('Go to Build and run')
    ui.click('Build project')
    ui.click('View project details', timeout=120)
    ui.seek('Window preview', timeout=40)
    cache = Path(os.environ['XDG_CACHE_HOME']) / 'io.viento.studio/builds/editor'
    file = one(cache.glob('*/org.viento.godot4/*/build.json'))
    build, folder = read(file), file.parent
    assert build['status'] == 'succeeded' and build['snapshotId'] == snapshot
    plan = read(folder / 'snapshot.json')['plan']
    assert plan['assembly']['objectId'] == ui.target
    scene = plan['scenes'][1]
    scene_id = scene['scene']['objectId']
    assert scene['scene']['sourceRevision'] == 'sha256:' + ui.sha(member)
    generated = read(folder / 'project/scenes' / scene_id / 'scene.json')
    actor = read(member)['actors'][0]
    for row in (scene, generated):
        assert row['actors'][0]['instanceId'] == actor['instanceId']
        assert row['actors'][0]['position'] == actor['position'] == [840, 115]
    assert not list(folder.glob('sessions/*'))
    ui.report['actions'].append('build')
    ui.click('Window preview')
    session = ui.wait_for(lambda: one(folder.glob('sessions/*/session.json')), 'reviewed session', 60)
    try:
        game = ui.wait_for(lambda: window(ui), 'Godot window', 50)
        ui.focus_x(game)
        _, pid = ui.wait_for(lambda: find_game(ui.proc.pid, session.parent / 'project'), 'preview process')
        assert Path('/proc', pid, 'exe').samefile(os.environ['VIENTO_GODOT_BIN'])
        health = play_to_retry(ui, game)
        ui.key('Escape')
        ui.wait_for(lambda: read(session)['status'] in ('succeeded', 'failed', 'cancelled'), 'preview exit', 45)
        ui.wait_for(lambda: not window(ui) and not (session.parent / 'project').exists(), 'preview cleanup')
    finally:
        (ui.case / 'preview.json').write_bytes(session.read_bytes())
    assert read(session)['status'] == 'succeeded'
    ui.report['preview'] = {'memberId': scene_id, 'instanceId': actor['instanceId'],
                            'buildId': build['buildId'], 'receipt': ui.sha(session), 'health': health}
    ui.report['actions'].append('preview')
    ui.focus_x(ui.window('· Viento Studio'))
