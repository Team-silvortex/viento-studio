from pathlib import Path
import datetime,hashlib,json,re,runpy,subprocess
repo=Path('/home/chiharukiryu/cdev/viento-studio');tmp=Path('/tmp/viento-english-docs');sha=lambda b:hashlib.sha256(b).hexdigest();names=json.loads((tmp/'canonical-paths.json').read_text());atlas=json.loads((tmp/'atlas-before.json').read_text());prior=json.loads((repo/'docs/test-results/topdown-game-flow/doc-links.json').read_text())['inputSha256']
ns=runpy.run_path(str(tmp/'doc-links.py'));getanchors=ns['anchors'];refs=[];language=[];missing=[];allaliases=0
for name in names:
 p=repo/name;s=p.read_text();h=next(x for x in s.splitlines() if x.startswith('# '));clean=ns['visible'](s);clean=re.sub(r'<!--[\s\S]*?-->|<[^>]+>','',clean);clean=re.sub(r'\]\([^)]*\)',']',clean);cn=sum('\u4e00'<=c<='\u9fff' for c in clean);latin=sum(c.isascii() and c.isalpha() for c in clean)
 assert not re.search('[\u4e00-\u9fff]',h),(name,h);assert latin>cn*3,(name,cn,latin)
 language.append({'path':name,'title':h[2:],'latinLettersInVisibleProse':latin,'cjkCharactersInVisibleProse':cn,'sha256':sha(p.read_bytes())})
 b=p.with_name(p.stem+'.zh-CN'+p.suffix)
 if not b.exists():
  assert name in ['docs/DOCUMENTATION.md','docs/FEATURE_ATLAS.md'],name;continue
 expected=atlas['sourceSnapshot'].get(name);origin='pre-task-atlas-source-snapshot'
 if not expected:expected=prior.get(name);origin='prior-frozen-document-check'
 if not expected:expected=sha(subprocess.check_output(['git','show','HEAD:'+name],cwd=repo));origin='unchanged-git-head'
 actual=sha(b.read_bytes());assert expected==actual,(name,origin)
 oldanchors=getanchors(b);newanchors=getanchors(p);lost=sorted(oldanchors-newanchors);assert not lost,(name,lost);allaliases+=len(oldanchors)
 refs.append({'path':name,'retainedReference':str(b.relative_to(repo)),'originalBaseline':origin,'sha256':actual,'bytes':b.stat().st_size,'originalHeadingAndExplicitAnchors':len(oldanchors),'lostAnchors':lost})
issue=repo/'.github/ISSUE_TEMPLATE/bug_report.md';ib=repo/'.github/bug_report.zh-CN.md';assert ib.read_bytes()==subprocess.check_output(['git','show','HEAD:.github/ISSUE_TEMPLATE/bug_report.md'],cwd=repo)
assert (repo/'AGENTS.md').read_bytes()==subprocess.check_output(['git','show','HEAD:AGENTS.md'],cwd=repo)
protected=json.loads((tmp/'protected-before.json').read_text());docpaths=set(names);guarded={name:digest for name,digest in protected.items() if name not in docpaths};assert all((repo/n).is_file() and sha((repo/n).read_bytes())==digest for n,digest in guarded.items())
sample=json.loads(Path('/tmp/viento-topdown-complete-author-hashes.json').read_text());aroot=repo/'examples/topdown-collect';assert all(sha((aroot/n).read_bytes())==v['sha256'] for n,v in sample.items() if n!='README.md');assert sha((aroot/'README.zh-CN.md').read_bytes())==sample['README.md']['sha256']
report={'ok':True,'clientDate':'2026-12-03','checkedAtUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'canonicalEnglishGuides':len(names),'retainedChineseGuides':len(refs),'originalHeadingAndExplicitAnchorsPreserved':allaliases,'languageChecks':language,'retainedReferences':refs,'englishIssueTemplate':{'path':'.github/ISSUE_TEMPLATE/bug_report.md','retainedOriginal':'.github/bug_report.zh-CN.md','originalSha256':sha(ib.read_bytes()),'sha256':sha(issue.read_bytes())},'trustedInstructionsUnchanged':{'path':'AGENTS.md','sha256':sha((repo/'AGENTS.md').read_bytes()),'basis':'Exact pre-task Git HEAD bytes restored; no changed rule retained.'},'protectedOriginalFilesUnchanged':len(guarded),'expectedSchemaDocumentationOnlyChange':['schemas/README.md'],'referenceGameNonReadmeFilesUnchanged':len(sample)-1,'referenceReadmeOriginalPreserved':True,'policy':'English is primary for maintained guides; localized author data, original reports, ADRs, design history and atlas evidence language are retained rather than silently relabeled.'}
(tmp/'documentation-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps({k:report[k] for k in ['ok','canonicalEnglishGuides','retainedChineseGuides','originalHeadingAndExplicitAnchorsPreserved','protectedOriginalFilesUnchanged','referenceGameNonReadmeFilesUnchanged']},ensure_ascii=False))
