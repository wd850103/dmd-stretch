'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname,'..');
const app = path.join(root,'app');
const read = name => fs.readFileSync(path.join(app,name),'utf8');
const data = read('data.js');
const vmap = vm.runInNewContext(data+'\n;VMAP',Object.create(null),{timeout:1000});
const keys = Array.from(new Set(Object.values(vmap).reduce((all,methods) => all.concat(Object.values(methods)),[])));
if (!keys.length || keys.some(key => typeof key !== 'string' || !/^[a-z0-9_-]+$/i.test(key))) throw new Error('VMAP 中的媒体标识无效。');

const base64 = (key,ext) => fs.readFileSync(path.join(app,'media',key+'.'+ext)).toString('base64');
const posters = keys.map(key => '<meta name="dmd-poster" id="poster-'+key+'" content="data:image/webp;base64,'+base64(key,'webp')+'">');
const videos = keys.map(key => '<script type="application/octet-stream" id="vid-'+key+'">'+base64(key,'mp4')+'</script>');
const inlineScript = code => '<script>\n'+code.replace(/<\/script(?=[\s/>])/gi,match => '<\\/'+match.slice(2))+'\n</script>';
const policy = "default-src 'none'; script-src 'unsafe-inline' https://hm.baidu.com; style-src 'unsafe-inline'; img-src data: https://hm.baidu.com; media-src blob:; connect-src https://hm.baidu.com; base-uri 'none'; form-action 'none'";

let page = read('index.html');
function replaceOne(pattern,value) {
  let count = 0;
  page = page.replace(pattern,() => { count++; return value; });
  if (count !== 1) throw new Error('入口模板应有且仅有一处匹配：'+pattern);
}
replaceOne(/<meta\b[^>]*http-equiv="Content-Security-Policy"[^>]*>/gi,'<meta http-equiv="Content-Security-Policy" content="'+policy+'">');
replaceOne(/<link rel="stylesheet" href="style\.css">/g,'<style>\n'+read('style.css').replace(/<\/style(?=[\s/>])/gi,match => '<\\/'+match.slice(2))+'\n</style>');
const scripts = [];
page = page.replace(/<script defer src="([\w-]+\.js)"><\/script>/g,(tag,name) => {
  scripts.push(inlineScript(name === 'data.js' ? data : read(name)));
  return name === 'data.js' ? posters.join('\n  ') : '';
});
replaceOne(/<\/body>/gi,scripts.concat(videos,'</body>').join('\n'));

const target = path.join(root,'dist','DMD家庭牵伸-单文件版.html');
fs.mkdirSync(path.dirname(target),{recursive:true});
fs.writeFileSync(target,page,'utf8');
const size = fs.statSync(target).size;
console.log('已生成 dist/DMD家庭牵伸-单文件版.html：'+keys.length+' 组视频/封面，'+size+' 字节（'+(size/1048576).toFixed(2)+' MiB）。');
