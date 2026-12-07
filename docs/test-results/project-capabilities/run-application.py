from pathlib import Path
import subprocess,hashlib,json,os,datetime,time,re,sys
r=Path('/home/chiharukiryu/cdev/viento-studio');out=Path('/tmp/viento-project-capabilities');node='/home/chiharukiryu/.local/share/nodejs/node-v24.21.0-linux-x64/bin/node'
def snapshot():
 names=set(subprocess.check_output(['git','ls-files','-z'],cwd=r).decode().split('\0'))|set(subprocess.check_output(['git','ls-files','--others','--exclude-standard','-z'],cwd=r).decode().split('\0'))
 names={x for x in names if x and ((x.split('/')[0] in ['engine','scripts','web','mobile','desktop','src-tauri','crates','schemas','examples']) or x in ['VERSION','package.json','package-lock.json','AGENTS.md']) and not x.endswith('.md')}
 return {x:hashlib.sha256((r/x).read_bytes()).hexdigest() for x in sorted(names) if (r/x).is_file()}
before=snapshot();(out/'application-inputs-before.json').write_text(json.dumps(before,indent=2)+'\n')
env=dict(os.environ);env['PATH']=str(Path(node).parent)+':'+env.get('PATH','');env['VIENTO_LESELANG_TEST_WORKER']='/tmp/viento-leselang-prepared-worker/leselang-agent-worker';env['VIENTO_STUDIO_CORE_BIN']='/tmp/viento-json-source-query/core-target/debug/viento-core';env['VIENTO_CORE_TARGET_DIR']='/tmp/viento-json-source-query/core-target'
start=datetime.datetime.now(datetime.timezone.utc);t=time.monotonic()
with (out/'application-check.log').open('w') as f:
 p=subprocess.run([node,'scripts/check-project.mjs','--app-only'],cwd=r,env=env,stdout=f,stderr=subprocess.STDOUT)
after=snapshot();changed=[x for x in sorted(before.keys()|after.keys()) if before.get(x)!=after.get(x)];raw=(out/'application-check.log').read_text();counts={}
for k in ['tests','suites','pass','fail','cancelled','skipped','todo']:
 m=re.findall(r'^# '+k+r' (\d+)$',raw,re.M);counts[k]=int(m[-1]) if m else None
result={'status':'passed' if p.returncode==0 and not changed else 'failed','version':'0.3.3 working tree','command':[node,'scripts/check-project.mjs','--app-only'],'startedAt':start.isoformat(),'finishedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'durationSeconds':round(time.monotonic()-t,3),'exitCode':p.returncode,'counts':counts,'guardedFiles':len(before),'changedInputs':changed,'nativeLeseWorkerConfigured':True,'nativeStudioCoreConfigured':True,'logSha256':hashlib.sha256((out/'application-check.log').read_bytes()).hexdigest()}
(out/'application-result.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result));sys.exit(0 if result['status']=='passed' else 1)
