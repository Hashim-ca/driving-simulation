// Three small changes to the copy of the PlayCanvas engine that goes into dist/. They save rubbish, not features: the shaders come out letter for letter the same.
//
// Before a shader is compiled, the engine resolves its #if and #include lines one by one, and after each it copies the whole text. For the game's hundred shaders that made 640 MB
// of strings within a few seconds of loading, which is when a phone runs out of memory. Text that is finished is now set aside, so only the rest is copied.
// And 54 Japanese marks in one search pattern are written as codes: with them the browser keeps the whole engine text at two bytes a letter, 5.8 MB instead of 2.9.
// If the engine is updated and the places are not found, the build stops here: look at Preprocessor._preprocess in the new version, or leave this step out.
const SWAPS = [
  ['for(;(c=Da.exec(t))!==null&&!l;){', 'let done="";const aside=()=>{const p=Da.lastIndex;if(p<2048||!Zr._keep(a))return;let q=0;for(const b of a){done+=t.substring(q,b.start);q=b.end;b.start=b.end=0}done+=t.substring(q,p);t=t.substring(p);Da.lastIndex=0};for(;aside(),(c=Da.exec(t))!==null&&!l;){'], // a: the open #if lines, each with the place of its own line, which goes too
  ['return a.length>0&&(l=!0),l?null:t}static _keep(', 'return a.length>0&&(l=!0),l?null:done+t}static _keep('],
];
export const lighter = code => { for (const [a, b] of SWAPS) { if (code.split(a).length !== 2) throw new Error('scripts/engine.mjs: the engine has changed, this is no longer in it once: ' + a); code = code.replace(a, () => b); } return code.replace(/[^\x00-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); };
