from pathlib import Path
import json,hashlib,gzip,subprocess,re,datetime
r=Path('/home/chiharukiryu/cdev/viento-studio');s=Path('/tmp/viento-project-capabilities');p=r/'docs/test-results/project-capabilities'
sha=lambda file:hashlib.sha256(file.read_bytes()).hexdigest()
read=lambda name:json.loads((p/name).read_text())
app=read('application-result.json');assert app['status']=='passed' and not app['changedInputs'] and app['counts']['fail']==0
raw=gzip.decompress((p/'application-check.log.gz').read_bytes());assert hashlib.sha256(raw).hexdigest()==app['logSha256']
for key,value in app['counts'].items():
 matches=re.findall(r'^# '+key+r' (\d+)$',raw.decode(),re.M);assert matches and int(matches[-1])==value
inputs=read('application-inputs-before.json');assert all(sha(r/f)==value for f,value in inputs.items())
browser=read('browser/attempt-4/browser.json');assert browser['status']=='passed' and len(browser['checks'])==32 and not browser['errors']
assert browser['authorBefore']==browser['authorAfter'] and browser['sourcesBefore']==browser['sourcesAfter']
assert len(browser['sourcesAfter'])==13 and all(sha(r/f)==value for f,value in browser['sourcesAfter'].items())
assert browser['leseSummary']['scope']=='registered-studio-requirements' and browser['leseSummary']['hostAvailabilityVerified'] is False
assert browser['leseSummary']['worldId']==browser['expected']['worldId'] and browser['leseSummary']['revision']==browser['expected']['revision'] and browser['leseSummary']['projectId']==browser['expected']['projectId']
for name in ['lese-author.json','ui-frozen.json']:
 record=read(name);assert record['status'] in ['passed','frozen']
 hashes=record.get('sourceHashes',record.get('files'));assert all(sha(r/f)==value for f,value in hashes.items())
for name in ['review-domain.json','review-core-ui.json','review-docs.json','review-lese.json']:
 record=read(name);assert record['status']=='reviewed' and not record.get('pendingFindings',record.get('actionableFindings',[]))
 hashes=record.get('sourceHashes',record.get('inputHashes'));assert all(sha(r/f)==value for f,value in hashes.items())
reuse=read('reused-core.json');assert sha(r/'engine/studio-core.wasm')==reuse['wasmSha256'] and sha(r/'engine/studio-core.build.json')==reuse['metadataSha256']
preservation=read('preservation-final.json');assert preservation['passed'] is True and not preservation['errors']
assert not preservation['removed'] and all(sha(r/f)==value for f,value in preservation['sourceHashes'].items())
atlas=read('atlas-check-final.json');assert atlas['status']=='passed' and all(sha(r/f)==value for f,value in atlas['inputSha256'].items())
links=read('doc-links.json');assert links['status']=='passed' and not links['errors'] and all(sha(r/f)==value for f,value in links['inputSha256'].items())
diff=subprocess.run(['git','diff','--check'],cwd=r,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
(p/'diff-check-final.log').write_bytes(diff.stdout);assert diff.returncode==0,diff.stdout.decode()
for file in p.rglob('*.json'):
 if file.name in ['verification.json','inventory.json']:continue
 value=json.loads(file.read_text());assert not isinstance(value,dict) or value.get('status')!='pending',file
report={'status':'passed','checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'scope':'Working-tree saved registered-module requirements in shared HTTP/CLI service, project-settings browser view and real native Lese VM. No engine run, Rust-domain addition, installed Tauri or Android acceptance.',
 'application':{'counts':app['counts'],'guardedInputs':len(inputs),'allInputsCurrent':True},
 'browser':{'checks':len(browser['checks']),'sourceFiles':len(browser['sourcesAfter']),'authorFiles':len(browser['authorBefore']),'allAcceptedInputsCurrent':True,'noAuthorWrites':True,'actualRustVMConsole':True},
 'independentReviews':{'domainProbeGroups':12,'openFindings':0,'rootCoreGUI':True,'lese':True,'guides':True},
 'atlas':atlas['summary'],'documentation':links['summary'],'preservation':{'passed':True,'noDeletions':True,'priorWorkingTreeSlicePreserved':True,'coreUnchanged':True},
 'diffCheck':{'command':['git','diff','--check'],'exitCode':diff.returncode,'log':'diff-check-final.log'},
 'records':{name:sha(p/name) for name in ['application-result.json','preservation-final.json','atlas-check-final.json','doc-links.json','review-domain.json','review-core-ui.json','review-docs.json','review-lese.json']},
 'delivery':'Working tree only; no version bump/commit/push/install.'}
(p/'verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
files={str(file.relative_to(p)):{'sha256':sha(file),'bytes':file.stat().st_size} for file in sorted(p.rglob('*')) if file.is_file() and file.name!='inventory.json'}
inventory={'schemaVersion':1,'status':'passed','scope':'All proof files except this inventory itself; overlapping test groups must not be summed.',
 'files':files,'fileCount':len(files),'totalBytes':sum(value['bytes'] for value in files.values())}
(p/'inventory.json').write_text(json.dumps(inventory,ensure_ascii=False,indent=2)+'\n')
assert all(sha(p/f)==value['sha256'] and (p/f).stat().st_size==value['bytes'] for f,value in files.items())
assert set(files)=={str(file.relative_to(p)) for file in p.rglob('*') if file.is_file() and file.name!='inventory.json'}
print(json.dumps({'status':'passed','proofFiles':len(files)+1,'proofBytesExcludingInventory':inventory['totalBytes'],'application':app['counts'],'guardedInputs':len(inputs),'browserChecks':32,'docs':links['summary']}))
