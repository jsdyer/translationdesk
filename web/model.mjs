export function language(value){if(typeof value!=='string'||value.length>35||!/^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(value.trim()))throw Error('Use a language code such as en, fr or zh-Hant.');try{return new Intl.Locale(value.trim()).toString();}catch{throw Error('That language code is not valid.');}}
export function sourceText(value,max=12000,paragraphMax=3000){if(typeof value!=='string'||!value.trim())throw Error('Enter some source text first.');if(value.length>max)throw Error(`Keep source text within ${max.toLocaleString()} characters.`);const text=value.replace(/\r\n?/g,'\n').trim(),parts=paragraphs(text);if(parts.some(x=>x.length>paragraphMax))throw Error(`Split long passages into paragraphs of at most ${paragraphMax.toLocaleString()} characters.`);return {text,parts};}
export function paragraphs(text){return String(text).replace(/\r\n?/g,'\n').trim().split(/\n[\t ]*\n+/).map(s=>s.trim()).filter(Boolean);}
export function pairs(source,target){const a=paragraphs(source),b=paragraphs(target);return Array.from({length:Math.max(a.length,b.length)},(_,i)=>({number:i+1,source:a[i]||'',target:b[i]||''}));}
export function endpoint(value){let url;try{url=new URL(value.trim());}catch{throw Error('Enter your LibreTranslate HTTPS server address.');}if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('Use an HTTPS address without credentials, query or fragment.');return url.href.replace(/\/$/,'');}
export function glossary(text){if(text.length>20000)throw Error('Keep the glossary under 20,000 characters.');return text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(line=>{const [source,...rest]=line.split('\t');const target=rest.join('\t').trim();if(!source||!target)throw Error('Use one source term, a tab, and its expected translation on each glossary line.');return {source:source.trim(),target};});}
export function termChecks(source,target,terms){const a=source.toLocaleLowerCase(),b=target.toLocaleLowerCase();return terms.filter(t=>a.includes(t.source.toLocaleLowerCase())).map(t=>({...t,found:b.includes(t.target.toLocaleLowerCase())}));}
export function project(state){return {schema:'coolcode.translation.v1',savedAt:new Date().toISOString(),sourceLanguage:language(state.sourceLanguage),targetLanguage:language(state.targetLanguage),source:String(state.source),target:String(state.target),glossary:String(state.glossary||''),provenance:state.provenance||null};}
export function readProject(data,max=12000){if(!data||data.schema!=='coolcode.translation.v1'||typeof data.source!=='string'||typeof data.target!=='string'||data.source.length>max||data.target.length>max*4||typeof data.glossary!=='string'||data.glossary.length>20000)throw Error('This is not a supported Translation Desk project.');const p={sourceLanguage:language(data.sourceLanguage),targetLanguage:language(data.targetLanguage),source:data.source,target:data.target,glossary:data.glossary,provenance:null};if(data.provenance&&typeof data.provenance==='object'&&['browser','libretranslate','manual'].includes(data.provenance.engine)&&Number.isFinite(Date.parse(data.provenance.at)))p.provenance={engine:data.provenance.engine,at:data.provenance.at,edited:Boolean(data.provenance.edited)};return p;}
export function csv(rows){const quote=value=>{let s=String(value??'');if(/^[=+@\t\r-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};return '\uFEFF'+[['Paragraph','Source','Translation'],...rows.map(x=>[x.number,x.source,x.target])].map(row=>row.map(quote).join(',')).join('\r\n');}
export async function translateParagraphs(parts,translate,onProgress=()=>{}){const result=[];for(let i=0;i<parts.length;i++){const text=await translate(parts[i]);if(typeof text!=='string'||!text.trim())throw Error('The engine returned an empty translation.');result.push(text.trim());onProgress(i+1,parts.length);}return result.join('\n\n');}
export async function libreTranslate(base,{q,source,target,apiKey='',signal},fetcher=globalThis.fetch){const response=await fetcher(`${endpoint(base)}/translate`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({q,source:language(source),target:language(target),format:'text',...(apiKey?{api_key:apiKey}:{})}),credentials:'omit',referrerPolicy:'no-referrer',signal});if(!response.ok)throw Error(`Your server returned HTTP ${response.status}. Check its access limits, language support and CORS settings.`);const data=await response.json();if(typeof data.translatedText!=='string'||data.translatedText.length>60000)throw Error('Your server returned an unrecognized translation.');return data.translatedText;}

// Paragraph order is the key used by the review table and CSV. Keep line
// breaks in neighbouring passages, even when multiple passages are identical.
export function reviseParagraph(text, number, replacement, max) {
  const next = replacement.replace(/\r\n?/g,'\n').trim();
  if (!next || paragraphs(next).length !== 1) {
    throw Error('Enter one paragraph without a blank line.');
  }
  const parts = text.replace(/\r\n?/g,'\n').split(/(\n[\t ]*\n+)/);
  let count = 0;
  let found = false;
  for (let i=0; i<parts.length; i+=2) {
    const entry = parts[i];
    if (!entry.trim() || ++count !== number) continue;
    const start = entry.length - entry.trimStart().length;
    parts[i] = entry.slice(0,start) + next + entry.slice(entry.trimEnd().length);
    found = true;
    break;
  }
  let result = parts.join('');
  if (!found) {
    if (number !== count + 1) throw Error('Add missing translations in order.');
    result = count ? result.trimEnd() + '\n\n' + next : next;
  }
  if (result.length > max) throw Error('This edit exceeds the translation character limit.');
  return result;
}
