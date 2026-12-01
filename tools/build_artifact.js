'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const read = name => fs.readFileSync(path.join(root,'app',name),'utf8');
const page = read('index.html');
const title = page.match(/<title\b[^>]*>[^<]*<\/title>/i);
const body = page.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i);
if (!title || !body) throw new Error('独立版缺少标题或页面主体，未生成产物。');
function inlineScript(name) {
  const code = read(name).replace(/<\/script(?=[\s/>])/gi,match => '<\\/'+match.slice(2));
  return '<script>\n'+code+'\n</script>';
}
const parts = [title[0],'<meta name="claude:viewport-fit-sides" content="cover">',
  '<style>\n'+read('style.css')+'\n</style>',body[1].trim()];
for (const tag of page.matchAll(/<script defer src="([\w-]+\.js)"><\/script>/g)) parts.push(inlineScript(tag[1]));
const target = path.join(root,'dist','artifact.html');
fs.mkdirSync(path.dirname(target),{recursive:true});
fs.writeFileSync(target,parts.join('\n')+'\n','utf8');
console.log('已生成 dist/artifact.html。发布时，请将 app/media/ 作为同级 media/ 目录上传。');
