#!/usr/bin/env python3
"""Final, read-only, baseline-relative maintenance preservation audit.
Run only after Root explicitly freezes repository source, docs, proof README and
atlas. This never performs cleanup, repacking, tests, or repository writes.
"""
import argparse, hashlib, json, os, subprocess, sys, time, datetime
from pathlib import Path
ROOT=Path('/home/chiharukiryu/cdev/viento-studio')
SCRATCH=Path('/tmp/viento-architecture-disk-20261207')
PROOF='docs/test-results/architecture-disk-maintenance/'
ALLOWED_CHANGED={
 'desktop/README.md','desktop/clean.mjs','desktop/package-source.py',
 'docs/ARCHITECTURE.md','docs/WORKSPACE_LAYOUT.md',
 'docs/FUNCTION_ATLAS.md','docs/function-atlas.json','docs/function-atlas.mmd','docs/function-atlas.html',
 'scripts/tests/source-archive.test.mjs',
}
ALLOWED_NEW={
 'scripts/lib/build-output-layout.json','scripts/lib/build-output-policy.mjs',
 'scripts/adapters/node-build-cleanup.mjs','scripts/tests/build-cleanup-policy.test.mjs',
}
RUST_TARGETS=['crates/viento-studio-core/target','crates/viento-bevy-runtime/target','scripts/backends/bevy-rust/target','src-tauri/target']
assert len(ALLOWED_CHANGED)==10 and len(ALLOWED_NEW)==4

def sha_bytes(value):return hashlib.sha256(value).hexdigest()
def sha(path):return sha_bytes(path.read_bytes())
def load(path):return json.loads(Path(path).read_text())
def git(*arguments):return subprocess.check_output(['git',*arguments],cwd=ROOT)
def repo_paths():
 raw=git('ls-files','-co','--exclude-standard','-z')
 return {name for name in raw.decode().split('\0') if name}
def generated_paths(roots):
 files=set();links={}
 for name in roots:
  folder=ROOT/name
  if not folder.exists() and not folder.is_symlink():continue
  items=[folder] if not folder.is_dir() or folder.is_symlink() else [*folder.rglob('*')]
  for path in items:
   relative=str(path.relative_to(ROOT))
   if path.is_symlink():links[relative]=os.readlink(path)
   elif path.is_file():files.add(relative)
 return files,links

def main():
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('--confirmed-final',action='store_true')
 parser.add_argument('--config',default=str(SCRATCH/'preservation-config.json'))
 args=parser.parse_args();config=load(args.config)
 if not args.confirmed_final or not config.get('rootFinalFreezeConfirmed'):
  parser.error('Root final-freeze confirmation is required; this script intentionally does not run during preparation.')
 if any(value is None for value in config['atlasDeltas'].values()) or config['obsoleteReleaseTargetRemoved'] is None:
  parser.error('Root must confirm final atlas deltas and selected temporary-target result before running.')
 start=time.time();errors=[]
 def check(condition,message):
  if not condition:errors.append(message)
 baseline=load(SCRATCH/'baseline.json');check(len(baseline)==19419,'Unexpected maintenance baseline count')
 names=repo_paths();current={}
 for name in sorted(names):
  file=ROOT/name
  if file.is_symlink() or not file.is_file():errors.append('Non-regular source/proof path: '+name);continue
  current[name]=sha(file)
 removed=sorted(set(baseline)-names);check(not removed,'Baseline source/proof paths deleted: '+repr(removed))
 changed=sorted(name for name,digest in baseline.items() if name in current and current[name]!=digest)
 added=sorted(names-set(baseline));unexpected_changed=sorted(set(changed)-ALLOWED_CHANGED)
 unexpected_added=[name for name in added if name not in ALLOWED_NEW and not name.startswith(PROOF)]
 check(not unexpected_changed,'Unexpected baseline modifications: '+repr(unexpected_changed))
 check(not unexpected_added,'Unexpected added source files: '+repr(unexpected_added))
 check(ALLOWED_NEW <= set(added),'Required new maintenance source missing: '+repr(sorted(ALLOWED_NEW-set(added))))
 def category(predicate,expected=None):
  paths=[name for name in baseline if predicate(name)]
  bad=[name for name in paths if current.get(name)!=baseline[name]]
  check(not bad,'Preserved category changed: '+repr(bad))
  if expected is not None:check(len(paths)==expected,'Preserved category count differs from expected '+str(expected))
  return {'files':len(paths),'byteExact':not bad,'changed':bad}
 categories={
  'allPrecedingProof':category(lambda p:p.startswith('docs/test-results/'),16619),
  'precedingProjectCapabilitiesProof':category(lambda p:p.startswith('docs/test-results/project-capabilities/'),67),
  'precedingNativeJsonProof':category(lambda p:p.startswith('docs/test-results/native-json-source-query/'),92),
  'allEngineSource':category(lambda p:p.startswith('engine/'),261),
  'allWebSource':category(lambda p:p.startswith('web/'),216),
  'allCratesRustAndCargo':category(lambda p:p.startswith('crates/'),48),
  'allDesktopAndAndroidSource':category(lambda p:p.startswith('src-tauri/'),194),
  'schemas':category(lambda p:p.startswith('schemas/'),17),
  'authoredExamples':category(lambda p:p.startswith('examples/'),178),
  'authoredAssetAndTemplatePaths':category(lambda p:not p.startswith('docs/test-results/') and any(part in {'assets','templates','design-data','data-template'} for part in Path(p).parts)),
  'versionsManifestsLocksAndVendor':category(lambda p:p in {'VERSION','package.json','package-lock.json'} or p.endswith('/Cargo.toml') or p.endswith('/Cargo.lock') or p.startswith('scripts/vendor/')),
  'originalCleanupRegression':category(lambda p:p=='scripts/tests/build-cleanup.test.mjs',1),
 }

 # Existing atlas implementation/binding/boundary retain their old values and
 # exact prefixes; these are explanatory additions only, never score changes.
 old=load(SCRATCH/'atlas-before.json');atlas=load(ROOT/'docs/function-atlas.json')
 check(sha(SCRATCH/'atlas-before.json')==baseline['docs/function-atlas.json'],'Retained atlas is not the maintenance baseline')
 check(set(atlas)==set(old),'Atlas root fields changed')
 check(set(atlas['axes'])==set(old['axes']),'Atlas axes changed')
 for axis in ['architecture','maturity']:check(atlas['axes'][axis]==old['axes'][axis],'Existing atlas '+axis+' axis changed')
 delta={}
 for axis in ['function','implementation']:
  before=old['axes'][axis];after=atlas['axes'][axis]
  delta[axis]=len(after)-len(before)
  check(len(after)>=len(before),'Atlas '+axis+' axis shortened')
  for prior,next_value in zip(before,after):
   expected=dict(prior)
   if axis=='implementation' and prior['id']=='i066':
    paths=next_value.get('paths',[])
    check(paths==prior['paths']+['scripts/lib/build-output-layout.json','scripts/lib/build-output-policy.mjs','scripts/adapters/node-build-cleanup.mjs'],'i066 paths differ from the exact three confirmed appends')
    expected['paths']=paths
   elif axis=='function' and prior['id']=='delivery.generated-cleanup':
    boundary=next_value.get('boundary',[])
    check(len(boundary)==len(prior['boundary'])+1 and boundary[:len(prior['boundary'])]==prior['boundary'],'Cleanup boundary differs from the confirmed single append')
    expected['boundary']=boundary
   check(next_value==expected,'Existing atlas '+axis+' object changed beyond allowed append: '+str(prior['id']))
 for key in ['bindings','cells','evidence','dependencies','workflows']:
  before=old[key];after=atlas[key];delta[key]=len(after)-len(before)
  check(len(after)>=len(before),'Atlas '+key+' shortened')
  for index,(prior,next_value) in enumerate(zip(before,after)):
   expected=dict(prior)
   if key=='bindings' and prior['id']=='b083':
    evidence=next_value.get('evidence',[])
    check(evidence==prior['evidence']+['e'+str(i) for i in range(4167,4173)],'b083 evidence differs from the exact six confirmed appends')
    expected['evidence']=evidence
   check(next_value==expected,'Existing atlas '+key+' object changed beyond allowed append: '+str(prior.get('id',index)))
 check(delta==config['atlasDeltas'],'Atlas delta differs from confirmed final scope: '+repr(delta))
 check([item['id'] for item in atlas['evidence'][len(old['evidence']):]]==['e'+str(i) for i in range(4167,4173)],'New atlas evidence IDs differ from confirmed six records')
 for key in ['schemaVersion','legacyCoverage','priorities']:check(atlas[key]==old[key],'Atlas '+key+' changed')
 check(set(atlas['meta'])==set(old['meta']),'Atlas metadata fields changed')
 for key,value in old['meta'].items():
  check(atlas['meta'][key]==value,'Historical atlas metadata changed: '+key)
 check(set(old['sourceSnapshot'])<=set(atlas['sourceSnapshot']),'Atlas lost old sourceSnapshot paths')
 stale=[name for name,digest in atlas['sourceSnapshot'].items() if current.get(name)!=digest]
 check(not stale,'Atlas sourceSnapshot hashes stale: '+repr(stale))
 atlas_report={'delta':delta,'oldScoresExact':atlas['cells'][:len(old['cells'])]==old['cells'],
  'allowedExplanatoryFields':['axes.implementation.i066.paths','bindings.b083.evidence','axes.function.delivery.generated-cleanup.boundary','sourceSnapshot'],
  'sourceSnapshotCurrent':not stale,'counts':{'functions':len(atlas['axes']['function']),'implementations':len(atlas['axes']['implementation']),
   **{key:len(atlas[key]) for key in ['bindings','cells','evidence','dependencies','workflows']},'referencedFiles':len(atlas['sourceSnapshot'])}}

 # These ignored/generated products are explicitly retained, not removed and
 # reconstructed. Hash every kept file, links and the current test executable.
 generated_before=load(SCRATCH/'generated-preserved-before.json')
 generated_now,links_now=generated_paths(generated_before['roots'])
 check(generated_now==set(generated_before['files']),'Retained generated/dist file inventory changed')
 check(links_now==generated_before['symlinks'],'Retained generated/dist symlinks changed')
 bad_generated=[name for name,record in generated_before['files'].items() if name not in generated_now or sha(ROOT/name)!=record['sha256'] or (ROOT/name).stat().st_size!=record['bytes']]
 check(not bad_generated,'Retained generated/dist bytes changed: '+repr(bad_generated))
 native=generated_before['nativeExecutable'];native_path=Path(native['path'])
 native_exact=native_path.is_file() and sha(native_path)==native['sha256'] and native_path.stat().st_size==native['bytes']
 check(native_exact,'Current native Studio core test executable changed/removed')
 metadata=load(ROOT/'engine/studio-core.build.json')
 source_stale=[]
 for name,digest in metadata['sources'].items():
  path=ROOT/'scripts/build-studio-core.mjs' if name=='build-script' else ROOT/'crates/viento-studio-core'/name
  if sha(path)!=digest:source_stale.append(name)
 check(not source_stale,'Core source metadata stale: '+repr(source_stale))
 check(sha_bytes(json.dumps(metadata['sources'],ensure_ascii=False,separators=(',',':')).encode())==metadata['sourceHash'],'Core source aggregate metadata stale')
 check(metadata['wasmSha256']==sha(ROOT/'engine/studio-core.wasm') and metadata['bytes']==(ROOT/'engine/studio-core.wasm').stat().st_size,'Core WASM metadata stale')
 target_state={name:(ROOT/name).exists() or (ROOT/name).is_symlink() for name in RUST_TARGETS}
 check(target_state==config['rustTargetExistsAfter'],'Rust target state does not match selected cleanup result')
 old_target=Path('/tmp/viento-release-0.3.3/core-target')
 check((not old_target.exists() and not old_target.is_symlink())==config['obsoleteReleaseTargetRemoved'],'Obsolete release target removal state differs from final plan')
 generated_report={'receiptSha256':sha(SCRATCH/'generated-preserved-before.json'),'files':len(generated_before['files']),
  'symlinks':len(generated_before['symlinks']),'allBytesAndInventoriesExact':not bad_generated and generated_now==set(generated_before['files']) and links_now==generated_before['symlinks'],
  'distFiles':sum(name.startswith('dist/') for name in generated_before['files']),'distRetainedExact':not any(name.startswith('dist/') for name in bad_generated),
  'nativeExecutable':{'path':native['path'],'sha256':native['sha256'],'bytes':native['bytes'],'unchanged':native_exact},
  'rustTargetStateBefore':generated_before['targetStateBefore'],'rustTargetExistsAfter':target_state,
  'obsoleteReleaseTargetRemoved':not old_target.exists(),'coreSourceMetadataCurrent':not source_stale}

 # Git packing may change storage representation, never object identities or
 # refs, including recovery objects that are not reachable from the branch.
 object_before=(SCRATCH/'git-objects-before.txt').read_text().splitlines()
 object_now=git('cat-file','--batch-all-objects','--batch-check=%(objectname)').decode().splitlines()
 refs_before=(SCRATCH/'refs-before.txt').read_text().splitlines()
 refs_now=git('show-ref').decode().splitlines()
 check(len(object_before)==33460 and len(set(object_before))==33460,'Unexpected baseline Git object set')
 check(sorted(object_now)==sorted(object_before),'Git object IDs changed during maintenance')
 check(len(refs_before)==14,'Unexpected baseline Git ref count')
 check(sorted(refs_now)==sorted(refs_before),'Git refs changed during maintenance')
 git_report={'objects':len(object_now),'baselineObjects':len(object_before),'allObjectIdsExact':sorted(object_now)==sorted(object_before),
  'refs':len(refs_now),'allRefsExact':sorted(refs_now)==sorted(refs_before),
  'objectSetSha256':sha_bytes(('\n'.join(sorted(object_now))+'\n').encode()),
  'refSetSha256':sha_bytes(('\n'.join(sorted(refs_now))+'\n').encode()),
  'historyRewriteOrObjectDeletionClaimed':False}

 # Compact report; final proof inventory is intentionally generated by Root
 # afterwards so this receipt cannot hash or reference itself recursively.
 new_proof=[name for name in added if name.startswith(PROOF)];proof_binaries=[]
 for name in new_proof:
  with (ROOT/name).open('rb') as file:magic=file.read(4)
  if magic in [b'\x7fELF',b'\0asm']:proof_binaries.append(name)
 check(not proof_binaries,'New proof contains compiled executable/WASM: '+repr(proof_binaries))
 sizes=[(name,(ROOT/name).stat().st_size) for name in new_proof]
 drift=[name for name,digest in current.items() if not (ROOT/name).is_file() or sha(ROOT/name)!=digest]
 check(not drift,'Repository changed while preservation audit ran: '+repr(drift))
 check(repo_paths()==names,'Repository file inventory changed while audit ran')
 report={'status':'passed' if not errors else 'failed','passed':not errors,'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
  'scope':'Complete SHA-256 comparison to the captured maintenance working-tree baseline, including both accepted uncommitted native/capability slices. Generated products, dist and all Git object identities are verified separately. No full process no-use claim is made.',
  'errors':errors,'baselineFiles':len(baseline),'currentRepositoryFiles':len(names),'removedBaselinePaths':removed,
  'allowedChangedPaths':sorted(ALLOWED_CHANGED),'changedBaselinePaths':changed,'newSourcePaths':sorted(name for name in added if not name.startswith(PROOF)),
  'unexpectedChanged':unexpected_changed,'unexpectedAdded':unexpected_added,'preservedCategories':categories,
  'atlas':atlas_report,'generated':generated_report,'git':git_report,
  'newProofObserved':{'files':len(new_proof),'bytes':sum(value for _,value in sizes),'largest':sorted(sizes,key=lambda x:x[1],reverse=True)[:5],
   'compiledBinaryFiles':proof_binaries,'finalInventoryGeneratedSeparately':True},
  'sourceHashes':{name:current[name] for name in sorted(set(changed)|ALLOWED_NEW)},
  'inputRecords':{name:sha(SCRATCH/name) for name in ['baseline.json','atlas-before.json','generated-preserved-before.json','git-objects-before.txt','refs-before.txt','preservation-config.json']},
  'auditScriptSha256':sha(Path(__file__)),'seconds':time.time()-start}
 (SCRATCH/'preservation-final.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps({'passed':report['passed'],'errors':errors,'baselineFiles':len(baseline),'changed':len(changed),'newSourcePaths':len(ALLOWED_NEW),
  'oldProofFiles':categories['allPrecedingProof']['files'],'retainedGeneratedFiles':generated_report['files'],'git':git_report,'seconds':report['seconds']},ensure_ascii=False))
 return 0 if not errors else 1
if __name__=='__main__':sys.exit(main())
