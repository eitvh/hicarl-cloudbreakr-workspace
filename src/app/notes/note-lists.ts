export type ListStyle="bullet"|"number"|"task";

export function parseLine(line:string){
  const match=/^([ \t]*)([•*-]|\d{1,9}\.|[☐☑])([ \t]+)/.exec(line);
  if(!match)return null;
  const [,indent,marker]=match;
  const style:ListStyle=marker.endsWith(".")?"number":marker==="☐"||marker==="☑"?"task":"bullet";
  return {style,marker,indent,body:line.slice(match[0].length),prefix:match[0]};
}
