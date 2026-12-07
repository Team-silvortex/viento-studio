import { registerHooks } from 'node:module';
const source = `import { appendFileSync } from 'node:fs';
const real = process.getBuiltinModule('node:test');
const log = (event,name) => appendFileSync('/tmp/viento-menu-state-authoring-20261207/review-ui-test-callbacks.jsonl', JSON.stringify({event,name,pid:process.pid,context:process.env.NODE_TEST_CONTEXT})+'\\n');
export default function test(...args) {
 const name=args[0], index=args.findLastIndex(value=>typeof value==='function');
 log('registered',name);
 if(index>=0) { const callback=args[index]; args[index]=async function(...parameters) { log('entered',name); try { return await callback.apply(this,parameters); } finally {log('finished',name);} }; }
 return real(...args);
}`;
const url='data:text/javascript,'+encodeURIComponent(source);
registerHooks({resolve(specifier,context,nextResolve){return specifier==='node:test'?{url,shortCircuit:true}:nextResolve(specifier,context);}});
