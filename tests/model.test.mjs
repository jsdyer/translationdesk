import test from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';import{reviseParagraph,language,sourceText,paragraphs,pairs,endpoint,glossary,termChecks,project,readProject,csv,translateParagraphs,libreTranslate}from'../web/model.mjs';
test('language codes accept additional valid languages beyond presets',()=>{assert.equal(language('pl'),'pl');assert.equal(language('zh-hant'),'zh-Hant');assert.throws(()=>language('<script>'));});
test('paragraph extraction preserves single-line breaks and normalizes CRLF',()=>assert.deepEqual(paragraphs('One\r\nline\r\n\r\nTwo'),['One\nline','Two']));
test('validation rejects empty, oversized and single huge paragraphs',()=>{assert.throws(()=>sourceText(''));assert.throws(()=>sourceText('12345',4));assert.throws(()=>sourceText('12345',10,4));assert.equal(sourceText('One\n\nTwo').parts.length,2);});
test('pairing exposes unequal paragraphs instead of dropping text',()=>assert.deepEqual(pairs('A\n\nB','C'),[{number:1,source:'A',target:'C'},{number:2,source:'B',target:''}]));
test('endpoint rejects credentials, unsafe schemes and query keys',()=>{assert.equal(endpoint('https://self.example/base/'),'https://self.example/base');for(const value of['http://host','https://user:key@host','https://host?key=x','javascript:alert(1)'])assert.throws(()=>endpoint(value));});
test('glossary flags expected wording without replacing output',()=>{const terms=glossary('report\trapport\ncopy\tcopie');assert.deepEqual(termChecks('A report','Un document',terms),[{source:'report',target:'rapport',found:false}]);assert.throws(()=>glossary('missing-tab'));});
test('project exports only defined fields, never runtime keys',()=>{const p=project({sourceLanguage:'en',targetLanguage:'fr',source:'A',target:'B',apiKey:'private',endpoint:'https://private.example',glossary:''});assert.ok(!JSON.stringify(p).includes('private'));assert.equal(readProject(p).source,'A');assert.throws(()=>readProject({...p,target:4}));});
test('CSV preserves unicode and neutralizes spreadsheet formulas',()=>{const text=csv(pairs('=cmd()','Québec'));assert.ok(text.includes("'=cmd()"));assert.ok(text.includes('Québec'));});
test('paragraph translation returns only a complete result and preserves order',async()=>{const seen=[];assert.equal(await translateParagraphs(['One','Two'],async s=>{seen.push(s);return s+'!';}),'One!\n\nTwo!');assert.deepEqual(seen,['One','Two']);await assert.rejects(translateParagraphs(['One','Two'],async s=>{if(s==='Two')throw Error('failed');return 'unpublished';}),/failed/);});
test('LibreTranslate uses explicit endpoint, text format and omits credentials',async()=>{let captured;const r=await libreTranslate('https://translation.example',{q:'Hello',source:'en',target:'fr',apiKey:'temporary'},async(url,options)=>{captured={url,options};return{ok:true,json:async()=>({translatedText:'Bonjour'})};});assert.equal(r,'Bonjour');assert.equal(captured.url,'https://translation.example/translate');assert.equal(captured.options.credentials,'omit');assert.deepEqual(JSON.parse(captured.options.body),{q:'Hello',source:'en',target:'fr',format:'text',api_key:'temporary'});});
test('malformed and failed provider responses cannot become translations',async()=>{await assert.rejects(libreTranslate('https://x.example',{q:'a',source:'en',target:'fr'},async()=>({ok:false,status:429})),/429/);await assert.rejects(libreTranslate('https://x.example',{q:'a',source:'en',target:'fr'},async()=>({ok:true,json:async()=>({translatedText:4})})),/unrecognized/);});
test('examples and configurable expansion use actual validation',()=>{const c=JSON.parse(readFileSync(new URL('../web/config.json',import.meta.url)));c.languages.push({code:'pl',name:'Polish'});for(const x of c.languages)assert.ok(language(x.code));for(const x of c.examples){language(x.source);language(x.target);sourceText(x.text,c.maxCharacters,c.maxParagraphCharacters);}});

test('passage edits preserve neighbours, spacing and deliberate single line breaks',()=>{
  const original='  Bonjour\n\t\n Bonjour  \n\n\n  Fin.';
  assert.equal(reviseParagraph(original,2,' Salut\nà toi ',200),'  Bonjour\n\t\n Salut\nà toi  \n\n\n  Fin.');
  assert.equal(reviseParagraph('Hallo\r\n\r\nHallo',1,'Bonjour',100),'Bonjour\n\nHallo');
});
test('review adds the next missing translation only and enforces the project limit',()=>{
  assert.equal(reviseParagraph('',1,'Un',2),'Un');
  assert.equal(reviseParagraph('Un\n',2,'Deux',20),'Un\n\nDeux');
  assert.throws(()=>reviseParagraph('Un',3,'Trois',20));
  assert.throws(()=>reviseParagraph('Un',2,'Deux',7));
  assert.throws(()=>reviseParagraph('Un',1,'   ',10));
  assert.throws(()=>reviseParagraph('Un',1,'Deux\n \nTrois',100));
});
