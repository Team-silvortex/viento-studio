from pathlib import Path
import hashlib,json,gzip,datetime,subprocess
r=Path('/home/chiharukiryu/cdev/viento-studio');s=Path('/tmp/viento-json-source-query');p=r/'docs/test-results/native-json-source-query'
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
read=lambda name:json.loads((p/name).read_text())
app=read('application-result.json');assert app['status']=='passed' and not app['changedInputs'] and app['counts']['fail']==0
initial=read('application-initial-result.json');assert initial['status']=='failed' and initial['counts']['fail']==1 and not initial['changedInputs']
assert hashlib.sha256(gzip.decompress((p/'application-initial.log.gz').read_bytes())).hexdigest()==initial['logSha256']
fixture=(p/'loader-fixture-final.log').read_text();assert '# tests 35\n' in fixture and '# pass 35\n' in fixture and '# fail 0\n' in fixture and '# skipped 0\n' in fixture
diff=subprocess.run(['git','diff','--check'],cwd=r,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
(p/'diff-check-final.log').write_bytes(diff.stdout);assert diff.returncode==0,diff.stdout.decode()
inputs=read('application-inputs-before.json');bad=[f for f,v in inputs.items() if sha(r/f)!=v];assert not bad
assert hashlib.sha256(gzip.decompress((p/'application-check.log.gz').read_bytes())).hexdigest()==app['logSha256']
core=read('core-final.json');assert core['status']=='passed';assert all(sha(r/f)==v for f,v in core['sourceFrozen'].items())
assert core['rustTests']['pass']==425 and core['rustTests']['fail']==0 and core['nodeTests']['pass']==13
browser=read('browser/attempt-3/browser.json');assert browser['ok'] is True and browser['assertions']==63 and not browser['errors'];assert browser['sourceBefore']==browser['sourceAfter']
assert all(sha(r/f)==v for f,v in browser['sourceAfter'].items())
profile=read('profile/attempt-1/profile.json');assert profile['ok'] is True and len(profile['cases'])==12 and all(x['equivalent'] and x['wasmOverGenericMeanRatio']>1 for x in profile['cases'])
assert profile['sourceBefore']==profile['sourceAfter'] and all(sha(r/f)==v for f,v in profile['sourceAfter'].items())
assert sha(Path(core['binary']))==profile['nativeBinarySha256']
godot=read('godot-regression/browser.json');assert godot['ok'] is True and godot['window']['ok'] is True
preservation=read('preservation-final.json');assert preservation['passed'] is True and not preservation['errors']
links=read('doc-links.json');assert links['status']=='passed' and not links['errors']
assert all(sha(r/f)==v for f,v in links['inputSha256'].items())
atlas=read('atlas-check-final.json');assert atlas['status']=='passed' and all(sha(r/f)==v for f,v in atlas['inputSha256'].items())
for name in ['review-core.json','review-docs.json']:
 record=read(name);assert record['status']=='reviewed' and not record['pendingFindings']
for f,v in read('review-docs.json')['sourceHashes'].items():
 if f!='docs/test-results/native-json-source-query/README.md':assert sha(r/f)==v
assert not read('acceptance/review-host-final.json')['openFindings']
assert read('review-host.json')['status']=='passed' and not read('review-host.json')['findings']
for f in p.rglob('*.json'):
 if f.name in ['verification.json','inventory.json']:continue
 value=json.loads(f.read_text());assert not isinstance(value,dict) or value.get('status')!='pending',f
report={'status':'passed','checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'scope':'Working-tree native/WASM source domain, saved-source service and actual source HTTP editor/control; not installed Tauri/Android or a full native Studio host.',
 'application':{'counts':app['counts'],'guardedInputs':len(inputs),'changedSinceRun':bad,'nativeStudioCore':app['nativeStudioCoreConfigured'],'nativeLeseVM':app['nativeLeseWorkerConfigured']},
 'core':{'rust':core['rustTests'],'node':core['nodeTests'],'allSourceGeneratedHashesCurrent':True,'nativeBinarySha256':profile['nativeBinarySha256']},
 'browser':{'assertions':63,'sourceFiles':len(browser['sourceAfter']),'errors':browser['errors'],'frozen':True},
 'realGodot':{'ok':True,'window':godot['window'],'scope':'Source HTTP editor plus real headless and graphical Godot; renderer identity is not a performance acceptance.'},
 'performance':{'equivalentCases':12,'warmWasmSlowerCases':12,'meanRatioRange':[min(x['wasmOverGenericMeanRatio'] for x in profile['cases']),max(x['wasmOverGenericMeanRatio'] for x in profile['cases'])],'nativeProfile':'debug binary, pipe/startup inclusive; not release-native throughput','speedupClaim':False},
 'preservation':{'passed':True,'oldProofsUnchanged':preservation['preservedCategories'],'compiledCore':preservation['compiledCore']},
 'atlas':atlas['summary'],'documentation':links['summary'],
 'reviews':{'coreOpen':0,'hostOpen':0,'docsOpen':0,'leseReDoS':'fixed and independently reverified; final 42 focused plus final full suite'},
 'diffCheck':{'command':['git','diff','--check'],'exitCode':diff.returncode,'log':'diff-check-final.log'},
 'initialFullRun':{'status':initial['status'],'counts':initial['counts'],'fixtureFocusedPass':35,'rawLogHashVerified':True},
 'records':{name:sha(p/name) for name in ['application-result.json','core-final.json','preservation-final.json','atlas-check-final.json','doc-links.json','review-core.json','review-docs.json','acceptance/review-host-final.json']},
 'delivery':'Working tree only; no version bump/commit/push/install.'}
(p/'verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
files={str(f.relative_to(p)):{'sha256':sha(f),'bytes':f.stat().st_size} for f in sorted(p.rglob('*')) if f.is_file() and f.name!='inventory.json'}
inv={'schemaVersion':1,'status':'passed','scope':'Every proof artifact except this inventory file itself; overlapping tests must not be summed.','files':files,'fileCount':len(files),'totalBytes':sum(v['bytes'] for v in files.values())}
(p/'inventory.json').write_text(json.dumps(inv,ensure_ascii=False,indent=2)+'\n')
assert all(sha(p/f)==v['sha256'] and (p/f).stat().st_size==v['bytes'] for f,v in files.items())
assert set(files)=={str(f.relative_to(p)) for f in p.rglob('*') if f.is_file() and f.name!='inventory.json'}
print(json.dumps({'status':'passed','proofFiles':len(files)+1,'proofBytes':inv['totalBytes'],'application':app['counts'],'guardedInputs':len(inputs),'coreRustPass':425,'browserAssertions':63,'negativeProfileCases':12,'docs':links['summary']}))
