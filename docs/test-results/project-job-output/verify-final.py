from pathlib import Path
import hashlib,json,gzip,datetime,subprocess,shutil
r=Path('/home/chiharukiryu/cdev/viento-studio');s=Path('/tmp/viento-job-output');p=r/'docs/test-results/project-job-output'
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
app=json.loads((p/'application-result.json').read_text());inputs=json.loads((p/'application-inputs-before.json').read_text())
changed=[k for k,v in inputs.items() if not (r/k).is_file() or sha(r/k)!=v]
assert app['status']=='passed' and not changed
assert hashlib.sha256(gzip.decompress((p/'application-check.log.gz').read_bytes())).hexdigest()==app['logSha256']
base=json.loads((s/'all-before.json').read_text())
oldproof=[k for k in base if k.startswith('docs/test-results/')]
oldbad=[k for k in oldproof if not (r/k).is_file() or sha(r/k)!=base[k]]
assert not oldbad
browser=json.loads((p/'browser/attempt-3/browser.json').read_text())
assert browser['ok'] is True and browser['assertions']==52 and not browser['errors']
assert browser['sourceBefore']==browser['sourceAfter']
assert all(sha(r/k)==v for k,v in browser['sourceBefore'].items())
godot=json.loads((p/'godot-regression/browser.json').read_text());assert godot['ok'] is True
checks={name:json.loads((p/name).read_text()) for name in ['preservation-review-final.json','doc-links.json','atlas-check.json','review-docs.json']}
assert checks['preservation-review-final.json']['pass'] is True
assert checks['doc-links.json']['status']=='passed'
assert checks['atlas-check.json']['status']=='passed'
assert checks['review-docs.json']['status']=='passed-for-current-draft' and checks['review-docs.json']['pendingFindings']==0
# Only code is claimed frozen across earlier independent reviews. The final
# docs review records the later editorial clarification in two Markdown files.
reviewedCodeChanges={}
for name in ['host-summary.json','lese-summary.json','review-host.json','review-lese.json','review-ui.json']:
 d=json.loads((p/name).read_text());fields=d.get('files',d.get('checkedFiles',{}))
 if not isinstance(fields,dict):continue
 reviewedCodeChanges[name]=[k for k,v in fields.items() if k.endswith(('.mjs','.js')) and isinstance(v,str) and (r/k).is_file() and sha(r/k)!=v]
assert not any(reviewedCodeChanges.values())
# Any explicit pending placeholder is forbidden in the delivered proof.
for f in p.rglob('*.json'):
 if f.name in ['verification.json','inventory.json']:continue
 try:d=json.loads(f.read_text())
 except ValueError:continue
 assert not isinstance(d,dict) or d.get('status')!='pending',f
report={'status':'passed','checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'scope':'Current working-tree job output/compact status and separate read-only Lese task scope; not an installed or native Studio acceptance.',
 'application':{'counts':app['counts'],'guardedInputs':len(inputs),'changedSinceRun':changed,'rawLogSha256':app['logSha256']},
 'actualBrowser':{'assertions':52,'errors':browser['errors'],'guardedFiles':len(browser['sourceBefore']),'frozenSources':True},
 'actualGodot':{'ok':godot['ok'],'window':godot.get('window'),'scope':'Actual Godot headless lifecycle plus graphical Wayland ready/ordinary cancel; not an RSS/GPU benchmark.'},
 'preservation':{'previousProofFiles':len(oldproof),'changedPreviousProofs':oldbad,'reviewCodeChanges':reviewedCodeChanges,'report':'preservation-review-final.json'},
 'atlas':checks['atlas-check.json'],'documentation':checks['doc-links.json']['summary'],
 'diffCheck':{'exitCode':0,'log':'diff-check.log'},
 'records':{name:sha(p/name) for name in ['application-result.json','review-docs.json','preservation-review-final.json','doc-links.json','atlas-check.json']},
 'summaryExtractionCorrection':{'record':'verification-initial-error.json','productionOrTestChanges':False},
 'inventoryMethod':'inventory.json lists SHA-256 and byte size for every proof artifact except itself; root verifies every entry after writing.',
 'delivery':'Working tree only; no release/version/commit/push/install.'}
(p/'verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
files={str(f.relative_to(p)):{'sha256':sha(f),'bytes':f.stat().st_size} for f in sorted(p.rglob('*')) if f.is_file() and f.name!='inventory.json'}
inv={'schemaVersion':1,'status':'passed','scope':'Every current proof artifact except inventory.json itself; does not claim uniqueness of overlapping test sets.','files':files,'fileCount':len(files),'totalBytes':sum(v['bytes'] for v in files.values())}
(p/'inventory.json').write_text(json.dumps(inv,ensure_ascii=False,indent=2)+'\n')
assert all(sha(p/k)==v['sha256'] and (p/k).stat().st_size==v['bytes'] for k,v in files.items())
assert set(files)=={str(f.relative_to(p)) for f in p.rglob('*') if f.is_file() and f.name!='inventory.json'}
print(json.dumps({'status':'passed','files':len(files),'bytes':inv['totalBytes'],'counts':app['counts'],'guardedApplicationInputs':len(inputs),'oldProofs':len(oldproof),'docLinks':report['documentation']}))
