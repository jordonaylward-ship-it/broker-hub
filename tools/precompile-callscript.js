// Usage: npm i @babel/standalone@7.23.9, then node tools/precompile-callscript.js index.html index.html
// Run after every Hub build so the Call Script ships ready to run, with no Babel on the phone.
// Precompile the Call Script's text/babel block so the phone never downloads or runs Babel.
const fs=require('fs');
const B=require('@babel/standalone');
const [,, inFile, outFile]=process.argv;
const s=fs.readFileSync(inFile,'utf8');
const unesc=t=>t.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const esc=t=>t.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const a=s.indexOf('id="frame-closer"'); const k=s.indexOf('srcdoc="',a)+8; const e=s.indexOf('"',k);
const raw=s.slice(k,e); const d=unesc(raw);
if(esc(d)!==raw){ console.error('escape scheme mismatch'); process.exit(1); }
const open='<script type="text/babel">'; const i=d.indexOf(open); const j=d.indexOf('</script>',i);
const jsx=d.slice(i+open.length,j);
const js=B.transform(jsx,{presets:['react','env'],sourceType:'script'}).code;  // same presets the browser uses today
if(/<\/script/i.test(js)) { console.error('closing tag inside code'); process.exit(1); }
let nd=d.slice(0,i)+d.slice(j+'</script>'.length);                     // take the babel block out
nd=nd.replace(/<script src="https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/babel-standalone\/[^"]+"[^>]*><\/script>\s*/,'');
if(nd.includes('babel-standalone')) { console.error('babel tag still there'); process.exit(1); }
const last=nd.lastIndexOf('</body>');                                    // run last, exactly as Babel ran it, after the other scripts
nd=nd.slice(0,last)+'<script>\n'+js+'\n</script>'+nd.slice(last);
fs.writeFileSync(outFile, s.slice(0,k)+esc(nd)+s.slice(e));
console.log('jsx',jsx.length,'js',js.length,'old file',s.length,'new file',s.slice(0,k).length+esc(nd).length+s.slice(e).length);
