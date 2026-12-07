from pathlib import Path
import subprocess,datetime,json,hashlib
r=Path('/home/chiharukiryu/cdev/viento-studio');s=Path('/tmp/viento-json-source-query');p=r/'docs/test-results/native-json-source-query';node='/home/chiharukiryu/.local/share/nodejs/node-v24.21.0-linux-x64/bin/node'
write=subprocess.run([node,'scripts/function-atlas.mjs','--write','--refresh-sources'],cwd=r,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
(p/'atlas-write-final.log').write_text(write.stdout)
assert write.returncode==0,write.stdout
check=subprocess.run([node,'scripts/function-atlas.mjs','--check'],cwd=r,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
(p/'atlas-check-final.log').write_text(check.stdout)
assert check.returncode==0,check.stdout
summary=json.loads(check.stdout);assert summary['ok'] is True
files=['docs/function-atlas.json','docs/FUNCTION_ATLAS.md','docs/function-atlas.mmd','docs/function-atlas.html']
record={'status':'passed','checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'command':[node,'scripts/function-atlas.mjs','--check'],'exitCode':check.returncode,'summary':summary,'inputSha256':{f:hashlib.sha256((r/f).read_bytes()).hexdigest() for f in files}}
(p/'atlas-check-final.json').write_text(json.dumps(record,indent=2)+'\n')
print(json.dumps(record))
