'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const app = path.resolve(__dirname,'..','app');
const read = name => fs.readFileSync(path.join(app,name),'utf8');
const data = vm.runInNewContext(read('data.js')+'\n;[DATA,PRINCIPLES,STAGES]',Object.create(null),{timeout:1000});
const items = vm.runInNewContext(read('faq.js')+'\n;window.DMD_FAQ',{window:{}},{timeout:1000});
const categories = new Set(['安全','频率与时长','坚持与配合','动作要领','支具与器械','其他']);
const originals = [];
function collect(value) {
  if (typeof value === 'string') originals.push(value.replace(/<\/?[a-z][^>]*>/gi,''));
  else if (value && typeof value === 'object') Object.values(value).forEach(collect);
}
collect(data);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const privateText = /病历号|(?:^|\D)(?:(?:86)?1[3-9]\d{9}|[1-9]\d{16}[\dXx]|[1-9]\d{14})(?!\d)/;
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value+'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === value;
}
const errors = []; const ids = new Set(); let excerpts = 0;
if (!Array.isArray(items)) errors.push('DMD_FAQ 必须为数组');
else items.forEach((item,index) => {
  const slot = '第 '+(index+1)+' 条';
  if (!item || typeof item !== 'object' || Array.isArray(item)) { errors.push(slot+'：不是问答对象'); return; }
  const validId = typeof item.id === 'string' && /^[a-z][a-z0-9_-]*$/i.test(item.id);
  const at = validId ? slot+'（'+item.id+'）' : slot;
  if (!validId) errors.push(at+'：缺少有效的英文短标识 id');
  else if (ids.has(item.id)) errors.push(at+'：id 重复');
  ids.add(item.id);
  if (!categories.has(item.cat)) errors.push(at+'：分类不在允许列表中');
  if (item.source === 'guide') { if (!nonempty(item.from)) errors.push(at+'：摘录须填写 from'); }
  else if (item.source === 'therapist') { if (!nonempty(item.by)) errors.push(at+'：康复师回复须填写 by'); }
  else errors.push(at+'：source 只能是 guide 或 therapist');
  if ((item.source === 'therapist' || item.date !== undefined) && !validDate(item.date)) errors.push(at+'：date 须为有效日期 YYYY-MM-DD');
  function checkText(value,field,excerpt) {
    if (!nonempty(value)) { errors.push(at+' '+field+'：须为非空字符串'); return; }
    if (privateText.test(value)) { errors.push(at+' '+field+'：含疑似个人信息，请脱敏'); return; }
    if (excerpt) {
      if (originals.some(original => original.includes(value))) excerpts++;
      else errors.push(at+' '+field+'：指导原文中找不到 '+JSON.stringify(value));
    }
  }
  checkText(item.q,'q',false);
  if (!Array.isArray(item.a) || !item.a.length) { errors.push(at+'：a 须为非空段落数组'); return; }
  item.a.forEach((part,partIndex) => {
    const field = 'a['+partIndex+']'; const excerpt = item.source === 'guide';
    if (typeof part === 'string') checkText(part,field,excerpt);
    else if (part && typeof part === 'object' && !Array.isArray(part)) {
      checkText(part.label,field+'.label',excerpt); checkText(part.text,field+'.text',excerpt);
    } else errors.push(at+' '+field+'：须为字符串或含 label、text 的对象');
  });
});
errors.forEach(error => console.error(error));
console.log('问答 '+(Array.isArray(items) ? items.length : 0)+' 条；已逐字匹配摘录 '+excerpts+' 处（含小标题）；问题 '+errors.length+' 项。');
process.exitCode = errors.length ? 1 : 0;
