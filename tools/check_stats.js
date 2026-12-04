'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const app = path.resolve(__dirname,'..','app');
const sources = ['data.js','faq.js','stats.js'].map(name => new vm.Script(fs.readFileSync(path.join(app,name),'utf8'),{filename:name}));
const testId = '0123456789abcdef0123456789abcdef';
const site = 'https://wd850103.github.io/dmd-stretch/app/index.html?note=private#zone-knee-1';
const optOutKey = 'dmd.mobile.v1.tongji-optout';
const bootstrap = [['_setAutoPageview',false],['_setAutoEventTracking',false]];
const stop = ['_setAutoTracking',false];
const resume = ['_setAutoTracking',true];
const view = slug => ['_trackPageview','/dmd-stretch/app/'+slug];
function browser(options = {}) {
  const url = new URL(options.url || site);
  const store = options.store || new Map(); const scripts = []; const listeners = {}; const storageReads = [];
  let reloads = 0;
  const window = {
    DMD_CONFIG:{baiduTongjiId:options.id},
    location:{protocol:url.protocol,hostname:url.hostname,pathname:url.pathname,hash:url.hash,search:url.search,reload:() => { reloads++; }},
    localStorage:{
      getItem:key => { storageReads.push(key); return store.get(key) || null; },
      setItem:(key,value) => { if (options.readOnly) throw Error('存储只读'); store.set(key,value); },
      removeItem:key => { if (options.readOnly) throw Error('存储只读'); store.delete(key); }
    },
    addEventListener:(type,fn) => { listeners[type] = fn; }
  };
  if (options.noStorage) Object.defineProperty(window,'localStorage',{get:() => { throw Error('存储被拦截'); }});
  const document = {createElement:tag => { assert.equal(tag,'script'); return {}; },head:{appendChild:script => {
    if (options.rejectScript) throw Error('宿主拒绝加载');
    script.queuedAtInsertion = commands(); scripts.push(script);
  }}};
  const context = vm.createContext({window,document});
  sources.forEach(source => source.runInContext(context));
  function commands() { return Array.from(window._hmt || [],command => Array.from(command)); }
  return {api:window.DMDStats,window,scripts,commands,store,listeners,storageReads,reloads:() => reloads};
}
function attempt(fake) {
  fake.api.page('stage'); fake.api.event('stage','select','early');
}
const disabled = [
  {},{id:''},{id:' '},{id:'invalid'},{id:testId+'&note=private'},
  ...['file:///C:/demo.html','about:blank','http://localhost:8000','http://localhost.:8000',
    'https://mobile.localhost:4000/app/','http://127.0.0.1:8000','http://127.0.0.2',
    'http://[::1]:8000','http://192.168.0.8','http://172.31.0.1','http://10.0.0.1',
    'http://[fd00::1]','http://[fe80::1]','http://[::ffff:127.0.0.1]','http://169.254.1.1',
    'http://preview.local','http://device.home.arpa','https://workstation'].map(url => ({id:testId,url}))
];
for (const options of disabled) {
  const fake = browser(options); attempt(fake); fake.api.setEnabled(true); attempt(fake);
  assert.equal(fake.api.available,false); assert.equal(fake.api.allowed(),false); assert.equal(fake.scripts.length,0);
  assert.equal(Object.prototype.hasOwnProperty.call(fake.window,'_hmt'),false); assert.deepEqual(fake.storageReads,[]);
}
console.log('禁用场景通过：空或错误 ID、本地文件、回环与局域网均未加载脚本或建立统计队列。');

const online = browser({id:testId}); const stats = online.api;
assert.equal(stats.available,true); assert.equal(stats.allowed(),true); assert.equal(online.scripts.length,1);
assert.deepEqual(online.scripts[0].queuedAtInsertion,bootstrap); assert.deepEqual(online.commands(),bootstrap);
stats.page('stage'); stats.page('stage'); stats.page('today');
assert.equal(online.scripts.length,1); assert.equal(online.scripts[0].async,true);
assert.equal(online.scripts[0].src,'https://hm.baidu.com/hm.js?'+testId); assert.equal(online.scripts[0].referrerPolicy,'strict-origin-when-cross-origin');
online.scripts[0].onload();
const sequence = [['zones'],['zone','knee'],['zone','knee'],['follow','knee'],['timer'],['follow','timer'],['qa'],['qa','pain'],['qa','danger-signs'],['guide'],['guide'],['qa'],['history'],['zone','knee']];
sequence.forEach(args => stats.page(...args));
stats.page('用户输入'); stats.page('history?name=private'); stats.page('zone','knee?note=private'); stats.page('zone','__proto__');
stats.page('qa-pain'); stats.page('qa?search=private');
const expectedPaths = ['stage','today','zones','zone/knee','follow/knee','timer','follow/timer','qa','guide','qa','history','zone/knee'];
assert.deepEqual(online.commands(),bootstrap.concat(expectedPaths.map(slug => ['_trackPageview','/dmd-stretch/app/'+slug])));
for (const [url,expected] of [['http://wd850103.github.io/dmd-stretch/app/','/dmd-stretch/app/today'],['https://example.org/share/牵伸.html?name=private#abc','/share/today'],['https://example.org/','/today']]) {
  const other = browser({url,id:testId}); other.api.page('today'); other.scripts[0].onload();
  assert.deepEqual(other.commands(),bootstrap.concat([['_trackPageview',expected]]));
}
console.log('默认开启和路由通过：无需同意操作，首次可见页上报一次；同页去重，虚拟路径不带查询串或原始哈希。');

const allowedEvents = [
  ...['early','late','nonamb','unsure'].map(label => ['stage','select',label]),
  ['follow','start','knee-1'],['follow','finish','achilles-3'],
  ...['ok','mild','pain'].map(action => ['feel',action,'knee']),
  ['video','play','knee_passive'],['session','start','1'],['session','start','7'],['history','copy',''],['mark','done','wrist'],
  ['qa','ask','qa-page'],['qa','search',''],...online.window.DMD_FAQ.map(item => ['qa','expand',item.id])
];
const bad = '2030-01-02 示例文字';
const rejected = [
  ['stage','select',bad],['stage','select','seated'],['stage',bad,'early'],[bad,'select','early'],
  ['follow','start','knee-99'],['follow','finish','timer-0'],['follow','skip','knee-1'],['feel','pain',bad],['feel',bad,'knee'],
  ['video','play','media/knee_passive.mp4'],['video','play',bad],['history','copy',bad],['history','copy',{text:bad}],
  ['mark','done','__proto__'],['mark','undo','knee'],['session','start','0'],['session','start','8'],['session','start',bad],
  ['qa','search',bad],['qa','search','qa-page'],['qa','ask',''],['qa','ask','https://example.org/form'],
  ['qa','expand',''],['qa','expand','__proto__'],['qa','expand',bad],['qa','expand','pain?private'],['qa','submit','qa-page']
];
allowedEvents.concat(rejected).forEach(args => stats.event(...args));
const actualEvents = online.commands().filter(command => command[0] === '_trackEvent');
assert.deepEqual(actualEvents,allowedEvents.map(args => ['_trackEvent',...args]));
assert.ok(actualEvents.every(command => command.every(value => !/[\u3400-\u9fff]|\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(value))));
assert.deepEqual([...new Set(online.storageReads)],[optOutKey],'统计模块只能读取退出标记');
console.log('事件白名单通过：问答只接收固定入口、已收录条目和空搜索标签；搜索词、问卷地址及其他自由文本均被丢弃。');

const beforeStop = online.commands();
assert.equal(stats.setEnabled(false),true); assert.equal(online.store.get(optOutKey),'1');
const afterStop = beforeStop.concat([stop]);
stats.event('mark','done','knee'); stats.page('history'); stats.page('guide'); stats.setEnabled(false);
stats.event('qa','search',''); stats.event('qa','ask','qa-page');
assert.deepEqual(online.commands(),afterStop); assert.equal(online.reloads(),0);
const returning = browser({id:testId,store:online.store}); attempt(returning);
assert.equal(returning.api.allowed(),false); assert.equal(returning.scripts.length,0); assert.equal(returning.window._hmt,undefined);
assert.equal(stats.setEnabled(true),true); stats.page('guide'); stats.setEnabled(true); stats.event('history','copy','');
assert.equal(online.store.has(optOutKey),false); assert.equal(online.scripts.length,1);
assert.deepEqual(online.commands(),afterStop.concat([resume,view('guide'),['_trackEvent','history','copy','']]));
console.log('退出与恢复通过：关闭立即生效并跨刷新保存；重新开启只补记当前页一次，随后恢复正常事件。');

const cold = browser({id:testId,store:new Map([[optOutKey,'1']])}); attempt(cold); cold.api.page('zone','knee');
cold.api.page('zone','私密文本'); assert.equal(cold.scripts.length,0); cold.api.setEnabled(true);
cold.api.page('zone','knee'); cold.scripts[0].onload(); assert.deepEqual(cold.commands(),bootstrap.concat([view('zone/knee')]));
for (const reopenBeforeLoad of [false,true]) {
  const pending = browser({id:testId}); attempt(pending); pending.api.page('history');
  pending.api.setEnabled(false); attempt(pending); pending.api.page('guide'); pending.api.event('feel','pain','knee');
  if (reopenBeforeLoad) pending.api.setEnabled(true);
  pending.scripts[0].onload();
  if (!reopenBeforeLoad) {
    assert.deepEqual(pending.commands(),bootstrap.concat([stop]));
    pending.api.setEnabled(true);
  }
  pending.api.page('guide'); assert.equal(pending.scripts.length,1);
  assert.deepEqual(pending.commands(),bootstrap.concat([stop,resume,view('guide')]));
}
const delayed = browser({id:testId}); attempt(delayed); delayed.store.set(optOutKey,'1'); delayed.scripts[0].onload();
delayed.api.event('feel','pain','knee'); assert.deepEqual(delayed.commands(),bootstrap.concat([stop]),'跨标签通知未到时也不补发积压');
const shared = browser({id:testId}); shared.api.page('guide'); shared.scripts[0].onload();
shared.store.set(optOutKey,'1'); shared.listeners.storage({key:optOutKey,newValue:'1'}); shared.api.page('timer');
assert.equal(shared.api.allowed(),false); assert.deepEqual(shared.commands(),bootstrap.concat([view('guide'),stop]));
shared.store.delete(optOutKey); shared.listeners.storage({key:optOutKey,newValue:null}); shared.api.page('timer');
assert.deepEqual(shared.commands(),bootstrap.concat([view('guide'),stop,resume,view('timer')]));
const legacy = browser({id:testId,store:new Map([['dmd.mobile.v1.tongji-consent','旧值']])}); legacy.api.page('today'); legacy.scripts[0].onload();
assert.deepEqual(legacy.commands(),bootstrap.concat([view('today')])); assert.deepEqual([...new Set(legacy.storageReads)],[optOutKey]);
console.log('积压与跨标签通过：脚本加载前后切换都不回放旧浏览或事件；另一标签的退出立即阻止发送，旧同意键不影响新策略。');

const denied = browser({id:testId,noStorage:true}); attempt(denied); assert.equal(denied.api.setEnabled(true),false);
assert.equal(denied.api.allowed(),false); assert.equal(denied.scripts.length,0); assert.equal(denied.window._hmt,undefined);
const readOnly = browser({id:testId,readOnly:true}); attempt(readOnly); assert.equal(readOnly.api.setEnabled(false),false);
readOnly.scripts[0].onload(); attempt(readOnly); readOnly.listeners.storage({key:null}); assert.equal(readOnly.api.allowed(),false);
assert.deepEqual(readOnly.commands(),bootstrap.concat([stop]));
const blocked = browser({id:testId,rejectScript:true}); assert.doesNotThrow(() => attempt(blocked));
const failed = browser({id:testId}); attempt(failed); failed.scripts[0].onerror(); failed.api.page('history'); failed.api.event('history','copy','');
assert.deepEqual(failed.commands(),bootstrap); assert.equal(failed.scripts.length,1);
const throws = browser({id:testId}); attempt(throws); throws.window._hmt = {push:() => { throw Error('接口被拦截'); }};
assert.doesNotThrow(() => { throws.scripts[0].onload(); throws.api.page('timer'); throws.api.event('history','copy',''); });
console.log('故障隔离通过：无法读取退出设置时不加载；无法保存关闭设置时本页保持关闭；脚本或统计接口被拦截时无未捕获异常。');
