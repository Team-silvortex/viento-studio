#!/usr/bin/env python3
"""Read-only final inventory; run only after the root freezes README and atlas."""
import collections, hashlib, json, pathlib, subprocess, sys, datetime
ROOT=pathlib.Path('/home/chiharukiryu/cdev/viento-studio')
BASE=pathlib.Path('/tmp/viento-json-source-query')
OUT=BASE/'preservation-final.json'
assert not OUT.exists(), 'Prior final preservation evidence is immutable.'
load=lambda p:json.loads(pathlib.Path(p).read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
baseline=load(BASE/'baseline.json'); method=load(BASE/'baseline-method.json')
oldatlas=load(BASE/'atlas-before.json'); core=load(BASE/'core-final.json')
allowed={
'crates/viento-studio-core/src/lib.rs','crates/viento-studio-core/src/scene_source.rs',
'engine/leselang-control.mjs','engine/leselang-control-manifest.mjs','engine/studio-core.mjs','engine/world-query.mjs',
'scripts/adapters/node-build-snapshot.mjs','scripts/adapters/node-execution-backends.mjs','scripts/adapters/node-world-projection.mjs',
'scripts/lib/leselang-service.mjs','scripts/world.mjs',
'scripts/tests/leselang-control.test.mjs','scripts/tests/leselang-control-manifest.test.mjs','scripts/tests/leselang-service.test.mjs',
'scripts/tests/leselang-task-control.test.mjs','scripts/tests/leselang-menu.test.mjs','scripts/tests/topdown-collect-leselang.test.mjs','scripts/tests/studio-core.test.mjs',
'docs/ARCHITECTURE.md','docs/LESELANG_CONTROL.md','docs/WORLD_PROJECTION.md','docs/STATUS.md','docs/ROADMAP.md','docs/README.md','engine/README.md',
'docs/function-atlas.json','docs/FUNCTION_ATLAS.md','docs/function-atlas.html','docs/function-atlas.mmd'}
newsource={
'crates/viento-studio-core/src/json_source_query.rs','engine/diagnostic-source-locations.mjs','engine/json-source-query-contract.mjs',
'engine/json-source-query.mjs','engine/world-source-query.mjs','scripts/tests/json-source-query.test.mjs',
'scripts/tests/json-source-query-smoke.mjs','scripts/tests/json-source-query-profile.mjs',
'scripts/tests/world-source-query.test.mjs','scripts/tests/leselang-source-location.test.mjs'}
assert len(allowed)==29 and len(newsource)==10
errors=[]
def require(condition,message):
 if not condition:errors.append(message)
def git(*args):return subprocess.check_output(['git',*args],cwd=ROOT)
head=git('rev-parse','HEAD').decode().strip(); require(head==method['head'],'HEAD changed from captured clean baseline')
require(method.get('reconciledConcurrentEdits')==[],'Unexpected baseline reconciliation')
paths=sorted(set(git('ls-files','--cached','--others','--exclude-standard','-z').decode().split('\0'))-{''})
current={}; missing=[]
for name in paths:
 try:current[name]=sha((ROOT/name).read_bytes())
 except FileNotFoundError:missing.append(name)
changed=sorted(name for name,value in baseline.items() if name in current and current[name]!=value)
deleted=sorted(set(baseline)-set(current));added=sorted(set(current)-set(baseline))
unexpected=sorted(set(changed)-allowed)
unexpectedadded=sorted(name for name in added if name not in newsource and not name.startswith('docs/test-results/native-json-source-query/'))
require(not missing,'Tracked paths missing from disk: '+str(missing));require(not deleted,'Baseline files deleted: '+str(deleted))
require(not unexpected,'Unexpected baseline modifications: '+str(unexpected));require(not unexpectedadded,'Unexpected new files: '+str(unexpectedadded))
require(set(changed)==allowed,'Allowed modifications are not the exact final 29-file set: '+str(sorted(allowed-set(changed))))
require(newsource<=set(added),'Missing expected new source files: '+str(sorted(newsource-set(added))))
categories={
'oldProof':lambda p:p.startswith('docs/test-results/'),
'exampleAuthorData':lambda p:p.startswith('examples/'),
'assetsAndMedia':lambda p:p.startswith('assets/') or pathlib.PurePosixPath(p).suffix.lower() in {'.png','.jpg','.jpeg','.gif','.webp','.svg','.mp3','.mp4','.ogg','.wav','.woff','.woff2','.ico','.icns'},
'schemas':lambda p:p.startswith('schemas/'),
'versionAndPackageManifests':lambda p:p in {'VERSION','package.json','package-lock.json','src-tauri/tauri.conf.json','src-tauri/tauri.android.conf.json'},
'cargoManifestsAndLocks':lambda p:pathlib.PurePosixPath(p).name in {'Cargo.toml','Cargo.lock'},
'nativeCarrier':lambda p:p.startswith(('src-tauri/','desktop/','mobile/')),
'leseVendor':lambda p:p.startswith('scripts/vendor/leselang/'),
'leseCarrier':lambda p:p in {'scripts/lib/leselang-runtime.mjs','scripts/lib/leselang-tool.mjs','scripts/prepare-leselang.mjs'},
'otherRustSources':lambda p:p.endswith('.rs') and p not in allowed,
}
preserved={}
for name,predicate in categories.items():
 names=[p for p in baseline if predicate(p)]; bad=[p for p in names if current.get(p)!=baseline[p]]
 require(not bad,'Preservation category '+name+' changed: '+str(bad))
 preserved[name]={'files':len(names),'byteExact':not bad,'mismatches':bad}

def oldtext(name):
 data=git('show',method['head']+':'+name);require(sha(data)==baseline[name],'Git baseline source mismatch: '+name);return data.decode()
control=(ROOT/'engine/leselang-control.mjs').read_text();oldcontrol=oldtext('engine/leselang-control.mjs')
addedop="  operation('studio.object.source_location', { object_id: 'string', property_path: 'string' }, 'string'),\n"
require(control.count(addedop)==1,'New source-location declaration is not unique')
require(control.replace(addedop,'',1)==oldcontrol,'Existing Lese control module changed beyond the appended operation')
oldops=oldcontrol.split('export const LESELANG_OPERATIONS = Object.freeze([\n',1)[1].split(']);',1)[0]
newops=control.split('export const LESELANG_OPERATIONS = Object.freeze([\n',1)[1].split(']);',1)[0]
require(len(oldops.splitlines())==22 and len(newops.splitlines())==23,'Unexpected Lese World operation count')
require(newops.startswith(oldops),'Old 22 Lese declarations are not an exact prefix')
taskblock=lambda text:text.split('export const LESELANG_TASK_OPERATIONS = Object.freeze([\n',1)[1].split(']);',1)[0]
require(taskblock(control)==taskblock(oldcontrol),'Three Lese task declarations changed')
service=(ROOT/'scripts/lib/leselang-service.mjs').read_text();oldservice=oldtext('scripts/lib/leselang-service.mjs')
start=service.index("          'studio.object.source_location': ")
end=service.index("          'studio.properties.page': ",start)
require(service[:start]+service[end:]==oldservice,'Existing Lese service changed beyond the new read handler')
publisher=service[service.index('    async apply(raw,'):];oldpublisher=oldservice[oldservice.index('    async apply(raw,'):]
require(publisher==oldpublisher,'Lese apply publisher changed')
fixturepath='scripts/tests/studio-core.test.mjs'
fixture=(ROOT/fixturepath).read_text(); oldfixture=oldtext(fixturepath)
copyline="      await fs.copyFile(new URL('../../engine/json-source-query-contract.mjs', import.meta.url), path.join(engineDirectory, 'json-source-query-contract.mjs'));\n"
require(fixture.count(copyline)==1 and fixture.replace(copyline,'',1)==oldfixture,'Isolated core fixture changed beyond copying the required new sibling contract')
lese={'oldWorldOperations':22,'newWorldOperations':23,'taskOperations':3,'oldControlReconstructedByteExact':control.replace(addedop,'',1)==oldcontrol,
'old22DeclarationPrefixSha256':sha(oldops.encode()),'taskDeclarationsSha256':sha(taskblock(control).encode()),
'oldServiceReconstructedByteExact':service[:start]+service[end:]==oldservice,'applyPublisherByteExact':publisher==oldpublisher,
'applyPublisherSha256':sha(publisher.encode())}

atlas=load(ROOT/'docs/function-atlas.json'); atlasdetails={}
require(atlas['schemaVersion']==oldatlas['schemaVersion'],'Atlas schemaVersion changed')
require(set(atlas)==set(oldatlas),'Atlas top-level fields changed')
require(set(atlas['meta'])==set(oldatlas['meta']),'Atlas meta keys changed')
for key,value in oldatlas['meta'].items():
 if key=='scope':require(atlas['meta'][key].startswith(value),'Atlas scope rewrote old scope')
 else:require(atlas['meta'][key]==value,'Atlas immutable meta changed: '+key)
require(set(atlas['axes'])==set(oldatlas['axes']),'Atlas axis keys changed')
for axis in ['architecture','maturity']:require(atlas['axes'][axis]==oldatlas['axes'][axis],'Atlas immutable axis changed: '+axis)
for label,oldvalues,newvalues,count in [
 ('functions',oldatlas['axes']['function'],atlas['axes']['function'],2),
 ('implementations',oldatlas['axes']['implementation'],atlas['axes']['implementation'],5),
 ('bindings',oldatlas['bindings'],atlas['bindings'],5),('cells',oldatlas['cells'],atlas['cells'],20),
 ('evidence',oldatlas['evidence'],atlas['evidence'],31),('dependencies',oldatlas['dependencies'],atlas['dependencies'],7),
 ('workflows',oldatlas['workflows'],atlas['workflows'],2)]:
 exact=newvalues[:len(oldvalues)]==oldvalues;delta=len(newvalues)-len(oldvalues)
 require(exact,'Atlas old objects changed: '+label);require(delta==count,'Atlas append count mismatch: '+label)
 atlasdetails[label]={'before':len(oldvalues),'after':len(newvalues),'appended':delta,'oldObjectsExact':exact}
for key in ['priorities','legacyCoverage']:require(atlas[key]==oldatlas[key],'Atlas '+key+' changed')
sourcebad=[]
for name,value in atlas['sourceSnapshot'].items():
 try:actual=sha((ROOT/name).read_bytes())
 except FileNotFoundError:actual=None
 if actual!=value:sourcebad.append(name)
require(not sourcebad,'Atlas sourceSnapshot is stale: '+str(sourcebad))
require(set(oldatlas['sourceSnapshot'])<=set(atlas['sourceSnapshot']),'Atlas sourceSnapshot removed prior paths')
atlasdetails['sourceSnapshot']={'before':len(oldatlas['sourceSnapshot']),'after':len(atlas['sourceSnapshot']),'allCurrentHashesMatch':not sourcebad}
atlasdetails['immutableMetaExact']=all(atlas['meta'][k]==v for k,v in oldatlas['meta'].items() if k!='scope')
atlasdetails['architectureMaturityPrioritiesLegacyExact']=all(atlas['axes'][k]==oldatlas['axes'][k] for k in ['architecture','maturity']) and all(atlas[k]==oldatlas[k] for k in ['priorities','legacyCoverage'])

frozenbad=[]
for name,value in core['sourceFrozen'].items():
 if sha((ROOT/name).read_bytes())!=value:frozenbad.append(name)
require(not frozenbad,'Final native source/artifact hash changed: '+str(frozenbad))
metadata=load(ROOT/'engine/studio-core.build.json');crate=ROOT/'crates/viento-studio-core'
expectedkeys={'Cargo.toml','Cargo.lock','build-script'}|{p.relative_to(crate).as_posix() for p in (crate/'src').rglob('*.rs')}
require(set(metadata['sources'])==expectedkeys,'Core metadata source inventory mismatch')
metabad=[]
for name,value in metadata['sources'].items():
 file=ROOT/'scripts/build-studio-core.mjs' if name=='build-script' else crate/name
 if sha(file.read_bytes())!=value:metabad.append(name)
require(not metabad,'Core metadata has stale source hashes: '+str(metabad))
calculatedSourceHash=sha(json.dumps(metadata['sources'],ensure_ascii=False,separators=(',',':')).encode())
require(calculatedSourceHash==metadata['sourceHash'],'Core metadata aggregate sourceHash mismatch')
wasm=(ROOT/'engine/studio-core.wasm').read_bytes();require(metadata['wasmSha256']==sha(wasm),'Core metadata WASM hash mismatch')
require(metadata['bytes']==len(wasm)==core['wasmBytes'],'Core metadata WASM size mismatch')
require(wasm.startswith(b'\0asm') and metadata['protocolVersion']==1,'Core artifact/protocol mismatch')
compiled=[]
for name in added:
 if not name.startswith('docs/test-results/native-json-source-query/'):continue
 magic=(ROOT/name).read_bytes()[:4]
 if magic in {b'\x7fELF',b'\0asm'}:compiled.append(name)
require(not compiled,'Compiled binaries copied into new proof: '+str(compiled))
proofnames=[n for n in added if n.startswith('docs/test-results/native-json-source-query/')]
proofbytes=sum((ROOT/name).stat().st_size for name in proofnames)
actualinputs={}
for label,reportfile,key in [('browser',BASE/'browser/attempt-3/browser.json','sourceAfter'),('profile',BASE/'profile/attempt-1/profile.json','sourceAfter')]:
 data=load(reportfile);bad=[name for name,value in data[key].items() if sha((ROOT/name).read_bytes())!=value]
 require(data.get('ok') is True and not bad,label+' accepted inputs changed: '+str(bad))
 actualinputs[label]={'files':len(data[key]),'allAcceptedInputsStillCurrent':not bad}
report={'format':'viento-final-preservation-audit','schemaVersion':1,'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
'passed':not errors,'readOnly':True,'testsRerun':False,'baseline':{'files':len(baseline),'sha256':sha((BASE/'baseline.json').read_bytes()),'head':head,'method':method},
'inventory':{'currentFiles':len(current),'changedExistingFiles':len(changed),'allowedExistingFiles':len(allowed),'newSourceFiles':len(newsource),
'newProofFiles':len(proofnames),'newProofBytes':proofbytes,'newFiles':len(added),'deletedFiles':deleted,'unexpectedChanged':unexpected,'unexpectedAdded':unexpectedadded,
'changedExisting':changed,'addedSource':sorted(newsource),'addedProof':proofnames},'preservedCategories':preserved,'leselang':lese,'atlas':atlasdetails,
'compiledCore':{'sourceHashesFrozen':not frozenbad,'metadataSources':len(metadata['sources']),'metadataSourcesCurrent':not metabad,
'metadataSourceHash':metadata['sourceHash'],'wasmBytes':len(wasm),'wasmSha256':sha(wasm),'metadataSha256':sha((ROOT/'engine/studio-core.build.json').read_bytes()),
'nativeBinaryNotCopied':not compiled,'coreProtocolVersion':metadata['protocolVersion']},'acceptedInputs':actualinputs,'isolatedCoreFixture':{'path':fixturepath,'onlySiblingContractCopyAdded':fixture.count(copyline)==1 and fixture.replace(copyline,'',1)==oldfixture},'errors':errors}
OUT.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'passed':report['passed'],'output':str(OUT),'changedExisting':len(changed),'newSource':len(newsource),'newProof':len(proofnames),'deleted':len(deleted),'errors':errors},ensure_ascii=False,indent=2))
sys.exit(0 if report['passed'] else 1)
