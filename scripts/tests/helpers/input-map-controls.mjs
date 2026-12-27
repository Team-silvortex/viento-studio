import assert from 'node:assert/strict';
import { wait } from './world-build-browser.mjs';

export function inputMapControls(page, report) {
  const { evaluate,ready,click,capture,authors,call } = page;
  const el = selector => 'document.querySelector('+JSON.stringify(selector)+')';
  const state = '(await import("/web/modules/app-state.js")).appState';
  const language = lang => evaluate('(await import("/web/i18n/index.js")).applyLanguage('+JSON.stringify(lang)+')');
  const text = s => evaluate(el(s)+'.textContent'), value = s => evaluate(el(s)+'.value');
  const fill = async (s,v,event='change') => {
    await ready(s);
    await evaluate('(()=>{const e='+el(s)+';e.value='+JSON.stringify(v)+';e.dispatchEvent(new Event('+JSON.stringify(event)+',{bubbles:true}));})()');
  };
  const settle = () => wait(()=>evaluate('!['+['isSaving','isRebuilding','isMutatingWorld','isLoadingSource','isLoadingTemplate','isLoadingFields','editHasUnsavedChanges']
    .map(key=>state+'.'+key).join(',')+'].some(Boolean)'), 'settled editor');
  const source = '#docSourceEditor';
  async function openSource(id, file) {
    const pathOf = () => evaluate(state + '.docs.find(d=>d.id==='+JSON.stringify(id)+')?.path');
    await wait(pathOf, 'registered map'); const target = JSON.stringify(await pathOf());
    const link = "Array.from(document.querySelectorAll('#docList button[data-path]')).find(b=>b.dataset.path==="+target+")";
    await wait(()=>evaluate('Boolean('+link+')'),'map in sidebar');
    await evaluate(link+'.click()');
    await wait(()=>evaluate(state+'.activePath==='+target+'&&!'+state+'.isLoadingSource'),'input map active');
    if (!await evaluate(state+'.isEditing')) await click('#docEditBtn');
    await wait(async()=> (await evaluate(state+'.activeEditSource'))?.endsWith(file),'map source ready');
    await click('#docEditSourceModeBtn');
  }
  async function narrow(lang, control, name) {
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
    await language(lang);
    await evaluate(el(control)+".scrollIntoView({block:'center'})");
    const layout = await evaluate('(()=>{const e='+el(control)+',d=e.closest("dialog"),b=e.getBoundingClientRect();'
      +'return {page:document.documentElement.scrollWidth,dialog:d.clientWidth,scroll:d.scrollWidth,body:d.querySelector(".project-assembly-body,.leselang-control-body")?.scrollWidth,'
      +'inner:d.querySelector(".project-assembly-body,.leselang-control-body")?.clientWidth,left:b.left,right:b.right,height:b.height,top:b.top,bottom:b.bottom}})()');
    report.layouts ??= {}; report.layouts[lang]=layout;
    await capture(name+'-'+lang+'.png');
    assert.ok(layout.height>=44 && layout.page<=390 && layout.scroll<=layout.dialog && layout.left>=0 && layout.right<=390
      && layout.top>=0 && layout.bottom<=844 && (!layout.inner || layout.body<=layout.inner), JSON.stringify(layout));
  }
  const ui = n => '#leselangControl'+n;
  const idle = () => wait(()=>evaluate(el(ui('Dialog'))+".getAttribute('aria-busy')==='false'"),'console idle');
  async function run(example,args) {
    await fill(ui('Example'),example);await click(ui('LoadExample'));
    const program=await value(ui('Source'));
    const inputs = args;
    assert.deepEqual(Object.keys(JSON.parse(await value(ui('Arguments')))).sort(),Object.keys(inputs).sort());
    await fill(ui('Arguments'),JSON.stringify(inputs,null,2),'input');
    await click(ui('Run'));await idle();
    assert.equal(await evaluate(el(ui('Report'))+'.hidden'),false,await text(ui('Diagnostic')));
    const result=JSON.parse(await text(ui('Result')));
    assert.equal(result.effects,1);
    report.runs.push({example,program,inputs,result});
    return result.result.value;
  }
  return { el, state, language, text, value, fill, settle, source, openSource, narrow, ui, idle, runExample:run };
}
