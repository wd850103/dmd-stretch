'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname,'..');
const source = fs.readFileSync(path.join(root,'source','original_stripped.html'),'utf8');
const target = fs.readFileSync(path.join(root,'app','data.js'),'utf8');
const failures = [];
function match(pattern) {
  const hit = source.match(pattern); if (!hit) throw new Error('无法从源页提取：'+pattern); return hit[0];
}
function evaluate(code, context) {
  return vm.runInNewContext(code,context || Object.create(null),{timeout:1000});
}
const original = evaluate([match(/const SRC_DOC\s*=[^;]*;/),match(/const SRC_CHARD\s*=[^;]*;/),match(/const DATA\s*=\s*\[[\s\S]*?^\];/m),match(/var VMAP\s*=\s*\{[\s\S]*?^\};/m),'({DATA,VMAP})'].join('\n'));
const output = evaluate(target+'\n;({DATA,VMAP,PRINCIPLES,STAGES,DOSES})');
function strings(value, trail, visit) {
  if (typeof value === 'string') visit(value,trail);
  else if (value && typeof value === 'object') Object.keys(value).forEach(key => strings(value[key],trail+'.'+key,visit));
}
function sameTree(originalValue,currentValue,trail) {
  if (originalValue && typeof originalValue === 'object') {
    if (!currentValue || typeof currentValue !== 'object' || Array.isArray(originalValue) !== Array.isArray(currentValue)) { failures.push('结构缺失：'+trail); return; }
    Object.keys(originalValue).forEach(key => sameTree(originalValue[key],currentValue[key],trail+'.'+key));
    Object.keys(currentValue).filter(key => !Object.prototype.hasOwnProperty.call(originalValue,key)).forEach(key => failures.push('多余字段：'+trail+'.'+key));
  } else if (originalValue !== currentValue) failures.push('不一致：'+trail+'，应为 '+JSON.stringify(originalValue)+'，实际 '+JSON.stringify(currentValue));
}
let total = 0; let missing = 0;
strings(output.DATA,'DATA',(text,trail) => { total++; if (!source.includes(text)) { missing++; failures.push('逐字缺失：'+trail+' '+JSON.stringify(text)); } });
sameTree(original.DATA,output.DATA,'DATA'); sameTree(original.VMAP,output.VMAP,'VMAP');
function textTokens(html) {
  return html.split(/<[^>]*>/).map(text => text.trim()).filter(Boolean);
}
function verifyGuide(functionName,data) {
  const code = match(new RegExp('function '+functionName+'\\(\\)\\{[\\s\\S]*?^\\}','m'));
  const text = evaluate(code+'\n'+functionName+'()',{secHTML:(heading,body) => '<section><h3>'+heading+'</h3>'+body+'</section>'});
  const expected = textTokens(text); const actual = [];
  strings(data,functionName,value => { actual.push(...textTokens(value)); });
  if (expected.length !== actual.length || expected.some((token,index) => token !== actual[index])) {
    failures.push(functionName+' 可见文字或顺序不符');
    expected.forEach((value,index) => { if (value !== actual[index]) failures.push(functionName+'['+index+'] 应为 '+JSON.stringify(value)+'，实际 '+JSON.stringify(actual[index])); });
  }
  return expected.length;
}
const prCount = verifyGuide('renderPrinciple',output.PRINCIPLES);
const stCount = verifyGuide('renderStage',output.STAGES);
const zones = original.DATA.filter(zone => zone.kind === 'zone');
let methodCount = 0; let media = 0;
const doseKeys = [];
zones.forEach(zone => zone.methods.forEach((method,index) => { methodCount++; const key = zone.id+':'+index; doseKeys.push(key); if (!output.DOSES[key]) failures.push('未设置计时剂量：'+key); }));
Object.keys(output.DOSES).filter(key => !doseKeys.includes(key)).forEach(key => failures.push('无对应方法的剂量：'+key));
Object.keys(original.VMAP).forEach(id => Object.keys(original.VMAP[id]).forEach(index => {
  const key = original.VMAP[id][index]; const zone = zones.find(item => item.id === id);
  if (!zone || !zone.methods[index]) failures.push('媒体序号无对应方法：'+id+':'+index);
  ['mp4','webp'].forEach(ext => {
    const filename = path.join(root,'app','media',key+'.'+ext); media++;
    if (!fs.existsSync(filename) || !fs.statSync(filename).isFile()) { failures.push('缺少媒体：'+key+'.'+ext); return; }
    const fd = fs.openSync(filename,'r'); const buffer = Buffer.alloc(12); let length;
    try { length = fs.readSync(fd,buffer,0,12,0); } finally { fs.closeSync(fd); }
    const header = buffer.toString('ascii'); const valid = ext === 'mp4' ? header.slice(4,8) === 'ftyp' : header.slice(0,4) === 'RIFF' && header.slice(8,12) === 'WEBP';
    if (length < 12 || !valid) failures.push('媒体文件头异常：'+key+'.'+ext);
  });
}));
console.log('原页：'+zones.length+' 个部位，'+methodCount+' 个方法。');
console.log('DATA：逐字核对 '+total+' 个字符串（含重复），缺失 '+missing+'。');
console.log('须知：安全原则 '+prCount+' 段、阶段说明 '+stCount+' 段可见文字；对比内容及顺序。');
console.log('剂量 '+doseKeys.length+' 项；VMAP 对应 '+(media/2)+' 组视频/封面，共 '+media+' 个文件。');
failures.forEach(item => console.error(item));
console.log('总缺失/差异：'+failures.length); process.exitCode = failures.length ? 1 : 0;
