"""Desktop decision on a private interrupted writer and two independent windows."""
import os
from pathlib import Path
from desktop_playtest import find_game, one, read, window
from desktop_reference_window import ReferenceWindow


def inventory(ui, slot):
    return {file.name: (file.stat().st_ino, 'sha256:' + ui.sha(file)) for file in slot.iterdir()}


def inspect(ui, expected):
    publish = expected['action'] == 'publish'
    label = 'Restore this save' if publish else 'Acknowledge save'
    other = 'Acknowledge save' if publish else 'Restore this save'
    consent = ('I checked the version and agree to restore this save.' if publish else
               'I checked the version and agree to acknowledge the save.')
    ui.click('Review save slot')
    ui.seek('Decide later')
    ui.seek('Verified version 2 · ' + expected['candidateRevision'][7:19], roles=None, enabled=False)
    ui.seek(label, enabled=False)
    assert not ui.find(other, enabled=False)
    assert not ui.find(label)
    assert not ui.find('Play with this slot')
    assert not ui.find('Transfer a playtest save', roles=None, enabled=False)
    ui.activate('Check the save ID and digests')
    for text, field in [('Save ID ', 'commitId'), ('Save digest ', 'candidateRevision'), ('Recovery evidence ', 'evidence')]:
        ui.seek(text + expected[field], roles=None, enabled=False)
    checkbox = ui.seek(consent, roles=('check box',))
    assert not checkbox.get_state_set().contains(ui.Atspi.StateType.CHECKED)
    return label, checkbox


def play(ui, build, stage):
    """Use the same buttons and keyboard input for the save and control launches."""
    existing = set(build.glob('sessions/*/session.json'))
    loaded = stage == 'loaded'
    assert len(existing) == int(not loaded)
    ui.click('Play with this slot' if loaded else 'Window preview')
    session = ui.wait_for(lambda: one(set(build.glob('sessions/*/session.json')) - existing),
                          'new game session', 60)
    try:
        game = ui.wait_for(lambda: window(ui), 'Godot window', 50)
        ui.focus_x(game)
        _, pid = ui.wait_for(lambda: find_game(ui.proc.pid, session.parent / 'project'), 'preview process')
        assert Path('/proc', pid, 'exe').samefile(os.environ['VIENTO_GODOT_BIN'])
        # A mapped window can still be loading. Send the command once, after
        # the level or the focused menu is visible, then observe its result.
        view = ReferenceWindow(game)
        sky = ui.label == 'crossing'
        ready = (lambda: view.checkpoint(120)) if sky else view.courtyard_first_choice
        ui.wait_for(ready, 'initial position or focused start menu', 15).save(stage + '-ready.png')
        ui.focus_x(game)
        if sky:
            ui.key('c', hold=0.24)
            expected = 296 if loaded else 120
            frame = ui.wait_for(lambda: view.checkpoint(expected), 'Runner at x=' + str(expected), 10)
        else:
            ui.key('Return', hold=0.11)
            frame = ui.wait_for(lambda: view.courtyard_level(loaded), 'courtyard level after selection', 10)
        frame.save(stage + '.png')
        ui.key('Escape')
        terminal = ui.wait_for(lambda: read(session)['status'] == 'succeeded' or
                               read(session)['status'] in ('failed', 'cancelled'), 'session exit', 50)
        assert terminal and read(session)['status'] == 'succeeded'
        ui.wait_for(lambda: not window(ui) and not (session.parent / 'project').exists(), 'preview cleanup')
    finally:
        (ui.case / (stage + '.json')).write_bytes(session.read_bytes())
    record = read(session)
    ui.report['runs'].append(dict(sessionId=session.parent.name, buildId=record['buildId'],
                                  snapshotId=record['snapshotId'], receipt='sha256:' + ui.sha(session)))
    ui.report['actions'].append(stage)
    ui.focus_x(ui.window('· Viento Studio'))
    ui.seek('Review save slot')
    assert not ui.find('Play with this slot')


def recover(ui):
    expected = read(ui.case / 'expected.json')
    assert expected['action'] in ('publish', 'acknowledge') and expected['generation'] == 2
    identity = expected['identity']
    assert identity['assemblyId'] == ui.target
    parent = ui.case / 'data/io.viento.studio/preview-data/game-progress'
    slot = parent / identity['gameId'] / identity['assemblyId'] / identity['slotId']
    assert slot.resolve().is_relative_to(parent) and slot.resolve() == slot
    cache = Path(os.environ['XDG_CACHE_HOME']) / 'io.viento.studio/builds/editor'
    build = one(cache.glob('*/org.viento.godot4/*/build.json')).parent
    frozen = ui.tree(build)
    assert 'build.json' in frozen
    before = inventory(ui, slot)
    assert '.progress.lock' in before
    candidate = expected['candidateRevision']
    pending = expected['action'] == 'publish'
    assert before['progress.json'][1] == (expected['previous'] if pending else candidate)
    candidate_file = one(name for name, (_, revision) in before.items() if revision == candidate)
    assert candidate_file and (candidate_file.endswith('.tmp') if pending else candidate_file == 'progress.json')
    assert read(slot / candidate_file)['commitId'] == expected['commitId']
    ui.activate('Playtest with saves')
    ui.choose_json('Choose save profile (JSON)', ui.case / 'profile.json')
    ui.report['actions'].append('profile')
    _, consent = inspect(ui, expected)
    ui.action(consent)
    ui.seek('Restore this save' if pending else 'Acknowledge save')
    ui.click('Decide later')
    ui.seek('Review save slot')
    ui.wait_for(lambda: not ui.find('Decide later', enabled=False), 'dismiss recovery')
    assert inventory(ui, slot) == before
    assert not ui.find('Play with this slot')
    ui.report['actions'].append('deferred')
    label, consent = inspect(ui, expected)
    assert inventory(ui, slot) == before
    ui.report['actions'].append('rechecked')
    ui.action(consent)
    ui.seek(label)
    ui.trace('decision')
    ui.click(label)
    ui.wait_for(lambda: not (slot / '.progress.lock').exists(), 'release recovery lock')
    ui.seek('Review save slot')
    after = inventory(ui, slot)
    assert after == {'progress.json': before[candidate_file]}, (after, before)
    ui.click('Review save slot')
    ui.seek('Play with this slot')
    assert not ui.find('Decide later', enabled=False)
    ui.trace('recovered')
    ui.report['actions'].append('recovered')
    ui.report['runs'] = []
    play(ui, build, 'loaded')
    assert inventory(ui, slot) == after
    play(ui, build, 'ordinary')
    assert inventory(ui, slot) == after
    assert {name: ui.sha(build / name) for name in frozen} == frozen
    ui.report.update(frozenFiles=len(frozen), candidateInodeKept=True, slotUnchangedDuringPlay=True)
