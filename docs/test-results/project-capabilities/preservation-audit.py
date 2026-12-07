#!/usr/bin/env python3
"""Final read-only audit. Run only after README / atlas / author evidence freeze.

This validates baseline-relative preservation; it does not regenerate atlas,
execute tests, alter repository files, or inventory the evolving proof package.
"""
import argparse, hashlib, json, os, re, subprocess, sys, time
from pathlib import Path

ROOT = Path('/home/chiharukiryu/cdev/viento-studio')
SCRATCH = Path('/tmp/viento-project-capabilities')
PROOF = 'docs/test-results/project-capabilities/'
ALLOWED_CHANGED = {
    'README.md', 'engine/README.md',
    *('docs/' + name + '.md' for name in ['ARCHITECTURE','LESELANG_CONTROL','README','ROADMAP','STATUS','STUDIO_MODULES','WORLD_PROJECTION']),
    'docs/FUNCTION_ATLAS.md','docs/function-atlas.json','docs/function-atlas.mmd','docs/function-atlas.html',
    'engine/leselang-control.mjs','engine/leselang-control-manifest.mjs','engine/world-query.mjs',
    'scripts/adapters/node-world-projection.mjs','scripts/lib/leselang-service.mjs','scripts/world.mjs',
    'scripts/tests/dialog-harness.mjs',
    *('scripts/tests/' + name + '.test.mjs' for name in ['leselang-control','leselang-control-manifest','leselang-menu','leselang-service','leselang-source-location','leselang-task-control','topdown-collect-leselang']),
    'web/editor-layout.css','web/i18n/en.js','web/i18n/ja.js','web/modules/app-project-settings.js',
}
ALLOWED_NEW = {
    'engine/project-capabilities.mjs','web/modules/app-project-capabilities.js',
    'scripts/tests/project-capabilities.test.mjs','scripts/tests/project-capabilities-ui.test.mjs',
    'scripts/tests/leselang-project-capabilities.test.mjs','scripts/tests/project-capabilities-smoke.mjs',
    'docs/PROJECT_CAPABILITIES.md',
}
assert len(ALLOWED_CHANGED) == 31
assert len(ALLOWED_NEW) == 7

def sha_bytes(data): return hashlib.sha256(data).hexdigest()
def sha(path): return sha_bytes(path.read_bytes())
def load(path): return json.loads(Path(path).read_text())
def repo_paths():
    raw = subprocess.check_output(['git','ls-files','-co','--exclude-standard','-z'],cwd=ROOT)
    return set(raw.decode().strip('\0').split('\0')) if raw else set()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--confirmed-final', action='store_true', help='Root has explicitly frozen README, atlas and source inputs.')
    parser.add_argument('--config', default=str(SCRATCH/'preservation-config.json'))
    args = parser.parse_args()
    if not args.confirmed_final:
        parser.error('Final audit is intentionally gated until root confirms source / README / atlas freeze.')
    config = load(args.config)
    if not config.get('rootFinalFreezeConfirmed'):
        parser.error('The audit config must record root final-freeze confirmation.')
    expected_delta = config['atlasDeltas']
    if any(value is None for value in expected_delta.values()):
        parser.error('Atlas deltas must be confirmed by root before the final audit.')
    started = time.time(); errors=[]
    def check(condition, message):
        if not condition: errors.append(message)
    baseline=load(SCRATCH/'baseline.json')
    check(len(baseline)==19345,'Unexpected baseline file count')
    current_paths=repo_paths(); deleted=sorted(set(baseline)-current_paths)
    check(not deleted,'Baseline paths removed: '+repr(deleted))
    current_hashes={}
    for relative in sorted(current_paths):
        path=ROOT/relative
        if path.is_symlink() or not path.is_file():
            errors.append('Non-regular repository file: '+relative); continue
        current_hashes[relative]=sha(path)
    changed=sorted(relative for relative, value in baseline.items() if relative in current_hashes and current_hashes[relative]!=value)
    added=sorted(current_paths-set(baseline))
    unexpected_changed=sorted(set(changed)-ALLOWED_CHANGED)
    unexpected_added=sorted(relative for relative in added if relative not in ALLOWED_NEW and not relative.startswith(PROOF))
    check(not unexpected_changed,'Unexpected baseline changes: '+repr(unexpected_changed))
    check(not unexpected_added,'Unexpected new files: '+repr(unexpected_added))
    check(ALLOWED_NEW <= set(added),'Expected new source/guide paths missing: '+repr(sorted(ALLOWED_NEW-set(added))))
    proof_binary=[]
    for relative in added:
        if relative.startswith(PROOF):
            with (ROOT/relative).open('rb') as file: magic=file.read(4)
            if magic in [b'\x7fELF',b'\0asm']: proof_binary.append(relative)
    check(not proof_binary,'New proof contains ELF or WASM binaries: '+repr(proof_binary))

    def category(predicate, expected=None):
        entries=[name for name in baseline if predicate(name)]
        altered=[name for name in entries if current_hashes.get(name)!=baseline[name]]
        if expected is not None: check(len(entries)==expected, 'Unexpected preservation category count '+str(expected))
        check(not altered,'Preserved category changed: '+repr(altered))
        return {'files':len(entries),'byteExact':not altered,'changed':altered}
    categories={
        'priorProofs': category(lambda name:name.startswith('docs/test-results/'),16552),
        'precedingNativeJsonProof': category(lambda name:name.startswith('docs/test-results/native-json-source-query/'),92),
        'examples': category(lambda name:name.startswith('examples/'),178),
        'authoredAssetAndTemplatePaths': category(lambda name:any(part in {'assets','templates','design-data','data-template'} for part in Path(name).parts) and not name.startswith('docs/test-results/')),
        'schemas': category(lambda name:name.startswith('schemas/'),17),
        'desktopAndAndroidHost': category(lambda name:name.startswith('src-tauri/'),194),
        'rustSourcesAndCargo': category(lambda name:name.startswith('crates/'),48),
        'vendoredLese': category(lambda name:name.startswith('scripts/vendor/')),
        'versionsManifestsAndLocks': category(lambda name:name in {'VERSION','package.json','package-lock.json'} or name.endswith('/Cargo.toml') or name.endswith('/Cargo.lock')),
        'previousNativeAndSourceQueryModules': category(lambda name:name in {
            'engine/studio-core.mjs','engine/json-source-query-contract.mjs','engine/json-source-query.mjs',
            'engine/world-source-query.mjs','engine/diagnostic-source-locations.mjs','engine/studio-modules.mjs',
            'scripts/adapters/node-studio-core.mjs','scripts/adapters/node-build-snapshot.mjs',
            'scripts/adapters/node-execution-backends.mjs','scripts/tests/json-source-query.test.mjs',
            'scripts/tests/world-source-query.test.mjs','scripts/tests/json-source-query-smoke.mjs',
            'scripts/tests/json-source-query-profile.mjs','scripts/tests/studio-core.test.mjs'}),
    }

    # Additive atlas: every prior object and score must remain the same.
    old=load(SCRATCH/'atlas-before.json'); atlas=load(ROOT/'docs/function-atlas.json')
    check(set(atlas)==set(old),'Atlas top-level fields changed')
    check(set(atlas['axes'])==set(old['axes']),'Atlas axis names changed')
    for axis in ['architecture','maturity']:
        check(atlas['axes'][axis]==old['axes'][axis],'Existing '+axis+' axis changed')
    delta={}
    for axis in ['function','implementation']:
        a=old['axes'][axis]; b=atlas['axes'][axis]
        check(b[:len(a)]==a,'Preceding '+axis+' axis objects changed')
        delta[axis]=len(b)-len(a)
    for key in ['bindings','cells','evidence','dependencies','workflows']:
        a=old[key];b=atlas[key]
        check(b[:len(a)]==a,'Preceding atlas '+key+' changed')
        delta[key]=len(b)-len(a)
    for key in ['schemaVersion','legacyCoverage','priorities']:
        check(atlas[key]==old[key],'Preceding atlas '+key+' changed')
    check(set(atlas['meta'])==set(old['meta']),'Atlas metadata keys changed')
    for key,value in old['meta'].items():
        if key=='scope': check(atlas['meta'][key].startswith(value),'Atlas scope did not retain the old exact prefix')
        else: check(atlas['meta'][key]==value,'Historical atlas metadata changed: '+key)
    check(delta==expected_delta,'Atlas deltas do not match confirmed scope: '+repr(delta))
    check(set(old['sourceSnapshot'])<=set(atlas['sourceSnapshot']),'Atlas dropped prior sourceSnapshot paths')
    bad_refs=[name for name,digest in atlas['sourceSnapshot'].items() if current_hashes.get(name)!=digest]
    check(not bad_refs,'Atlas sourceSnapshot is stale: '+repr(bad_refs))
    atlas_review={'oldObjectsExact':True if not any('atlas' in e.lower() or 'axis' in e.lower() for e in errors) else False,
        'delta':delta,'counts':{'functions':len(atlas['axes']['function']),'implementations':len(atlas['axes']['implementation']),
        **{key:len(atlas[key]) for key in ['bindings','cells','evidence','dependencies','workflows']},'referencedFiles':len(atlas['sourceSnapshot'])},
        'sourceSnapshotCurrent':not bad_refs,
        'generatedHashes':{name:current_hashes[name] for name in ['docs/FUNCTION_ATLAS.md','docs/function-atlas.json','docs/function-atlas.mmd','docs/function-atlas.html']}}

    # The shipped core is reused exactly; no Rust or generated carrier delta.
    reused=load(SCRATCH/'reused-core.json')
    meta_path=ROOT/'engine/studio-core.build.json'; wasm_path=ROOT/'engine/studio-core.wasm'
    meta=load(meta_path); meta_hash=sha(meta_path); wasm_hash=sha(wasm_path)
    check(meta_hash==reused['metadataSha256'],'Generated core metadata differs from reused-core receipt')
    check(wasm_hash==reused['wasmSha256'],'Generated WASM differs from reused-core receipt')
    check(wasm_path.stat().st_size==reused['wasmBytes'],'Generated WASM size differs from reused-core receipt')
    check(meta['wasmSha256']==wasm_hash and meta['bytes']==wasm_path.stat().st_size,'Generated metadata does not match WASM')
    bad_core_sources=[]
    for name,digest in meta['sources'].items():
        path=ROOT/'scripts/build-studio-core.mjs' if name=='build-script' else ROOT/'crates/viento-studio-core'/name
        if sha(path)!=digest: bad_core_sources.append(name)
    check(not bad_core_sources,'Generated core source records stale: '+repr(bad_core_sources))
    serialized=json.dumps(meta['sources'],ensure_ascii=False,separators=(',',':')).encode()
    check(sha_bytes(serialized)==meta['sourceHash'],'Generated source aggregate hash differs')
    core_review={'reusedUnchanged':meta_hash==reused['metadataSha256'] and wasm_hash==reused['wasmSha256'],
        'metadataSha256':meta_hash,'wasmSha256':wasm_hash,'wasmBytes':wasm_path.stat().st_size,
        'metadataSourcesCurrent':not bad_core_sources,'sourceFiles':len(meta['sources']),
        'nativeTestsRerunClaimed':False}

    # Strip only the new Lese declarations/helpers/handlers and compare whole
    # pre-task modules, preserving all prior signatures, task scope and writers.
    before_dir=Path('/tmp/viento-project-capabilities-lese/before')
    before_hashes=load('/tmp/viento-project-capabilities-lese/before.json')
    for name,digest in before_hashes.items():
        check(sha(before_dir/name)==digest,'Lese before copy changed: '+name)
        check(baseline.get(name)==digest,'Lese before copy was not the task baseline: '+name)
    operation_lines=[
        "  operation('studio.project.capabilities.summary', {}, 'string'),\n",
        "  operation('studio.project.capabilities.page', { offset: 'integer' }, 'string_list'),\n",
        "  operation('studio.project.capability.summary', { capability: 'string' }, 'string'),\n",
    ]
    policy_lines=["  policy('"+name+"', 'read'),\n" for name in ['studio.project.capabilities.summary','studio.project.capabilities.page','studio.project.capability.summary']]
    def strip_exact(text,addition,label):
        check(text.count(addition)==1,'Added Lese block not found exactly once: '+label)
        return text.replace(addition,'',1)
    control=(ROOT/'engine/leselang-control.mjs').read_text()
    original_control=control
    for line in operation_lines: control=strip_exact(control,line,line.strip())
    check(control==(before_dir/'engine/leselang-control.mjs').read_text(),'Prior Lese control and task signatures changed')
    manifest=(ROOT/'engine/leselang-control-manifest.mjs').read_text()
    for line in policy_lines:manifest=strip_exact(manifest,line,line.strip())
    check(manifest==(before_dir/'engine/leselang-control-manifest.mjs').read_text(),'Prior Lese policies changed')
    service=(ROOT/'scripts/lib/leselang-service.mjs').read_text()
    service=strip_exact(service,"import { captureProjectCapabilities } from '../../engine/project-capabilities.mjs';\n",'capability import')
    for start,end in [
        ('        // This run owns one captured requirement plan.', '        const domainScene ='),
        ("          'studio.project.capabilities.summary':", "          'studio.world.valid':"),
    ]:
        check(service.count(start)==1 and service.count(end)==1,'Lese new block anchors changed: '+start)
        if service.count(start)==1 and service.count(end)==1:
            first=service.index(start);last=service.index(end,first)
            service=service[:first]+service[last:]
    service_exact=service==(before_dir/'scripts/lib/leselang-service.mjs').read_text()
    check(service_exact,'Prior Lese service writers / publisher / recovery / task handling changed')
    author=load(config['leseAuthorReport'])
    author_stale=[name for name,digest in author['sourceHashes'].items() if current_hashes.get(name)!=digest]
    check(not author_stale,'Final Lese author evidence is stale: '+repr(author_stale))
    before_control=(before_dir/'engine/leselang-control.mjs').read_text()
    def declarations(text,symbol):
        block=text.split('export const '+symbol+' = Object.freeze([',1)[1].split('\n]);',1)[0]
        return [line.strip() for line in block.splitlines() if line.strip()]
    old_ops=declarations(before_control,'LESELANG_OPERATIONS');new_ops=declarations(original_control,'LESELANG_OPERATIONS')
    old_tasks=declarations(before_control,'LESELANG_TASK_OPERATIONS');new_tasks=declarations(original_control,'LESELANG_TASK_OPERATIONS')
    check(len(old_ops)==23 and len(new_ops)==26 and new_ops[:23]==old_ops,'Old 23 Lese operations not an exact prefix')
    check(len(old_tasks)==3 and old_tasks==new_tasks,'Independent task declaration scope changed')
    lese_review={'oldWorldOperations':len(old_ops),'worldOperations':len(new_ops),'oldWorldPrefixExact':new_ops[:23]==old_ops,
        'taskOperations':len(old_tasks),'taskDeclarationsExact':old_tasks==new_tasks,
        'oldServiceByteExactAfterOnlyAdditionsRemoved':service_exact,'authorEvidenceCurrent':not author_stale,
        'authorReport':config['leseAuthorReport'],'authorReportSha256':sha(Path(config['leseAuthorReport']))}

    # Guard inputs one more time against a concurrent edit during this audit.
    drift=[relative for relative,digest in current_hashes.items() if not (ROOT/relative).is_file() or sha(ROOT/relative)!=digest]
    check(not drift,'Repository changed while preservation audit ran: '+repr(drift))
    check(repo_paths()==current_paths,'Repository file inventory changed while preservation audit ran')
    report={'passed':not errors,'status':'passed' if not errors else 'failed','errors':errors,
        'scope':'Read-only SHA-256 preservation relative to the captured current working tree, including the preceding uncommitted native slice. New proof inventory is generated separately after this audit.',
        'baselineFiles':len(baseline),'currentRepositoryFiles':len(current_paths),'removed':deleted,
        'allowedChangedPaths':sorted(ALLOWED_CHANGED),'changedBaselinePaths':changed,
        'addedSourceAndGuidePaths':sorted(name for name in added if not name.startswith(PROOF)),
        'newProofFilesObserved':sum(name.startswith(PROOF) for name in added),'unexpectedChanged':unexpected_changed,'unexpectedAdded':unexpected_added,
        'preservedCategories':categories,'atlas':atlas_review,'compiledCore':core_review,'lese':lese_review,
        'sourceHashes':{name:current_hashes[name] for name in sorted(set(changed)|ALLOWED_NEW)},
        'auditConfigSha256':sha(Path(args.config)),'auditScriptSha256':sha(Path(__file__)),
        'seconds':time.time()-started}
    (SCRATCH/'preservation-final.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'passed':report['passed'],'errors':errors,'baselineFiles':len(baseline),'changed':len(changed),'newSourceAndGuides':len(ALLOWED_NEW),'atlas':atlas_review['counts'],'seconds':report['seconds']},ensure_ascii=False))
    return 0 if not errors else 1
if __name__=='__main__':sys.exit(main())
