/** MySQL JSON columns may contain legacy wrappers, arrays, or plain text. */
export function errorText(value:unknown):string {
 if(value==null)return '';
 if(typeof value==='string'){
  const text=value.trim();
  if(text.startsWith('{')||text.startsWith('[')){try{return errorText(JSON.parse(text));}catch{}}
  return text;
 }
 if(Array.isArray(value))return value.map(errorText).filter(Boolean).join('\n');
 if(typeof value==='object')return Object.entries(value).map(([key,item])=>{
  const text=errorText(item);if(!text)return '';
  return key==='legacy'?text:key.replaceAll('_',' ')+': '+text;
 }).filter(Boolean).join('\n');
 return String(value);
}
