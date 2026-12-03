import hashlib,json,re,subprocess
from pathlib import Path
root=Path('/home/chiharukiryu/cdev/viento-studio');scratch=Path('/tmp/viento-job-output')
before=json.loads((scratch/'all-before.json').read_text());generated=json.loads((scratch/'generated-before.json').read_text());old_atlas=json.loads((scratch/'atlas-before.json').read_text())
def digest(path):
 h=hashlib.sha256()
 with path.open('rb') as f:
  for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
 return h.hexdigest()
def jsonhash(data):return hashlib.sha256(json.dumps(data,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest()
allowed_existing=set('''docs/ARCHITECTURE.md
docs/LESELANG_CONTROL.md
docs/PROJECT_WORKFLOW.md
docs/README.md
docs/ROADMAP.md
docs/STATUS.md
docs/STUDIO_MODULES.md
engine/README.md
engine/leselang-control-manifest.mjs
engine/leselang-control.mjs
scripts/lib/doc-api-service.mjs
scripts/lib/doc-server-routes.mjs
scripts/lib/leselang-service.mjs
scripts/lib/project-build-service.mjs
scripts/tests/dialog-harness.mjs
scripts/tests/leselang-http.test.mjs
scripts/tests/project-build-http.test.mjs
scripts/tests/project-build-retention.test.mjs
scripts/tests/backend-project-catalog-build-ui.test.mjs
web/i18n/en.js
web/i18n/ja.js
web/modules/app-project-build.js
docs/FUNCTION_ATLAS.md
docs/function-atlas.json
docs/function-atlas.mmd
docs/function-atlas.html'''.splitlines())
allowed_new=set('''engine/project-job-output.mjs
scripts/tests/leselang-task-control.test.mjs
scripts/tests/leselang-task-host.test.mjs
scripts/tests/leselang-task-service.test.mjs
scripts/tests/project-job-output-smoke.mjs
scripts/tests/project-job-output-ui.test.mjs
scripts/tests/project-job-output.test.mjs
web/modules/app-project-job-output.js'''.splitlines())
current_files=set(filter(None,subprocess.check_output(['git','ls-files','--cached','--others','--exclude-standard','-z'],cwd=root).decode().split('\0')))
changed=[];removed=[];same=[];current_hashes={}
for path,sha in before.items():
 file=root/path
 if not file.is_file():removed.append(path);continue
 actual=digest(file);current_hashes[path]=actual
 if actual!=sha:changed.append(path)
 else:same.append(path)
new=sorted(current_files-set(before));new_proof=[p for p in new if p.startswith('docs/test-results/project-job-output/')];new_code=[p for p in new if p not in new_proof]
unexpected={'changed':sorted(set(changed)-allowed_existing),'removed':sorted(removed),'new':sorted(set(new_code)-allowed_new)}
def category(p):
 if p.startswith('scripts/tests/'):return 'tests'
 if p.startswith('docs/') or p.endswith('README.md'):return 'docs'
 return 'source'
deltas={label:{'changed':sorted(p for p in changed if category(p)==label),'added':sorted(p for p in new_code if category(p)==label)} for label in ['source','tests','docs']}
protected_groups={
 'previousProofs':lambda p:p.startswith('docs/test-results/'),
 'rustAndRuntimeProtocols':lambda p:p.startswith('crates/') or p.endswith('.rs') or p.startswith(('scripts/backends/','engine/project-runtime','engine/scene-runtime')),
 'schemas':lambda p:p.startswith('schemas/'),
 'examplesAndAssets':lambda p:p.startswith(('examples/','assets/','docs/examples/')),
 'historicalAndRetainedDocs':lambda p:p.startswith(('docs/history/','docs/adr/')) or p.endswith('.zh-CN.md'),
 'versions':lambda p:Path(p).name in ('VERSION','Cargo.toml','Cargo.lock','package.json','package-lock.json','tauri.conf.json') and (p=='VERSION' or p.startswith(('crates/','desktop/','mobile/')) or Path(p).name in ('package.json','package-lock.json')),
 'unchangedLeseCarrierAndTests':lambda p:('leselang' in p.lower() or 'lese-' in p.lower()) and p not in allowed_existing and not p.startswith('docs/') and not p.endswith('README.md'),
 'vendorAndThirdParty':lambda p:p.startswith(('vendor/','third_party/','third-party/')),
}
protected={}
for label,predicate in protected_groups.items():
 paths=sorted(p for p in before if predicate(p));bad=[p for p in paths if p not in same]
 protected[label]={'files':len(paths),'unchanged':len(paths)-len(bad),'differences':bad,'manifestSha256':jsonhash({p:before[p] for p in paths})}
generated_result=[]
for p,expected in generated.items():
 actual=digest(root/p) if (root/p).is_file() else None
 generated_result.append({'path':p,'beforeSha256':expected,'afterSha256':actual,'exact':actual==expected})
lese_copy=scratch/'lese-before/engine/leselang-control.mjs'
old_text=lese_copy.read_text();new_text=(root/'engine/leselang-control.mjs').read_text()
pattern=r'export const LESELANG_OPERATIONS = Object\.freeze\(\[[\s\S]*?\n\]\);'
a=re.search(pattern,old_text).group(0);b=re.search(pattern,new_text).group(0)
lese={'baselineCopyMatchesPreTurnFile':digest(lese_copy)==before['engine/leselang-control.mjs'],'old22DeclarationBlockExact':a==b,'oldOperationCount':len(re.findall(r"  operation\('",a)),'currentDefaultOperationCount':len(re.findall(r"  operation\('",b)),'old22DeclarationSha256':hashlib.sha256(a.encode()).hexdigest(),'reviewReportSha256':digest(scratch/'review-lese.json'),'separateTaskScope':'Intentionally added read-only task scope; full Lese files are permitted changes, not claimed byte-identical.'}
new_atlas=json.loads((root/'docs/function-atlas.json').read_text());atlas_differences=[];atlas_counts={}
def audit_value(a,b,path):
 if isinstance(a,dict):
  if not isinstance(b,dict):atlas_differences.append(path+': type changed');return
  for k,v in a.items():
   if path=='meta' and k=='scope':continue
   if path=='' and k=='sourceSnapshot':continue
   if k not in b:atlas_differences.append((path+'.' if path else '')+k+': removed');continue
   audit_value(v,b[k],(path+'.' if path else '')+k)
  extras=set(b)-set(a)
  if extras:atlas_differences.append(path+': unexpected new keys '+','.join(sorted(extras)))
 elif isinstance(a,list):
  if not isinstance(b,list):atlas_differences.append(path+': type changed');return
  atlas_counts[path]={'before':len(a),'after':len(b),'added':len(b)-len(a)}
  if b[:len(a)]!=a:
   for i,x in enumerate(a):
    if i>=len(b) or b[i]!=x:atlas_differences.append(f'{path}[{i}]: prior object changed')
 elif a!=b:atlas_differences.append(path+': scalar changed')
audit_value(old_atlas,new_atlas,'')
sb=old_atlas['sourceSnapshot'];sa=new_atlas['sourceSnapshot'];source_delta={'before':len(sb),'after':len(sa),'added':sorted(set(sa)-set(sb)),'removed':sorted(set(sb)-set(sa)),'changed':sorted(k for k in set(sb)&set(sa) if sb[k]!=sa[k])}
report={'scope':'Read-only comparison against this turn pre-change working tree; pre-existing uncommitted work remains protected. New proof files and atlas final report references may append after this audit.',
 'repository':str(root),'baseline':{'files':len(before),'manifestSha256':digest(scratch/'all-before.json'),'atlasSha256':digest(scratch/'atlas-before.json'),'generatedManifestSha256':digest(scratch/'generated-before.json')},
 'files':{'before':len(before),'currentVisible':len(current_files),'unchanged':len(same),'changed':len(changed),'removed':len(removed),'added':len(new),'changedPaths':sorted(changed),'newCodePaths':new_code,'newProofFileCount':len(new_proof),'unexpected':unexpected,'categoryDeltas':deltas},
 'protected':protected,'leseDeclarations':lese,'ignoredGenerated':generated_result,
 'atlas':{'counts':atlas_counts,'priorObjectsExactExceptMetaScopeAndSourceSnapshot':not atlas_differences,'differences':atlas_differences,'priorCellsExact':new_atlas['cells'][:len(old_atlas['cells'])]==old_atlas['cells'],'priorEvidenceExact':new_atlas['evidence'][:len(old_atlas['evidence'])]==old_atlas['evidence'],'sourceSnapshotDelta':source_delta,'sourceSnapshotSha256':jsonhash(sa)},
 'pass':not any(unexpected.values()) and not any(v['differences'] for v in protected.values()) and all(x['exact'] for x in generated_result) and not atlas_differences and lese['baselineCopyMatchesPreTurnFile'] and lese['old22DeclarationBlockExact']}
report['initialPreservationReviewSha256']=digest(scratch/'preservation-review.json')
report['allowedExistingPaths']=sorted(allowed_existing)
(scratch/'preservation-review-final.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'pass':report['pass'],'files':{k:v for k,v in report['files'].items() if k not in ('changedPaths','newCodePaths','categoryDeltas')},'protected':{k:{x:y for x,y in v.items() if x!='manifestSha256'} for k,v in protected.items()},'lese':lese,'atlasCounts':atlas_counts,'atlasDifferences':atlas_differences,'ignoredGenerated':generated_result},ensure_ascii=False,indent=2))
