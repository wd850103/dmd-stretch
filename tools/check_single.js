'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname,'..');
const read = name => fs.readFileSync(path.join(root,name),'utf8');
const html = read('dist/DMD家庭牵伸-单文件版.html');
const verify = (condition,detail) => { if (!condition) throw new Error(detail); };
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const head = html.slice(0,html.indexOf('</head>'));
verify(/^<!doctype html>\s*<html lang="zh-CN">\s*<head>/i.test(head) && /<body>/.test(html),'单文件文档结构不完整。');
verify(/<meta name="viewport"[^>]*viewport-fit=cover/.test(head),'缺少安全区视口。');
const csp = head.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i);
const policy = "default-src 'none'; script-src 'unsafe-inline' https://hm.baidu.com; style-src 'unsafe-inline'; img-src data: https://hm.baidu.com; media-src blob:; connect-src https://hm.baidu.com; base-uri 'none'; form-action 'none'";
verify(csp && csp[1] === policy,'单文件 CSP 不符。');
const style = head.match(/<style>([\s\S]*?)<\/style>/);
verify(style && style[1].trim() === read('app/style.css').trim().replace(/<\/style(?=[\s/>])/gi,match => '<\\/'+match.slice(2)),'内联样式与源文件不符。');
verify(!/<link\b[^>]*\brel="stylesheet"/i.test(head),'仍在加载外部样式。');

const scripts = Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi));
const scriptNames = ['config.js','data.js','faq.js','stats.js','app.js'];
scriptNames.forEach((name,index) => {
  const script = scripts[index];
  verify(script && !script[1].trim() && script.index > html.indexOf('<body>'),'脚本缺失、外链或位置错误：'+name);
  const code = read('app/'+name).replace(/<\/script(?=[\s/>])/gi,match => '<\\/'+match.slice(2));
  verify(script[2].trim() === code.trim(),'内联脚本与源文件不符：'+name);
  const result = spawnSync(process.execPath,['--check','-'],{input:script[2],encoding:'utf8'});
  if (result.error) throw result.error;
  verify(result.status === 0,'内联脚本语法错误：'+name+'\n'+result.stderr);
});
const vmap = vm.runInNewContext(read('app/data.js')+'\n;VMAP',Object.create(null),{timeout:1000});
const keys = new Set(Object.values(vmap).reduce((all,methods) => all.concat(Object.values(methods)),[]));
verify(keys.size === 11,'VMAP 预期有 11 个不同视频。');
const checked = {webp:new Set(),mp4:new Set()};
function verifyAsset(key,ext,encoded) {
  verify(keys.has(key) && !checked[ext].has(key),'出现未知或重复媒体：'+key+'.'+ext);
  const bytes = Buffer.from(encoded,'base64');
  verify(bytes.length && bytes.toString('base64') === encoded,'Base64 不完整：'+key+'.'+ext);
  verify(digest(bytes) === digest(fs.readFileSync(path.join(root,'app','media',key+'.'+ext))),'SHA-256 不一致：'+key+'.'+ext);
  checked[ext].add(key);
}
for (const poster of head.matchAll(/<meta name="dmd-poster" id="poster-([\w-]+)" content="data:image\/webp;base64,([^"]+)">/g)) verifyAsset(poster[1],'webp',poster[2]);
for (const block of scripts.slice(scriptNames.length)) {
  const tag = block[1].trim().match(/^type="application\/octet-stream" id="vid-([\w-]+)"$/);
  verify(tag,'应用脚本后有非视频脚本。');
  verifyAsset(tag[1],'mp4',block[2]);
}
verify(checked.webp.size === keys.size && checked.mp4.size === keys.size,'视频或封面缺失。');
const last = scripts[scripts.length-1];
verify(/^\s*<\/body>\s*<\/html>\s*$/i.test(html.slice(last.index+last[0].length)),'视频块不在文档末尾。');
console.log('文档、CSP、内联样式及 '+scriptNames.length+' 个可执行脚本检查通过。');
console.log('SHA-256 与原件一致：视频 '+checked.mp4.size+'/'+keys.size+'，封面 '+checked.webp.size+'/'+keys.size+'。');
console.log('单文件大小：'+Buffer.byteLength(html,'utf8')+' 字节。');
