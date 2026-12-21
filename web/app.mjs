import{reviseParagraph,language,sourceText,paragraphs,pairs,endpoint,glossary,termChecks,project,readProject,csv,translateParagraphs,libreTranslate}from'./model.mjs';
const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};let config,translator=null,preparedPair='',controller=null,provenance=null,busy=false,operation=0;
function status(text,error=false){$('status').textContent=text;$('status').classList.toggle('error',error);}
function codes(){const source=language($('from').value),target=language($('to').value);if(source===target)throw Error('Choose different source and target languages.');return {source,target};}
function destroyTranslator(){if(translator){translator.destroy();translator=null;}preparedPair='';}
function setBusy(value){busy=value;for(const id of ['translate','engine','from','to','swap','load-example','clear','check-server'])$(id).disabled=value;$('file').disabled=value;
  $('sample').disabled=value;
  $('pairs').inert=value;
  $('source').readOnly=value;$('target').readOnly=value;$('prepare').disabled=value||!('Translator'in self);$('cancel').disabled=!value;}
function capability(){const present='Translator'in self;$('capability').textContent=present?'On-device translation is available in this browser.':'On-device translation is unavailable here.';$('local-note').textContent=present?'Your browser may download a language pack. Text stays on this device.':'Try a bilingual draft or paste both texts for local review. You can also connect your LibreTranslate server.';$('prepare').disabled=!present||busy;}
const countText = length => length.toLocaleString() + (length===1 ? ' character' : ' characters');
function renderReview(){
  const source=$('source').value, target=$('target').value;
  const rows=pairs(source,target);
  const a=paragraphs(source).length, b=paragraphs(target).length;
  $('source-count').textContent=countText(source.length);
  $('target-count').textContent=countText(target.length);
  $('sample').disabled=busy||!config;
  $('sample').textContent=source||target ? 'Go to draft ↓' : 'Try a bilingual draft';
  $('pair-count').textContent=Math.min(a,b).toLocaleString()+' of '+rows.length.toLocaleString()+' paired';
  $('review-count').textContent=rows.length ? '('+rows.length.toLocaleString()+')' : '';
  $('alignment-note').textContent=a!==b
    ? 'Original paragraphs · '+a+' / Translated paragraphs · '+b+'. Check the alignment. Blank lines separate paragraphs.'
    : 'Passages are paired by paragraph order. Check the meaning as you edit.';
  const fragment=document.createDocumentFragment();
  if(!rows.length)fragment.append(el('p','Paste both texts or try the bilingual draft to start a review.','empty'));
  for(const row of rows){
    const block=el('article','','pair');
    const left=el('p',row.source||'No source paragraph');
    const right=el('p',row.target||'No translation paragraph');
    left.dir=right.dir='auto';
    block.append(el('span',String(row.number)),left,right);
    if(row.number<=b+1){
      const action=row.target ? 'Edit' : 'Add';
      const edit=el('button',action,'secondary');
      edit.dataset.paragraph=row.number;
      edit.setAttribute('aria-label',action+' translation for paragraph '+row.number);
      block.append(edit);
    }else{
      block.append(el('small','Add in order'));
    }
    fragment.append(block);
  }
  $('pairs').replaceChildren(fragment);
  renderTerms();
  $('provenance').textContent=provenance?`${provenance.engine==='browser'?'Browser on-device translation':provenance.engine==='libretranslate'?'LibreTranslate response':'Manual review'} · ${new Date(provenance.at).toLocaleString()}${provenance.edited?' · Text edited since this translation.':''}`:'No machine translation in this workspace yet.';for(const id of ['save-project','export-csv'])$(id).disabled=!source&&!target;$('save-text').disabled=!target;}

// Work on a single passage in context, including in browsers without an
// installed translation engine. Edits use the same source of truth as exports.
let activeParagraph=0;
$('pairs').addEventListener('click',event=>{
  const button=event.target.closest('[data-paragraph]');
  if(!button||busy)return;
  const rows=pairs($('source').value,$('target').value);
  const row=rows[Number(button.dataset.paragraph)-1];
  if(!row)return;
  activeParagraph=row.number;
  $('edit-index').textContent='Paragraph '+row.number+' of '+rows.length;
  $('edit-title').textContent=row.target ? 'Edit translation' : 'Add translation';
  $('edit-source').textContent=row.source||'No source paragraph';
  $('edit-target').value=row.target;
  $('edit-error').textContent='';
  $('editor').showModal();
});
$('discard').onclick=()=>$('editor').close();
$('edit-form').onsubmit=event=>{
  event.preventDefault();
  if(!config||busy)return;
  try{
    const result=reviseParagraph($('target').value,activeParagraph,$('edit-target').value,config.maxCharacters*4);
    $('editor').close();
    if(result!==$('target').value){
      $('target').value=result;
      changed();
      status('Updated paragraph '+activeParagraph+' in this draft.');
      $('pairs').querySelector('[data-paragraph="'+activeParagraph+'"]')?.focus();
    }
  }catch(error){
    $('edit-error').textContent=error.message;
    $('edit-target').focus();
  }
};
$('editor').onclose=()=>{
  if($('editor').open)return;
  $('edit-source').textContent='';
  $('edit-target').value='';
};
$('sample').onclick=()=>{
  if(!config||busy)return;
  if(!$('source').value&&!$('target').value){
    $('source').value='Hello!\n\nWhere is the next bus stop?\n\nI’m travelling to Halifax tomorrow.';
    $('target').value='Bonjour !\n\nOù se trouve le prochain arrêt de bus ?\n\nJe vais à Halifax demain.';
    $('from').value='en';
    $('to').value='fr';
    $('consent').checked=false;
    destroyTranslator();
    capability();
    provenance=null;
    renderReview();
    status('Bilingual example loaded locally. Use Edit in Paragraph review to revise one passage.');
  }
  const focus=$('source').value||!$('target').value ? $('source') : $('target');
  focus.focus({preventScroll:true});
  focus.scrollIntoView({block:'center'});
};
function renderTerms(){$('terms').replaceChildren();try{const checks=termChecks($('source').value,$('target').value,glossary($('glossary').value));for(const check of checks)$('terms').append(el('p',`${check.source} → ${check.target} · ${check.found?'Expected wording found':'Expected wording not found; review it'}`,`term${check.found?'':' missing'}`));if($('glossary').value&&!checks.length)$('terms').append(el('p','None of these source terms occurs in the original.','term'));}catch(e){$('terms').append(el('p',e.message,'term missing'));}}
function save(content,name,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
function changed(){if(provenance)provenance={...provenance,edited:true};renderReview();}
async function prepare(){if(!('Translator'in self)){capability();return;}let pair;try{pair=codes();}catch(e){status(e.message,true);return;}destroyTranslator();const id=++operation;controller=new AbortController();setBusy(true);status('Preparing the language pair. Your browser may download its model…');let timedOut=false;const timer=setTimeout(()=>{timedOut=true;controller?.abort();},180000);try{const created=await Translator.create({sourceLanguage:pair.source,targetLanguage:pair.target,signal:controller.signal,monitor(monitor){monitor.addEventListener('downloadprogress',event=>{if(id===operation)status(`Preparing browser language pack: ${Math.round(event.loaded*100)}%. Source text stays on this device.`);});}});if(id!==operation){created.destroy();return;}translator=created;preparedPair=`${pair.source}:${pair.target}`;$('capability').textContent=`${pair.source} → ${pair.target} is prepared for this tab.`;status('Language pair ready. Enter your text and choose Translate.');}catch(e){if(id===operation)status(timedOut?'The language pack took too long to prepare. Try again when the browser is ready.':e.name==='AbortError'?'Preparation cancelled.':`The browser could not prepare this pair: ${e.message} Try another supported pair or your LibreTranslate server.`,true);}finally{clearTimeout(timer);if(id===operation){controller=null;setBusy(false);}}}
async function translate(){if(!config||busy)return;let pair,text,base;const engine=$('engine').value;try{pair=codes();text=sourceText($('source').value,config.maxCharacters,config.maxParagraphCharacters);if(engine==='browser'){if(!translator||preparedPair!==`${pair.source}:${pair.target}`)throw Error('Prepare the language pair first. This is when the browser may download its model.');}else{base=endpoint($('endpoint').value);if(!$('consent').checked)throw Error('Allow the source text to be sent to your selected server before translating.');}}catch(e){status(e.message,true);return;}const id=++operation;controller=new AbortController();const signal=controller.signal;setBusy(true);let timedOut=false;const timer=setTimeout(()=>{timedOut=true;controller?.abort();if(engine==='browser')destroyTranslator();},config.requestTimeoutSeconds*1000);status('Translating the paragraphs…');try{const key=$('key').value;const result=await translateParagraphs(text.parts,part=>{if(signal.aborted)throw new DOMException('Cancelled','AbortError');return engine==='browser'?translator.translate(part,{signal}):libreTranslate(base,{q:part,source:pair.source,target:pair.target,apiKey:key,signal});},(done,total)=>{if(id===operation)status(`Translated ${done} of ${total} paragraphs…`);});if(id!==operation||signal.aborted)return;$('target').value=result;provenance={engine,at:new Date().toISOString(),edited:false};renderReview();status('Translation ready. Review the wording and edit any passage before exporting.');}catch(e){if(id===operation)status(`${timedOut?'Translation timed out.':e.name==='AbortError'?'Translation cancelled.':e.message} The previous translation is unchanged.`,true);}finally{clearTimeout(timer);if(id===operation){controller=null;setBusy(false);}}}
$('prepare').addEventListener('click',prepare);$('translate').addEventListener('click',translate);$('cancel').addEventListener('click',()=>{operation++;controller?.abort();controller=null;destroyTranslator();setBusy(false);capability();status('Cancelled. The previous translation is unchanged.');});for(const id of ['from','to'])$(id).addEventListener('input',()=>{destroyTranslator();capability();if(provenance)provenance={...provenance,edited:true};renderReview();});$('swap').addEventListener('click',()=>{[$('from').value,$('to').value]=[$('to').value,$('from').value];[$('source').value,$('target').value]=[$('target').value,$('source').value];destroyTranslator();capability();changed();});$('engine').addEventListener('change',()=>{$('local').hidden=$('engine').value!=='browser';$('remote').hidden=$('engine').value!=='libretranslate';$('consent').checked=false;status($('engine').value==='browser'?'Prepare a language pair, then translate on this device.':'Text is sent only after permission and Translate. Review and export remain local.');});$('endpoint').addEventListener('input',()=>$('consent').checked=false);$('source').addEventListener('input',changed);$('target').addEventListener('input',changed);$('glossary').addEventListener('input',renderTerms);
$('check-server').addEventListener('click',async()=>{let base;try{base=endpoint($('endpoint').value);}catch(e){$('server-status').textContent=e.message;return;}$('check-server').disabled=true;const c=new AbortController(),timer=setTimeout(()=>c.abort(),15000);try{const res=await fetch(`${base}/languages`,{signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!res.ok)throw Error(`Server returned HTTP ${res.status}.`);const languages=await res.json();if(!Array.isArray(languages)||!languages.every(x=>typeof x.code==='string'&&typeof x.name==='string'))throw Error('Server language list was not recognized.');$('server-status').textContent=`Server reports ${languages.length} languages: ${languages.map(x=>`${x.name} (${x.code})`).join(', ')}. Pair support depends on its installed models.`;}catch(e){$('server-status').textContent=`Could not read this server’s languages: ${e.name==='AbortError'?'request timed out':e.message} Check HTTPS, reachability and CORS.`;}finally{clearTimeout(timer);$('check-server').disabled=false;}});
$('load-example').addEventListener('click',()=>{const example=config.examples.find(x=>x.id===$('example').value);if(!example){status('Choose an example first.');return;}$('source').value=example.text;$('target').value='';$('from').value=example.source;$('to').value=example.target;provenance=null;destroyTranslator();capability();renderReview();status('Example loaded. Prepare its language pair, then translate.');});$('clear').addEventListener('click',()=>{$('source').value='';$('target').value='';$('glossary').value='';$('key').value='';$('consent').checked=false;provenance=null;renderReview();status('Workspace cleared. No copy was saved automatically.');});$('file').addEventListener('change',async()=>{const file=$('file').files[0];if(!file||busy)return;try{if(file.size>500000)throw Error('Choose a plain-text or project file under 500 KB.');const text=await file.text();if(busy||$('editor').open)throw Error('Finish your current edit or translation before opening another file.');if(file.name.endsWith('.json')){const p=readProject(JSON.parse(text),config.maxCharacters);$('source').value=p.source;$('target').value=p.target;$('from').value=p.sourceLanguage;$('to').value=p.targetLanguage;$('glossary').value=p.glossary;provenance=p.provenance;destroyTranslator();capability();}else{$('source').value=sourceText(text,config.maxCharacters,config.maxParagraphCharacters).text;provenance=null;}renderReview();status('File opened locally. Nothing was sent for translation.');}catch(e){status(e.message,true);}finally{$('file').value='';}});
$('save-project').addEventListener('click',()=>{try{const data=project({sourceLanguage:$('from').value,targetLanguage:$('to').value,source:$('source').value,target:$('target').value,glossary:$('glossary').value,provenance});save(JSON.stringify(data,null,2),'translation-project.json','application/json');}catch(e){status(e.message,true);}});$('export-csv').addEventListener('click',()=>save(csv(pairs($('source').value,$('target').value)),'translation-pairs.csv','text/csv;charset=utf-8'));$('save-text').addEventListener('click',()=>save($('target').value,'translated-text.txt','text/plain;charset=utf-8'));
try{const response=await fetch('./config.json');if(!response.ok)throw Error('Configuration could not load.');config=await response.json();config.maxCharacters=Math.min(60000,Math.max(100,Number(config.maxCharacters)||12000));config.maxParagraphCharacters=Math.min(config.maxCharacters,Math.max(100,Number(config.maxParagraphCharacters)||3000));config.requestTimeoutSeconds=Math.min(300,Math.max(10,Number(config.requestTimeoutSeconds)||60));$('source').maxLength=config.maxCharacters;$('target').maxLength=config.maxCharacters*4;$('glossary').maxLength=20000;$('from').value=config.defaultSource;$('to').value=config.defaultTarget;$('endpoint').value=config.libreTranslateEndpoint||'';for(const item of config.languages){const option=document.createElement('option');option.value=item.code;option.label=item.name;$('languages').append(option);}for(const item of config.examples){const option=document.createElement('option');option.value=item.id;option.textContent=item.name;$('example').append(option);}capability();renderReview();}catch(e){status(e.message,true);}
