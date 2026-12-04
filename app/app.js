(function () {
  'use strict';

  const zones = DATA.filter(zone => zone.kind === 'zone');
  const zoneById = Object.create(null);
  zones.forEach(zone => { zoneById[zone.id] = zone; });
  const allIds = zones.map(zone => zone.id);
  const stageOptions = [
    {id:'early', title:'早期独走', age:'约 0~7 岁', focus:['achilles','hamstring']},
    {id:'late', title:'晚期独走', age:'约 8~10 岁', focus:['achilles','knee','hipflex','quad']},
    {id:'seated', title:'不能行走', age:'', focus:['wrist','forearm','achilles','hamstring','knee','quad','hipflex']},
    {id:'unsure', title:'不确定 / 先看看', age:'', focus:allIds}
  ];
  const labels = {ok:'很轻松 / 有牵拉感，能接受', mild:'有点酸，休息后好了', pain:'疼，停下来了'};
  const doc = document;
  const stats = window.DMDStats || {available:false, page() {}, event() {}};
  const main = doc.getElementById('main');
  const top = doc.getElementById('top');
  const dock = doc.getElementById('dock');
  const shell = doc.getElementById('shell');
  const todayHash = '#today';
  const sheet = doc.getElementById('confirm-layer');
  const sheetCancel = doc.getElementById('sheet-cancel');
  const sheetAccept = doc.getElementById('sheet-accept');
  let sheetRequest = null;
  function openSheet(title, detail, acceptLabel, cancelLabel, onAccept) {
    if (sheetRequest) return;
    sheetRequest = {onAccept:onAccept, opener:doc.activeElement};
    doc.getElementById('sheet-title').textContent = title;
    doc.getElementById('sheet-detail').textContent = detail;
    sheetAccept.textContent = acceptLabel; sheetCancel.textContent = cancelLabel;
    sheet.hidden = false; doc.body.classList.add('sheet-open');
    sheetCancel.focus({preventScroll:true}); shell.setAttribute('aria-hidden','true');
    if ('inert' in shell) shell.inert = true;
  }
  function closeSheet(accepted) {
    if (!sheetRequest) return;
    const request = sheetRequest; sheetRequest = null;
    if ('inert' in shell) shell.inert = false;
    shell.removeAttribute('aria-hidden'); sheet.hidden = true; doc.body.classList.remove('sheet-open');
    const opener = request.opener;
    (opener && shell.contains(opener) && !opener.disabled ? opener : main).focus({preventScroll:true});
    if (accepted) request.onAccept();
  }
  function sheetKey(event) {
    if (!sheetRequest) return;
    if (event.key === 'Escape' || event.key === 'Esc') {
      event.preventDefault(); event.stopPropagation(); closeSheet(false);
    } else if (event.key === 'Tab') {
      event.preventDefault(); (doc.activeElement === sheetCancel ? sheetAccept : sheetCancel).focus();
    }
  }
  const storageKeys = {settings:'dmd.mobile.v1.settings', records:'dmd.mobile.v1.records', timer:'dmd.mobile.v1.timer'};
  let storageProblem = false;
  const object = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
  function readLocal(key) {
    try { const value = JSON.parse(localStorage.getItem(key)); return object(value) ? value : {}; }
    catch (error) { storageProblem = true; return {}; }
  }
  let toastId = 0;
  function message(text) {
    const notice = doc.getElementById('notice');
    notice.textContent = text; notice.classList.add('visible');
    clearTimeout(toastId); toastId = setTimeout(() => notice.classList.remove('visible'), 3200);
  }
  function writeLocal(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (error) { storageProblem = true; message('本机存储不可用，本次更改只在当前页面保留。'); }
  }
  const HOST_THEME = (function(){ const t = document.documentElement.getAttribute('data-theme'); return t === 'light' || t === 'dark' ? t : ''; })();
  const prefs = {stage:'', theme:'auto', voice:true, sound:true, vibrate:true, order:'alternate', methods:{}};
  const savedPrefs = readLocal(storageKeys.settings);
  if (stageOptions.some(stage => stage.id === savedPrefs.stage)) prefs.stage = savedPrefs.stage;
  if (['auto','light','dark'].indexOf(savedPrefs.theme) !== -1) prefs.theme = savedPrefs.theme;
  if (savedPrefs.order === 'block') prefs.order = 'block';
  ['voice','sound','vibrate'].forEach(key => { if (typeof savedPrefs[key] === 'boolean') prefs[key] = savedPrefs[key]; });
  function validMethod(id, index) { return zoneById[id] && Number.isInteger(index) && index >= 0 && index < zoneById[id].methods.length; }
  allIds.forEach(id => { if (object(savedPrefs.methods) && validMethod(id, savedPrefs.methods[id])) prefs.methods[id] = savedPrefs.methods[id]; });
  function savePrefs() { writeLocal(storageKeys.settings, prefs); }
  const selectedMethod = id => prefs.methods[id] || 0;
  const selectedStage = () => stageOptions.find(stage => stage.id === prefs.stage) || stageOptions[3];
  const doseFor = (id, index) => DOSES[id + ':' + index];
  const estimate = dose => dose.sides * dose.reps * (dose.hold + dose.rest);
  const minutes = seconds => Math.ceil(seconds / 60);
  const pad = number => String(number).padStart(2, '0');
  const clock = seconds => pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60);
  const upper = id => id === 'wrist' || id === 'forearm';
  const weekdays = ['日','一','二','三','四','五','六'];
  function dateKey(date) { return [date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('-'); }
  function offsetDay(day, offset) { return new Date(day.getFullYear(), day.getMonth(), day.getDate()+offset, 12); }
  const today = () => dateKey(new Date());
  let days = readLocal(storageKeys.records);
  function dayRecord(key) {
    const stored = days[key];
    return {done:object(stored) && Array.isArray(stored.done) ? stored.done.filter(id => allIds.indexOf(id) !== -1) : [],
      entries:object(stored) && Array.isArray(stored.entries) ? stored.entries.filter(entry => object(entry) && (entry.id === 'timer' || validMethod(entry.id, entry.method)) && Object.prototype.hasOwnProperty.call(labels,entry.feel)) : []};
  }
  function writeDay(mutate) {
    const key = today(); const record = dayRecord(key);
    mutate(record); days[key] = record; writeLocal(storageKeys.records,days);
  }
  function toggleDone(id) {
    if (!zoneById[id]) return;
    writeDay(record => { record.done = record.done.indexOf(id) < 0 ? record.done.concat(id) : record.done.filter(other => other !== id); });
  }
  const doneToday = id => dayRecord(today()).done.indexOf(id) !== -1;
  const esc = text => String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const rich = text => esc(text).replace(/&lt;(\/?strong)&gt;/g,'<$1>');
  const iconPaths = {
    sprout:'<path d="M5 19c.8-6 4.5-10.7 12.5-13M7.3 14.3C5 9.5 9.2 4.2 19.5 3.8c.2 8.5-3.6 14-10.5 12.1M4 20h15"/>',
    today:'<rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M7 3v4m10-4v4M4 10h16m-12 5 2.5 2.5L16 13"/>',
    zones:'<path d="M12 3 3 8l9 5 9-5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
    timer:'<circle cx="12" cy="14" r="7.8"/><path d="M9 2h6m-3 0v4m6.8 2.2 1.5-1.6M12 10v4l2.4 1.5"/>',
    qa:'<path d="M5.5 4.5h13a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5h-8L5 21v-3.5A2.5 2.5 0 0 1 3 15V7a2.5 2.5 0 0 1 2.5-2.5Z"/><path d="M7 9h10m-10 4h6"/>',
    guide:'<path d="M3 4.6c3.4-.8 6.3-.1 9 2.1 2.7-2.2 5.6-2.9 9-2.1v14.8c-3.4-.8-6.3-.1-9 2-2.7-2.1-5.6-2.8-9-2V4.6Zm9 2.1v14.7"/>',
    history:'<path d="M4 10a8.3 8.3 0 1 1 .8 7M4 5v5h5m3-2v5l3 2"/>',
    back:'<path d="m14.8 5-7 7 7 7"/>', forward:'<path d="m9 6 6 6-6 6"/>', down:'<path d="m6 9 6 6 6-6"/>',
    check:'<path d="m5 12 4.5 4.5L19 7"/>', play:'<path d="m8 4 12 8-12 8z"/>', pause:'<path d="M8 5v14m8-14v14"/>',
    alert:'<path d="m10.5 4-8 14a1.6 1.6 0 0 0 1.4 2.4h16.2a1.6 1.6 0 0 0 1.4-2.4l-8-14a1.7 1.7 0 0 0-3 0Z"/><path d="M12 9v4m0 3v.2"/>',
    film:'<rect x="2.8" y="5" width="13.5" height="14" rx="2.8"/><path d="m16.3 10 5-3v10l-5-3"/>',
    flag:'<path d="M6 21V4m.2 1c3.3-3.2 6.1 2.5 12 .2v8.4c-6 2.4-8.5-3.1-12 .2"/>',
    copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3"/>',
    adjust:'<path d="M4 7h8m4 0h4M4 17h3m4 0h9"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'
  };
  function icon(name) { return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+iconPaths[name]+'</svg>'; }
  const brand = '<span class="brand-mark">'+icon('sprout')+'</span><span>DMD 家庭牵伸</span>';
  function btn(action, body, cls, attrs) { return '<button type="button" class="'+(cls || 'soft-button')+'" data-action="'+action+'" '+(attrs || '')+'>'+body+'</button>'; }
  function link(hash, body, cls, attrs) { return '<a data-nav href="'+esc(hash)+'" class="'+(cls || 'plain')+'" '+(attrs || '')+'>'+body+'</a>'; }
  function zoneHash(id, index) { return '#zone-'+id+'-'+index; }
  function followHash(id, index) { return '#follow-'+id+(id === 'timer' ? '' : '-'+index); }
  function section(title, content, cls) { return '<section class="panel '+(cls || '')+'"><h2>'+esc(title)+'</h2>'+content+'</section>'; }
  const bullets = list => '<ul class="bullets">'+list.map(text => '<li>'+esc(text)+'</li>').join('')+'</ul>';
  const numberBadge = zone => '<span class="number" aria-label="部位 '+zone.no+'">'+zone.no+'</span>';
  const badge = zone => '<span class="tag'+(zone.hot ? ' hot' : '')+'">'+esc(zone.badge)+'</span>';
  const stepsList = method => '<ol class="steps">'+method.steps.map(text => '<li>'+esc(text)+'</li>').join('')+'</ol>';
  const dosePills = method => '<ul class="pills">'+method.dose.map(text => '<li>'+esc(text)+'</li>').join('')+'</ul>';
  const emptyVideo = '这个动作暂时没有示范视频，第一次做请让康复师当面教。';
  const videoUrls = Object.create(null);
  function mediaPoster(key) {
    const poster = doc.getElementById('poster-'+key);
    return poster ? poster.content : 'media/'+key+'.webp';
  }
  function mediaVideo(key) {
    if (!doc.getElementById('poster-'+key)) return 'media/'+key+'.mp4';
    if (!videoUrls[key]) {
      const block = doc.getElementById('vid-'+key);
      if (!block) throw new Error('视频数据还未就绪');
      const binary = atob(block.textContent);
      if (!binary.length) throw new Error('视频数据为空');
      const bytes = new Uint8Array(binary.length);
      for (let offset=0; offset<bytes.length; offset++) bytes[offset] = binary.charCodeAt(offset);
      videoUrls[key] = URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));
    }
    return videoUrls[key];
  }
  function prepareVideo(video) {
    const key = video.dataset.mediaKey;
    if (!key || video.hasAttribute('src')) return true;
    try { video.src = mediaVideo(key); video.controls = true; video.load(); return true; }
    catch (error) {
      video.removeAttribute('src'); video.controls = false;
      message('未能载入示范视频，请稍后重试。'); return false;
    }
  }
  function videoBox(id, index, tools) {
    const key = VMAP[id] && VMAP[id][index];
    if (!key) return '<p class="no-video">'+icon('film')+esc(emptyVideo)+'</p>';
    const poster = mediaPoster(key);
    const source = poster.indexOf('data:') === 0 ? ' data-media-key="'+esc(key)+'"' : ' controls src="'+esc(mediaVideo(key))+'"';
    return '<div class="video-frame"><video preload="none" playsinline webkit-playsinline data-video-key="'+esc(key)+'" poster="'+esc(poster)+'"'+source+' aria-label="'+esc(zoneById[id].methods[index].tab)+'示范视频"></video>'+btn('play-video',icon('play')+'播放示范','poster-play','aria-label="播放'+esc(zoneById[id].methods[index].tab)+'示范视频"')+'</div>'+
      (tools ? '<div class="video-tools">'+btn('slow','0.5× 慢放','chip','aria-pressed="false"')+btn('loop','循环','chip','aria-pressed="false"')+'</div>' : '');
  }

  function topbar(title, options) {
    options = options || {};
    const left = options.back ? btn('back',icon('back')+'<span>返回</span>','bar-back') : '<span class="brand">'+brand+'</span>';
    const right = options.right || (!options.back && title ? '<span class="small-label">'+esc(title)+'</span>' : '<span></span>');
    top.innerHTML = '<div class="top-inner">'+left+(options.back ? '<strong class="bar-title">'+esc(title)+'</strong>' : '')+right+'</div>';
    doc.title = (title ? title+' · ' : '')+'DMD 家庭牵伸';
  }
  function navbar(active) {
    const items = [['today','今天'],['zones','动作'],['timer','计时'],['qa','问答'],['guide','须知']];
    const stop = active === 'today' ? link('#guide-signals','<span>⚠ 出现这些情况先停下</span>'+icon('forward'),'stop-strip') : '';
    dock.className = 'dock'; dock.hidden = false;
    dock.innerHTML = stop+'<nav class="tabbar" aria-label="主导航">'+items.map(pair => link('#'+pair[0],icon(pair[0])+'<span>'+pair[1]+'</span>',pair[0] === active ? 'tab active' : 'tab',pair[0] === active ? 'aria-current="page"' : '')).join('')+'</nav>';
  }
  function titleBlock(kicker, title, sub) {
    return '<div class="page-title"><p class="eyebrow">'+esc(kicker)+'</p><h1>'+esc(title)+'</h1>'+(sub ? '<p class="sub">'+esc(sub)+'</p>' : '')+'</div>';
  }
  function showStage() {
    const first = !prefs.stage;
    topbar('选择阶段',first ? {right:'<span class="small-label">首次使用</span>'} : {back:true});
    dock.hidden = true;
    main.innerHTML = '<div class="stage-picker">'+titleBlock('家庭牵伸计划','选择孩子当前的阶段','按阶段查看今天的重点部位。以后可以随时更改。')+
      '<div class="stage-options">'+stageOptions.map((stage,index) => {
        const desc = index < 3 ? STAGES.cards[index].rows[STAGES.cards[index].rows.length-1][1] : '按编号查看全部 7 个部位';
        return btn('choose-stage','<span class="stage-index">'+(index < 3 ? '0'+(index+1) : '？')+'</span><span class="pick-copy"><strong>'+esc(stage.title)+'</strong>'+(stage.age ? '<span class="pick-age">（'+stage.age+'）</span>' : '')+'<span class="pick-hint">'+esc(desc)+'</span></span>'+icon(prefs.stage === stage.id ? 'check' : 'forward'),'pick'+(stage.id === prefs.stage ? ' chosen' : ''),'data-id="'+stage.id+'"');
      }).join('')+'</div><p class="source-note">'+icon('guide')+esc(STAGES.extras[0])+'</p>'+statsNotice(true)+'</div>';
  }
  function ring(fraction, name) {
    return '<svg class="'+name+'" viewBox="0 0 120 120" aria-hidden="true"><circle class="ring-track" cx="60" cy="60" r="53"/><circle class="ring-fill" cx="60" cy="60" r="53" stroke-dasharray="333.01 333.01" stroke-dashoffset="'+(333.01*(1-Math.max(0,Math.min(1,fraction)))).toFixed(2)+'" transform="rotate(-90 60 60)"/></svg>';
  }
  function weekPanel(now) {
    const monday = offsetDay(now, -((now.getDay()+6)%7)); const nowKey = dateKey(now); let count = 0;
    const items = Array.from({length:7}, (unused,index) => {
      const date = offsetDay(monday,index); const key = dateKey(date); const lit = dayRecord(key).done.length > 0;
      if (lit) count++;
      return '<li class="'+(lit ? 'lit ' : '')+(key === nowKey ? 'current' : '')+'" aria-label="'+key+(lit ? ' 已打卡' : ' 未打卡')+'"><span>周'+weekdays[date.getDay()]+'</span><span class="day-dot">'+(lit ? icon('check') : date.getDate())+'</span></li>';
    });
    return '<section class="panel week"><div class="section-cap"><h2>本周打卡</h2><span class="micro">周一至周日</span></div><ul class="weekdays">'+items.join('')+'</ul><p class="week-caption">本周已做 <strong>'+count+'</strong> 天 · 建议每周至少 4~6 天，最好每天</p></section>';
  }
  function weekDate(date) { return date.getFullYear()+' 年 '+(date.getMonth()+1)+' 月 '+date.getDate()+' 日 · 周'+weekdays[date.getDay()]; }
  function methodSelect(zone, selected) {
    const options = zone.methods.map((method,index) => '<option value="'+index+'"'+(index === selected ? ' selected' : '')+'>'+esc(method.tab)+'</option>').join('');
    return '<label class="today-method"><span>今天用：</span><select data-method-for="'+zone.id+'" aria-label="'+esc(zone.title)+'今天用的方法">'+options+'</select><span class="select-caret">'+icon('down')+'</span></label>';
  }
  function focusCard(id) {
    const zone = zoneById[id]; const selected = selectedMethod(id); const checked = doneToday(id);
    const check = btn('mark','<span class="check-box">'+(checked ? icon('check') : '')+'</span>','mark'+(checked ? ' on' : ''),'data-id="'+id+'" aria-pressed="'+checked+'" aria-label="'+esc(zone.title)+'：'+(checked ? '取消今天已做' : '标记今天已做')+'"');
    return '<article class="panel focus-card'+(checked ? ' marked' : '')+'"><div class="focus-row">'+link(zoneHash(id,selected),numberBadge(zone)+'<span class="card-copy"><strong>'+esc(zone.title)+'</strong><span class="alias">'+esc(zone.alias)+'</span></span>','card-link')+check+'</div><div class="card-meta">'+badge(zone)+'<span class="duration">'+icon('timer')+'约 '+minutes(estimate(doseFor(id,selected)))+' 分钟</span></div>'+methodSelect(zone,selected)+'</article>';
  }
  function showToday() {
    const now = new Date(); const stage = selectedStage(); const focus = stage.focus;
    const remaining = focus.filter(id => !doneToday(id)); const count = focus.length-remaining.length;
    const seconds = remaining.reduce((sum,id) => sum+estimate(doseFor(id,selectedMethod(id))),0);
    const wholeDay = focus.reduce((sum,id) => sum+estimate(doseFor(id,selectedMethod(id))),0);
    const others = allIds.filter(id => focus.indexOf(id)<0);
    topbar('今天',{right:link('#history',icon('history')+'记录','bar-link')}); navbar('today');
    main.innerHTML = '<section class="day-hero"><div class="hero-copy"><p class="hero-date">'+weekDate(now)+'</p><h1>今天的牵伸</h1>'+link('#stage',icon('adjust')+esc(stage.title)+icon('down'),'stage-link','aria-label="更改阶段：'+esc(stage.title)+'"')+'</div><div class="progress-ring" aria-label="已完成 '+count+' / 重点 '+focus.length+'">'+ring(count/focus.length,'day-ring')+'<div class="ring-text"><span>已完成</span><strong>'+count+'<small> / '+focus.length+'</small></strong><span>重点部位</span></div></div></section>'+weekPanel(now)+
      '<div class="launch-block">'+(wholeDay > 1800 ? '<p class="quantity-note">'+icon('timer')+'今天的量超过 30 分钟，建议分上午、晚上两次做</p>' : '')+
      btn('daily',icon(remaining.length ? 'play' : 'check')+(remaining.length ? '开始今天的牵伸（约 '+minutes(seconds)+' 分钟）' : '今日重点部位已全部完成'),'primary wide',remaining.length ? '' : 'disabled')+'</div>'+
      '<div class="section-cap"><h2>重点部位</h2><span class="micro">'+focus.length+' 个部位</span></div><div class="card-list">'+focus.map(focusCard).join('')+'</div>'+
      (others.length ? '<details class="other" id="other"><summary>其他部位<span>'+others.length+' 个 '+icon('down')+'</span></summary><div class="card-list">'+others.map(focusCard).join('')+'</div></details>' : '')+
      link('#history',icon('history')+'<span>最近 14 天的记录</span>'+icon('forward'),'list-link');
  }
  function libraryItem(zone) {
    const videos = Object.keys(VMAP[zone.id] || {}).length; const checked = doneToday(zone.id);
    return link(zoneHash(zone.id,selectedMethod(zone.id)),numberBadge(zone)+'<span class="card-copy"><strong>'+esc(zone.title)+'</strong><span class="alias">'+esc(zone.alias)+'</span><span class="library-tags">'+badge(zone)+'</span><span class="library-count">'+zone.methods.length+' 个方法 · '+videos+' 个视频 · '+(checked ? '✓ 今天已做' : '今天未做')+'</span></span>'+icon('forward'),'panel library-item');
  }
  function showZones() {
    topbar('动作'); navbar('zones');
    const total = zones.reduce((sum,zone) => sum+zone.methods.length,0);
    const group = (title, items) => '<section class="library-group"><div class="section-cap"><h2>'+title+'</h2><span class="micro">'+items.length+' 个部位</span></div><div class="card-list">'+items.map(libraryItem).join('')+'</div></section>';
    main.innerHTML = titleBlock('按部位查找','动作','7 个部位 · '+total+' 个方法')+group('下肢',zones.filter(zone => !upper(zone.id)))+group('上肢',zones.filter(zone => upper(zone.id)));
  }
  function fold(title, body) { return '<details class="fold"><summary>'+esc(title)+icon('down')+'</summary><div class="fold-body">'+body+'</div></details>'; }
  function showZone(id, index) {
    const zone = zoneById[id]; const method = zone.methods[index]; const checked = doneToday(id);
    topbar('部位详情',{back:true}); navbar('zones');
    const tabs = zone.methods.map((item,number) => btn('method',esc(item.tab),'chip method-tab','data-index="'+number+'" aria-pressed="'+(number === index)+'"')).join('');
    const compare = '<div class="feels"><div class="feel-good"><h3>✓ 应有的感觉</h3>'+bullets(zone.feels)+'</div><div class="feel-bad"><h3>✗ 要避免的情况</h3>'+bullets(zone.bads)+'</div></div>';
    main.innerHTML = '<div class="zone-heading"><div class="section-cap"><span class="zone-kicker">'+numberBadge(zone)+(upper(id) ? '上肢' : '下肢')+'</span>'+badge(zone)+'</div><h1>'+esc(zone.title)+'</h1><p class="sub">'+esc(zone.alias)+'</p></div>'+
      (zone.note ? '<aside class="zone-note">'+esc(zone.note)+'</aside>' : '')+'<div class="method-strip" role="group" aria-label="切换方法">'+tabs+'</div>'+
      '<article class="panel method-body"><h2 class="method-name">'+esc(method.tab)+'</h2>'+videoBox(id,index,true)+'<h3>体位</h3><p>'+esc(method.pos)+'</p><h3>步骤</h3>'+stepsList(method)+'<h3>做多少</h3>'+dosePills(method)+'<div class="method-note"><h3>注意</h3><p>'+esc(method.note)+'</p></div></article>'+
      btn('follow','▶ 跟着做（自动计时）','primary wide')+'<div class="accordion">'+fold('为什么重要','<p>'+esc(zone.why)+'</p>')+fold('怎么发现它紧了','<p>'+esc(zone.signal)+'</p>')+fold('目标角度','<p>'+esc(zone.angle)+'</p>')+fold('孩子应该是什么感觉',compare)+fold('记住这几条',bullets(zone.tips))+'</div>'+
      btn('mark','<span class="check-box">'+(checked ? icon('check') : '')+'</span>今天已做这个部位','wide done-toggle'+(checked ? ' on' : ''),'data-id="'+id+'" aria-pressed="'+checked+'"')+'<p class="source-note">本页为家庭康复训练参考。具体剂量请以康复师给孩子定的方案为准。</p>';
    const strip = main.querySelector('.method-strip'); const chosen = strip.querySelector('[aria-pressed="true"]');
    if (chosen) strip.scrollLeft = Math.max(0, chosen.offsetLeft - strip.clientWidth/2 + chosen.offsetWidth/2);
  }
  function alertPanel() {
    const alert = PRINCIPLES.alerts;
    return '<section id="signals" class="panel alert-panel" tabindex="-1"><p class="eyebrow">'+icon('alert')+esc(alert.title)+'</p><h2>'+esc(alert.label)+'</h2><ul class="bullets">'+alert.items.map((text,index) => '<li>'+(index === 2 ? '<strong>'+esc(text)+'</strong>' : esc(text))+'</li>').join('')+'</ul></section>'+
      '<aside class="important"><p><strong>'+esc(alert.importantTitle)+'</strong>'+esc(alert.important)+'</p></aside>';
  }
  function guideCopy() {
    const pr = PRINCIPLES; const st = STAGES;
    const paragraphs = item => section(item.title,item.paragraphs.map(text => '<p>'+rich(text)+'</p>').join(''));
    const pairs = rows => '<dl class="pairs">'+rows.map(row => '<div><dt>'+esc(row[0])+'</dt><dd>'+rich(row[1])+'</dd></div>').join('')+'</dl>';
    return '<div id="principles">'+titleBlock(pr.badge,pr.title,pr.intro)+paragraphs(pr.purpose)+paragraphs(pr.start)+section(pr.rules.title,'<div class="rules">'+pr.rules.rows.map(row => '<div><h3>'+esc(row[0])+'</h3><p>'+rich(row[1])+'</p></div>').join('')+'</div>')+section(pr.schedule.title,pairs(pr.schedule.rows)+'<p>'+esc(pr.schedule.after)+'</p>')+alertPanel()+'<p class="source-note">'+esc(pr.source)+'</p></div>'+
      '<div id="stages">'+titleBlock(st.badge,st.title,st.intro)+st.cards.map(card => '<section class="panel stage-guide"><h2>'+esc(card.title)+'</h2>'+(card.age ? '<span class="tag">'+esc(card.age)+'</span>' : '')+pairs(card.rows)+'</section>').join('')+section(st.extrasTitle,bullets(st.extras))+'<p class="source-note">'+esc(st.source)+'</p></div>';
  }
  function choices(action, options, value, extra) {
    return '<div class="choices" role="group" '+(extra || '')+'>'+options.map(pair => btn(action,esc(pair[1]),'choice','data-value="'+esc(pair[0])+'" aria-pressed="'+(pair[0] === value)+'"')).join('')+'</div>';
  }
  function preferenceSwitch(key,title) {
    return btn('switch','<span>'+title+'</span><span class="switch-knob" aria-hidden="true"></span>','switch-line','role="switch" aria-checked="'+prefs[key]+'" data-key="'+key+'"');
  }
  function settingsBox() {
    return '<section id="prefs" class="panel settings"><p class="eyebrow">本机偏好</p><h2>设置</h2>'+link('#stage','<span>孩子的阶段</span><strong>'+esc(selectedStage().title)+icon('forward')+'</strong>','settings-stage')+
      '<h3>深色模式</h3>'+choices('theme',[['auto','跟随系统'],['light','浅色'],['dark','深色']],prefs.theme,'aria-label="深色模式"')+
      preferenceSwitch('voice','语音提示')+preferenceSwitch('sound','提示音')+preferenceSwitch('vibrate','震动')+'<p class="micro">语音仅使用设备上的中文声音；不支持时以屏幕提示为准。</p>'+
      '<h3>左右交替方式</h3>'+choices('order',[['alternate','每次换边'],['block','一侧做完再换']],prefs.order,'aria-label="左右交替方式"')+
      '<div class="reset-row"><p class="micro">逐日牵伸记录仅保存在当前设备和浏览器。</p>'+btn('clear','清空记录','danger-outline')+'</div></section>';
  }
  function statsNotice(compact) {
    if (!stats.available) return '';
    if (compact) return '<p class="source-note">'+link('#guide-stats','本站使用百度统计记录访问次数、地区、设备和 IP 地址，用于了解使用情况；孩子的打卡和感受记录只保存在本机。<u>可在「须知」里关闭。</u>')+'</p>';
    const on = stats.allowed();
    const toggle = btn('stats-toggle','<strong>访问统计：'+(on ? '开' : '关')+'</strong><span class="switch-knob" aria-hidden="true"></span>','switch-line','role="switch" aria-label="访问统计" aria-checked="'+on+'"');
    return '<section id="stats" class="panel"><h2>关于访问统计</h2><p>本站使用百度统计记录访问次数、访问时间、所在地区、设备类型和访问 IP 地址，用于了解本指导的使用情况。</p>'+
      '<p>功能使用次数按不含姓名的固定类别统计，包括开始或完成跟着做（部位和方法）、播放视频、选择的阶段与感受类别（如疼痛）、开始今日计划、勾选部位和点击复制。</p>'+
      '<p>问答栏目只统计点击提问入口、展开哪条公开问答和使用搜索的次数，不发送搜索词、问卷链接或提交内容。</p>'+
      '<p>孩子的逐日打卡和感受记录、复制给康复师的文字只保存在本机，不上传给百度。</p>'+
      '<p class="micro">访问统计默认开启，可随时关闭。关闭不影响牵伸和打卡；重新开启只补记当前页面。</p>'+toggle+'</section>';
  }
  function syncStatsToggle() {
    const button = main.querySelector('[data-action="stats-toggle"]');
    if (button && button.getAttribute('aria-checked') !== String(stats.allowed())) refresh(showGuide);
  }
  function publicBeforeStage(target) { return target.page === 'qa' || (stats.available && target.page === 'guide' && target.anchor === 'stats'); }
  function showGuide() {
    if (!prefs.stage) {
      topbar('须知',{back:true}); dock.hidden = true;
      main.innerHTML = '<h1>须知</h1>'+statsNotice(false);
      return;
    }
    topbar('须知'); navbar('guide');
    main.innerHTML = '<div class="section-cap guide-nav"><h1>须知</h1>'+link('#guide-prefs',icon('adjust')+'设置','bar-link')+'</div><nav class="guide-jumps" aria-label="须知目录">'+link('#guide-principles','安全原则','chip')+link('#guide-signals','要警觉的信号','chip')+link('#guide-stages','分阶段','chip')+link('#qa','问答','chip')+'</nav>'+guideCopy()+settingsBox()+statsNotice(false);
  }
  const faqRows = (window.DMD_FAQ || []).map((item,index) => ({
    item:item, index:index, search:[item.q].concat(item.a.map(part => typeof part === 'string' ? part : part.label+'：'+part.text)).join('\n').toLowerCase()
  })).sort((left,right) => Number(right.item.source === 'therapist')-Number(left.item.source === 'therapist') ||
    (right.item.date || '').localeCompare(left.item.date || '') || left.index-right.index);
  const faqById = new Map(faqRows.map(row => [row.item.id,row]));
  const faqCategories = ['安全','频率与时长','坚持与配合','动作要领','支具与器械','其他'].filter(cat => faqRows.some(row => row.item.cat === cat));
  const allQa = {category:'',query:''};
  let qaFilter = allQa;
  function askUrl() {
    const value = (window.DMD_CONFIG || {}).askUrl;
    if (typeof value !== 'string' || !/^https:\/\/[^/\\?#\s]/.test(value) || /[\s\\]/.test(value)) return '';
    try { const url = new URL(value); return url.hostname && !url.username && !url.password ? value : ''; }
    catch (error) { return ''; }
  }
  function askCard() {
    const url = askUrl();
    const button = url ? '<a class="primary wide" data-qa-ask href="'+esc(url)+'" target="_blank" rel="noopener" referrerpolicy="no-referrer">我要提问 / 提建议</a>' :
      '<button class="primary wide" type="button" disabled>提问入口即将开放</button>';
    return section('提问与建议',button+'<p class="qa-warning">这里不是实时回复。孩子牵伸后明显疼痛、肿胀，或尿色变成茶色、酱油色，请立即停止并就医，或直接联系孩子的康复师。</p>'+
      '<p class="micro">请不要填写孩子的姓名、病历号等个人信息。</p>','qa-ask');
  }
  function faqCard(row) {
    const item = row.item; const id = esc(item.id);
    const answer = item.a.map(part => '<p>'+(typeof part === 'string' ? esc(part) : '<strong>'+esc(part.label)+'：</strong>'+esc(part.text))+'</p>').join('');
    const source = item.source === 'therapist' ? '<span class="tag qa-therapist">康复师回复</span> '+esc(item.by)+' · <time>'+esc(item.date)+'</time>' :
      '<span class="tag qa-guide">摘自本指导</span> '+esc(item.from);
    return '<details class="qa-card" id="faq-'+id+'"><summary data-qa-id="'+id+'"><strong>'+esc(item.q)+'</strong>'+icon('down')+'</summary>'+
      '<div class="qa-answer">'+answer+'<p class="qa-source micro">'+source+'</p></div></details>';
  }
  function matchesQa(row) {
    return (!qaFilter.category || row.item.cat === qaFilter.category) && row.search.includes(qaFilter.query.trim().toLowerCase());
  }
  function updateQaResults() {
    main.querySelectorAll('[data-action="qa-category"]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.value === qaFilter.category)));
    let count = 0;
    faqRows.forEach(row => {
      const card = doc.getElementById('faq-'+row.item.id); const visible = matchesQa(row);
      card.hidden = !visible; card.open = visible && row.item.id === route.id;
      if (visible) count++;
    });
    textIfChanged('qa-status',count ? '共 '+count+' 条问答' : (faqRows.length ? '没有找到相关问答，可以点上面的按钮提问' : '康复师精选的问答会陆续放在这里'));
  }
  function changeQaFilter(category,query) {
    if (category === qaFilter.category && query === qaFilter.query) return;
    if (!qaFilter.query.trim() && query.trim()) stats.event('qa','search','');
    qaFilter = {category:category,query:query};
    if (route.id && !matchesQa(faqById.get(route.id))) go('#qa',true,null,true);
    else updateQaResults();
  }
  function showQa() {
    topbar('问答',route.id ? {back:true} : {}); navbar('qa');
    if (!doc.getElementById('qa-search')) {
      const chips = [''].concat(faqCategories).map(cat => btn('qa-category',esc(cat || '全部'),'chip','data-value="'+esc(cat)+'"')).join('');
      main.innerHTML = titleBlock('家庭牵伸指导','问答','家长的提问由康复师挑选后统一回复，放在下面的精选问答里。')+askCard()+
        '<section class="qa-featured" aria-labelledby="qa-heading"><h2 id="qa-heading">精选问答</h2><div class="qa-categories" role="group" aria-label="问答分类">'+chips+'</div>'+
        '<label class="qa-label" for="qa-search">搜索问答</label><input id="qa-search" type="search" placeholder="输入问题或回答中的关键词" autocomplete="off" spellcheck="false">'+
        '<p id="qa-status" class="micro" role="status" aria-live="polite"></p>'+faqRows.map(faqCard).join('')+'</section>'+
        (!prefs.stage ? statsNotice(true) : '')+'<p class="source-note">精选问答为家庭康复训练参考，不能替代康复师的现场评估和指导。</p>';
    }
    const input = doc.getElementById('qa-search'); if (input.value !== qaFilter.query) input.value = qaFilter.query;
    updateQaResults();
  }
  const entryTitle = entry => entry.id === 'timer' ? '独立计时' : zoneById[entry.id].title+'（'+zoneById[entry.id].methods[entry.method].tab+'）';
  function historyRows() {
    const now = new Date();
    return Array.from({length:14}, (unused,index) => { const date = offsetDay(now,-index); const key = dateKey(date); return {date:date,key:key,record:dayRecord(key)}; });
  }
  function historyGroups() {
    const groups = [];
    historyRows().forEach(row => {
      const last = groups[groups.length-1];
      if (row.record.done.length || row.record.entries.length) groups.push({day:row});
      else if (last && !last.day) last.from = row.key;
      else groups.push({from:row.key,to:row.key});
    });
    return groups;
  }
  function gapText(group) { return group.from+(group.to === group.from ? '' : ' 至 '+group.to)+' 无记录'; }
  function summaryText() {
    return 'DMD 家庭牵伸记录｜最近 14 天\n'+historyGroups().map(group => {
      if (!group.day) return gapText(group);
      const row = group.day;
      return row.key+' 周'+weekdays[row.date.getDay()]+'\n已做：'+(row.record.done.map(id => zoneById[id].title).join('、') || '无记录')+'\n感受：'+(row.record.entries.map(entry => entryTitle(entry)+'：'+labels[entry.feel]).join('；') || '未记录');
    }).join('\n\n');
  }
  function showHistory() {
    topbar('牵伸记录',{back:true}); navbar('today');
    const groups = historyGroups(); const count = groups.filter(group => group.day && group.day.record.done.length).length;
    main.innerHTML = titleBlock('本机记录','最近 14 天','已打卡 '+count+' 天。手动勾选仅记录部位，不代填孩子的感受。')+btn('copy',icon('copy')+'复制给康复师','primary wide')+'<div id="copy-fallback"></div><ol class="history-list">'+groups.map(group => {
      if (!group.day) return '<li class="history-gap">'+gapText(group)+'</li>';
      const row = group.day; const record = row.record; const pain = record.entries.some(entry => entry.feel === 'pain');
      return '<li class="panel history-day'+(pain ? ' pain' : '')+'"><div class="section-cap"><h2>'+row.key+' <small>周'+weekdays[row.date.getDay()]+'</small></h2>'+(row.key === today() ? '<span class="tag">今天</span>' : '')+'</div><p>已做：'+(record.done.map(id => esc(zoneById[id].title)).join('、') || '无记录')+'</p>'+
        (record.entries.length ? '<ul class="feedback-list">'+record.entries.map(entry => '<li class="'+(entry.feel === 'pain' ? 'pain-text' : '')+'">'+esc(entryTitle(entry))+'：'+labels[entry.feel]+'</li>').join('')+'</ul>' : '<p class="micro">感受：未记录</p>')+'</li>';
    }).join('')+'</ol>';
  }
  async function copyHistory() {
    const text = summaryText(); const target = doc.getElementById('copy-fallback');
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw Error();
      await navigator.clipboard.writeText(text); message('已复制最近 14 天的记录。');
    } catch (error) {
      if (!target || !main.contains(target)) return;
      target.innerHTML = '<label class="copy-label">自动复制不可用，请长按下方已选中的文字复制。<textarea readonly rows="7" aria-label="可复制的牵伸记录"></textarea></label>';
      const area = target.querySelector('textarea'); area.value = text; area.focus(); area.select(); area.setSelectionRange(0,text.length);
    }
  }
  const custom = {hold:30, reps:1, sides:1, rest:5, long:false};
  const holdLabel = seconds => seconds >= 60 && seconds % 60 === 0 ? (seconds/60)+' 分钟' : seconds+' 秒';
  function countControl(action, label, value, min, max, suffix) {
    return '<div class="stepper"><span>'+label+'</span><div>'+btn(action,'−','step-key','data-delta="-1" aria-label="减少'+label+'"'+(value<=min ? ' disabled' : ''))+'<strong aria-live="polite">'+value+esc(suffix || '')+'</strong>'+btn(action,'+','step-key','data-delta="1" aria-label="增加'+label+'"'+(value>=max ? ' disabled' : ''))+'</div></div>';
  }
  function doseLine(dose, id) {
    const sides = dose.sides === 1 ? (id && id !== 'timer' ? '双侧同时' : '单侧') : (prefs.order === 'alternate' ? '左右交替' : '一侧做完再换');
    return '保持 '+holdLabel(dose.hold)+' × '+dose.reps+(dose.sides === 2 ? ' 次 / 侧' : ' 次')+' · '+sides+' · 约 '+minutes(estimate(dose))+' 分钟';
  }
  function showTimer() {
    topbar('计时'); navbar('timer');
    main.innerHTML = titleBlock('独立工具','计时','按康复师定的方案设置，不关联具体部位。')+
      section('保持时长',choices('preset',[5,10,20,30,60].map(sec=>[sec,sec+' 秒']),custom.hold,'aria-label="保持秒数"')+'<h3>长时计时</h3>'+choices('preset',[[1200,'20 分钟'],[1800,'30 分钟']],custom.hold,'aria-label="长时预设"'))+
      '<section class="panel timer-setup"><h2>重复与间隔</h2>'+countControl('custom-reps','次数（每侧）',custom.reps,1,custom.long ? 1 : 99,'')+'<h3>侧别</h3>'+choices('custom-sides',[[1,'单侧'],[2,'左右交替']],custom.sides,'aria-label="侧别"')+'<h3>放松间隔</h3>'+choices('custom-rest',[[3,'3 秒'],[5,'5 秒'],[10,'10 秒']],custom.rest,'aria-label="放松间隔"')+'</section><div class="timer-estimate"><span>本次计时</span><strong>'+doseLine(custom)+'</strong></div>'+btn('custom-start',icon('play')+'进入计时准备','primary wide');
  }
  let run = null;
  let tickId = 0;
  let screenLock = null;
  let lockTask = null;
  let audio = null;
  const localZh = () => {
    try { return window.speechSynthesis && window.speechSynthesis.getVoices().find(voice => voice.localService === true && /^(zh|cmn|yue)(?:[-_]|$)/i.test(voice.lang)); }
    catch (error) { return null; }
  };
  function say(text) {
    if (!prefs.voice || doc.hidden) return;
    try {
      const voice = localZh(); if (!voice || !window.SpeechSynthesisUtterance) return;
      const speech = window.speechSynthesis; const cue = new SpeechSynthesisUtterance(text);
      cue.voice = voice; cue.lang = voice.lang; cue.rate = 0.95;
      speech.cancel(); speech.resume(); speech.speak(cue);
    } catch (error) { return; }
  }
  function unlockCues() {
    try {
      const Engine = window.AudioContext || window.webkitAudioContext;
      if (prefs.sound && Engine) {
        if (!audio) audio = new Engine();
        if (audio.state !== 'running' && audio.resume) { const result = audio.resume(); if (result && result.catch) result.catch(() => {}); }
        const prime = audio.createBufferSource(); prime.buffer = audio.createBuffer(1,1,audio.sampleRate); prime.connect(audio.destination); prime.start(0);
      }
      if (prefs.voice && window.speechSynthesis) { window.speechSynthesis.getVoices(); window.speechSynthesis.resume(); }
    } catch (error) { return; }
  }
  function beep(kind) {
    if (!prefs.sound || !audio || audio.state !== 'running' || doc.hidden) return;
    try {
      const osc = audio.createOscillator(); const gain = audio.createGain();
      const start = audio.currentTime; const length = kind === 'end' ? 0.34 : (kind === 'gentle' ? 0.18 : 0.08);
      osc.type = 'sine'; osc.frequency.value = kind === 'end' ? 535 : (kind === 'gentle' ? 440 : 725);
      gain.gain.setValueAtTime(0.001,start); gain.gain.exponentialRampToValueAtTime(0.12,start+0.014); gain.gain.exponentialRampToValueAtTime(0.001,start+length);
      osc.connect(gain); gain.connect(audio.destination); osc.start(start); osc.stop(start+length+0.02);
    } catch (error) { return; }
  }
  function endCue() { beep('end'); if (!doc.hidden && prefs.vibrate && navigator.vibrate) { try { navigator.vibrate(200); } catch (error) {} } say('好，慢慢放松'); }
  function hush() { try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (error) {} }
  function wantsLock() { return run && (run.screen === 'prepare' || run.screen === 'active') && !doc.hidden; }
  function releaseLock() {
    const old = screenLock; screenLock = null;
    if (old) { try { const result = old.release(); if (result && result.catch) result.catch(() => {}); } catch (error) {} }
  }
  async function requestLock() {
    if (!wantsLock() || !navigator.wakeLock || !navigator.wakeLock.request || screenLock || lockTask) return;
    const task = {}; lockTask = task;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (wantsLock()) { screenLock = lock; lock.addEventListener('release', () => { if (screenLock === lock) screenLock = null; }); }
      else await lock.release();
    } catch (error) {} finally { if (lockTask === task) lockTask = null; }
  }
  function stopVideo() { main.querySelectorAll('video').forEach(video => video.pause()); }
  function stopTicks() { clearInterval(tickId); tickId = 0; }
  function closeRun(keepSnapshot) {
    stopTicks(); hush(); releaseLock();
    if (!keepSnapshot && current && readLocal(storageKeys.timer).entry === current.key) { try { localStorage.removeItem(storageKeys.timer); } catch (error) {} }
    run = null;
  }
  function makeRun(id, method, queue) {
    return {id:id, method:method, dose:Object.assign({},id === 'timer' ? custom : doseFor(id,method)), queue:queue, order:prefs.order,
      screen:'prepare', phase:'hold', index:0, paused:false, end:0, budget:0, remaining:0, lastSec:-1, milestone:0, feel:'', phaseStart:0};
  }
  function orderInfo(state) {
    const dose = state.dose; const block = state.order === 'block';
    const side = dose.sides === 1 ? '' : ((block ? Math.floor(state.index/dose.reps) : state.index%2) === 0 ? '左' : '右')+(upper(state.id) ? '手' : (state.id === 'timer' ? '侧' : '腿'));
    const rep = dose.sides === 1 ? state.index+1 : (block ? state.index%dose.reps+1 : Math.floor(state.index/2)+1);
    return {side:side,rep:rep};
  }
  function runnerFooter(html) { dock.hidden = false; dock.className = 'dock run-dock'; dock.innerHTML = html; }
  function prepareScreen() {
    const dose = run.dose; const zone = zoneById[run.id]; const method = zone && zone.methods[run.method];
    const range = dose.long ? [1,1] : (dose.range || [1,99]); const holdRange = dose.holdRange || [1,7200];
    topbar('跟着做 · 准备',{back:true});
    main.innerHTML = titleBlock(zone ? zone.title : '独立计时',method ? method.tab : '计时准备','')+
      (method ? '<article class="panel method-body">'+videoBox(run.id,run.method,false)+'<h3>体位</h3><p>'+esc(method.pos)+'</p><h3>步骤</h3>'+stepsList(method)+'</article>' : '')+
      '<section class="panel prep-dose"><p class="eyebrow">本次剂量</p><h2>'+doseLine(dose,run.id)+'</h2>'+(method ? dosePills(method) : '')+
      countControl('prep-hold',dose.long ? '保持时长（分钟）' : '保持时长（秒）',dose.long ? dose.hold/60 : dose.hold,dose.long ? 1 : holdRange[0],dose.long ? 120 : holdRange[1],'')+
      countControl('prep-reps','次数（每侧）',dose.reps,range[0],range[1],'')+'<p class="micro">放松间隔 '+dose.rest+' 秒</p>'+(method ? '<p class="micro">默认值按原文整理，如康复师给孩子定了不同的量，请用 −/+ 调整。</p>' : '')+'</section>';
    runnerFooter(btn('begin',icon('play')+'准备好了，开始','primary wide'));
  }
  function initPhase(phase, start) {
    run.phase = phase; run.phaseStart = start; run.budget = (phase === 'hold' ? run.dose.hold : run.dose.rest)*1000;
    run.end = start+run.budget; run.remaining = run.budget; run.lastSec = -1; run.milestone = 0;
  }
  function phaseHeading() { const info = orderInfo(run); return (info.side ? info.side+' · ' : '')+'第 '+info.rep+' / '+run.dose.reps+' 次'; }
  function begin() {
    if (!run || run.screen !== 'prepare') return;
    stopVideo(); unlockCues(); run.screen = 'active'; initPhase('hold',Date.now());
    if (run.id !== 'timer') stats.event('follow','start',run.id+'-'+run.method);
    const side = orderInfo(run).side; say(side ? side+'，开始保持' : '开始保持'); requestLock(); saveRun();
    activeScreen(); stopTicks(); tickId = setInterval(tick,160); tick(); main.scrollTop = 0;
  }
  function activeScreen() {
    topbar('跟着做 · 计时',{back:true}); const zone = zoneById[run.id];
    main.innerHTML = '<div class="active-work"><p class="active-method">'+(zone ? esc(zone.title)+' · '+esc(zone.methods[run.method].tab) : '独立计时')+'</p><div id="phase-status" class="phase-status" role="status" aria-live="polite"></div><div class="clock-circle">'+ring(1,'big-ring')+'<div class="clock-text"><span id="clock-number" role="timer" aria-live="off"></span><span id="clock-unit"></span></div></div><aside class="round-hint"><strong id="hint-label" class="hint-label"></strong><p id="round-hint"></p></aside></div>';
    runnerFooter(btn('pause',icon(run.paused ? 'play' : 'pause')+(run.paused ? '继续' : '暂停'),'primary wide')+'<div class="run-controls">'+btn('skip','跳过本次','soft-button')+btn('minus','−5 秒','soft-button')+btn('plus','+5 秒','soft-button')+btn('end','结束','danger-outline')+'</div>');
    paintRun(Date.now());
  }
  function textIfChanged(id,value) { const element = doc.getElementById(id); if (element && element.textContent !== value) element.textContent = value; }
  function paintRun(now) {
    if (!run || run.screen !== 'active') return;
    const remaining = run.paused ? run.remaining : Math.max(0,run.end-now);
    const sec = Math.ceil(remaining/1000); const hold = run.phase === 'hold'; const elapsed = Math.max(0,run.budget-remaining);
    const zone = zoneById[run.id]; const name = run.paused ? '已暂停' : (hold ? '保持' : '放松'); const info = phaseHeading();
    main.classList.toggle('resting',!hold); main.classList.toggle('paused',run.paused);
    const phaseStatus = doc.getElementById('phase-status'); const stamp = name+'|'+info;
    if (phaseStatus.dataset.stamp !== stamp) { phaseStatus.dataset.stamp = stamp; phaseStatus.innerHTML = '<span class="run-phase">'+name+'</span><h1>'+info+'</h1>'; }
    const showClock = (run.dose.long && hold) || sec>=60;
    textIfChanged('clock-number',showClock ? clock(sec) : String(sec)); textIfChanged('clock-unit',showClock ? '分 : 秒' : '秒');
    const fraction = Math.min(1,Math.max(0,remaining/Math.max(1,run.budget)));
    const circle = main.querySelector('.big-ring .ring-fill'); circle.setAttribute('stroke-dashoffset',(333.01*(1-fraction)).toFixed(2));
    const hintPeriod = 8000; const untilSwitch = hintPeriod - elapsed%hintPeriod;
    const alternate = Math.floor(elapsed/hintPeriod)%2 === 1;
    doc.getElementById('round-hint').parentNode.classList.toggle('hint-changing',Boolean(zone && hold && !run.paused && untilSwitch <= 400 && remaining > untilSwitch));
    textIfChanged('hint-label',run.paused ? '计时已暂停' : (!hold ? '放松间隔' : (alternate && zone ? '注意避开' : '动作提示')));
    textIfChanged('round-hint',!hold ? '慢慢放回原位，放松一下' : (zone ? (alternate ? zone.bads[0] : zone.methods[run.method].note) : (run.paused ? '准备好后，点继续。' : '保持至本次倒计时结束。')));
  }
  function askFeeling() {
    closeSheet(false); stopTicks(); releaseLock(); run.screen = 'feeling'; run.paused = false;
    main.classList.remove('resting','paused'); saveRun(); feedbackScreen(); main.scrollTop = 0;
  }
  function advancePhase(at, audible) {
    if (run.phase === 'hold') { if (audible) endCue(); initPhase('rest',at); return; }
    if (run.index+1 >= run.dose.sides*run.dose.reps) {
      if (run.id !== 'timer') stats.event('follow','finish',run.id+'-'+run.method);
      askFeeling(); return;
    }
    run.index++; initPhase('hold',at);
    if (audible) { const side = orderInfo(run).side; say('下一次'+(side ? '，'+side : '，开始保持')); }
  }
  function tick() {
    if (!run || run.screen !== 'active' || run.paused) return;
    const now = Date.now();
    while (run.screen === 'active' && now >= run.end) {
      const boundary = run.end;
      advancePhase(boundary, !doc.hidden && now-boundary < 1000);
    }
    if (run.screen !== 'active') return;
    const remain = Math.max(0,run.end-now); const sec = Math.ceil(remain/1000);
    if (run.phase === 'hold' && sec !== run.lastSec && sec <= 3 && sec > 0) beep('short');
    run.lastSec = sec;
    if (run.phase === 'hold' && run.dose.long) {
      const mark = Math.floor(Math.max(0,run.budget-remain)/300000);
      if (mark > run.milestone) { run.milestone = mark; if (!doc.hidden) { beep('gentle'); say('已保持 '+mark*5+' 分钟'); } }
    }
    if (!doc.hidden) paintRun(now);
  }
  function pauseOrResume() {
    if (!run || run.screen !== 'active') return;
    if (!run.paused) { tick(); if (run.screen !== 'active') return; run.remaining = Math.max(0,run.end-Date.now()); run.paused = true; hush(); }
    else { unlockCues(); run.end = Date.now()+run.remaining; run.paused = false; requestLock(); }
    const control = dock.querySelector('[data-action="pause"]'); control.innerHTML = icon(run.paused ? 'play' : 'pause')+(run.paused ? '继续' : '暂停');
    saveRun(); paintRun(Date.now());
  }
  function adjustRemaining(delta) {
    if (!run || run.screen !== 'active') return;
    if (!run.paused) tick(); if (run.screen !== 'active') return;
    const now = Date.now(); const before = run.paused ? run.remaining : Math.max(0,run.end-now);
    const after = Math.max(0,before+delta*1000); run.budget += after-before; run.remaining = after; run.end = now+after;
    saveRun(); if (!run.paused) tick(); else paintRun(now);
  }
  function skipOnce() {
    if (!run || run.screen !== 'active') return;
    if (!run.paused) tick(); if (run.screen !== 'active') return;
    const now = Date.now(); advancePhase(now,!run.paused); if (run.screen === 'active') { saveRun(); paintRun(now); }
  }
  function nextZone() { return run.queue && run.queue.find(id => id !== run.id && !doneToday(id)); }
  function feedbackScreen() {
    const zone = zoneById[run.id]; const title = zone ? zone.title : '独立计时'; const feel = run.feel;
    topbar('本次反馈',{back:true});
    if (!feel) {
      main.innerHTML = titleBlock('本次反馈 · '+title,'孩子感觉怎么样？','选择实际感受后才记录。')+'<div class="feedback-options">'+['ok','mild','pain'].map((value,index) => btn('feel','<span class="outcome-icon">'+['✓','≈','!'][index]+'</span><span>'+labels[value]+'</span>','feedback '+value,'data-value="'+value+'"')).join('')+'</div>';
      dock.hidden = true; return;
    }
    const pain = feel === 'pain'; const next = nextZone();
    const heading = pain ? '本次已停下' : (zone ? '这个部位已完成' : '本次计时已完成');
    main.innerHTML = titleBlock('反馈已记录 · '+title,heading,labels[feel])+
      (pain ? '<p class="pain-note">本次不计为完成。请联系孩子的康复师。</p>'+alertPanel() : (feel === 'mild' ? '<p class="zone-note">下次力度再轻一点</p>' : ''))+
      (!pain && run.queue && !next ? '<p class="complete-note">今天的重点部位已全部完成。</p>' : '');
    const following = next ? btn('next','下一个：'+esc(zoneById[next].title)+'（约 '+minutes(estimate(doseFor(next,selectedMethod(next))))+' 分钟）','primary wide') : '';
    const qaLink = pain ? '' : link('#qa','有疑问？去问答看看','bar-link qa-feedback-link');
    runnerFooter(qaLink+(pain ? '' : following)+btn('finish',run.queue ? '今天先到这里' : '返回','wide '+(!pain && next ? 'soft-button' : 'primary'))+(pain && next ? btn('next','下一个：'+esc(zoneById[next].title)+'（约 '+minutes(estimate(doseFor(next,selectedMethod(next))))+' 分钟）','soft-button wide','disabled aria-label="已因疼痛停止本次计划"') : ''));
  }
  function saveFeeling(value) {
    if (!run || run.screen !== 'feeling' || run.feel || !Object.prototype.hasOwnProperty.call(labels,value)) return;
    writeDay(record => {
      record.entries.push({id:run.id,method:run.method,feel:value,at:Date.now()});
      if (run.id !== 'timer' && value !== 'pain' && record.done.indexOf(run.id)<0) record.done.push(run.id);
    });
    run.feel = value; saveRun(); feedbackScreen(); main.scrollTop = 0;
    if (run.id !== 'timer') stats.event('feel',value,run.id);
  }
  let current = null;
  let route = null;
  let afterRestore = null;
  let approvedEntry = null;
  let writingHash = false;
  let lastLength = 0;
  let lastIndex = -1;
  function navigationIndex() {
    const entry = window.navigation && window.navigation.currentEntry;
    return entry && Number.isInteger(entry.index) ? entry.index : -1;
  }
  function rememberSlot() { lastLength = history.length; lastIndex = navigationIndex(); }
  function untaggedDepth(state) {
    if (!current) return 0;
    if (state && state.dmdMobile === 1 && Number.isInteger(state.depth)) return state.depth;
    const index = navigationIndex();
    if (index >= 0 && lastIndex >= 0) return Math.max(0,current.depth+index-lastIndex);
    return current.depth+(history.length === lastLength ? 0 : 1);
  }
  let entrySeq = 0;
  let paintedDay = '';
  let rollover = 0;
  const positions = Object.create(null);
  function parseHash(raw) {
    const hash = raw || todayHash;
    const methodRoute = /^#(zone|follow)-([a-z]+)-([0-9]+)$/.exec(hash);
    if (methodRoute && zoneById[methodRoute[2]]) {
      const page = methodRoute[1]; const id = methodRoute[2]; const parsed = Number(methodRoute[3]);
      const index = validMethod(id,parsed) ? parsed : selectedMethod(id);
      return {page:page,id:id,method:index,hash:(page === 'zone' ? zoneHash : followHash)(id,index)};
    }
    if (hash === '#follow-timer') return {page:'follow',id:'timer',method:0,hash:hash};
    if (hash.indexOf('#qa-') === 0) {
      const id = hash.slice(4);
      return faqById.has(id) ? {page:'qa',id:id,anchor:'faq-'+id,hash:hash} : {page:'qa',hash:'#qa'};
    }
    const guide = /^#guide-(principles|signals|stages|prefs|stats)$/.exec(hash);
    if (guide) return {page:'guide',anchor:guide[1],hash:hash};
    const page = /^#(today|zones|timer|qa|guide|stage|history)$/.exec(hash);
    return page ? {page:page[1],hash:hash} : {page:'today',hash:todayHash};
  }
  function newEntry(hash,depth) { return {dmdMobile:1,key:Date.now().toString(36)+'-'+(++entrySeq),depth:depth,hash:hash}; }
  function entryIs(state,hash) { return state && state.dmdMobile === 1 && state.hash === hash && Number.isInteger(state.depth); }
  function writeEntry(entry, replace) {
    writingHash = true;
    try {
      if (!replace) history.pushState(entry,'');
      if (location.hash !== entry.hash) location.replace(location.href.split('#')[0]+entry.hash);
      history.replaceState(entry,'');
    } finally { writingHash = false; }
  }
  function seed(target) {
    if (entryIs(history.state,target.hash)) return;
    const chain = [todayHash];
    if (target.page === 'zone' || (target.page === 'follow' && target.id !== 'timer')) chain.push('#zones');
    if (target.page === 'follow') chain.push(target.id === 'timer' ? '#timer' : zoneHash(target.id,target.method));
    if (target.anchor) chain.push(target.page === 'qa' ? '#qa' : '#guide');
    if (chain[chain.length-1] !== target.hash) chain.push(target.hash);
    chain.forEach((hash,depth) => writeEntry(newEntry(hash,depth),depth === 0));
  }
  function position() { return {y:shell.classList.contains('full') ? main.scrollTop : window.pageYOffset,open:Array.from(main.querySelectorAll('details:not(.qa-card)')).map(detail => detail.open),qa:route && route.page === 'qa' ? qaFilter : null}; }
  function putPosition(pos) {
    main.querySelectorAll('details:not(.qa-card)').forEach((detail,index) => { if (pos && pos.open[index]) detail.open = true; });
    const offset = pos ? pos.y : 0;
    if (shell.classList.contains('full')) { main.scrollTop = offset; } else { window.scrollTo(0,offset); }
  }
  function refresh(draw) {
    const pos = position(); const focus = doc.activeElement; const action = focus && focus.dataset ? focus.dataset.action : null;
    if (draw) draw(); else drawPage();
    if (action) {
      const candidate = Array.from(doc.querySelectorAll('[data-action]')).find(el => el.dataset.action === action && ['id','key','value','index','delta'].every(key => el.dataset[key] === focus.dataset[key]));
      if (candidate && !candidate.disabled) candidate.focus({preventScroll:true});
    } else if (focus && focus.dataset && focus.dataset.methodFor) {
      const select = main.querySelector('select[data-method-for="'+focus.dataset.methodFor+'"]'); if (select) select.focus({preventScroll:true});
    }
    putPosition(pos);
  }
  function drawPage() {
    const page = !prefs.stage && !publicBeforeStage(route) ? 'stage' : route.page;
    const full = page === 'stage' || page === 'follow'; shell.classList.toggle('full',full); shell.dataset.page = page;
    main.classList.remove('paused','resting'); paintedDay = today();
    if (page === 'stage') showStage();
    if (page === 'today') showToday();
    if (page === 'zones') showZones();
    if (page === 'zone') showZone(route.id,route.method);
    if (page === 'timer') showTimer();
    if (page === 'qa') showQa();
    if (page === 'guide') showGuide();
    if (page === 'history') showHistory();
    if (page === 'follow') { if (run.screen === 'prepare') prepareScreen(); else if (run.screen === 'active') activeScreen(); else feedbackScreen(); }
    stats.page(page,route.id);
    if (storageProblem && !main.querySelector('.storage-warning')) main.insertAdjacentHTML('afterbegin','<p class="storage-warning">本机存储不可用，请勿依赖此页长期保存记录。</p>');
  }
  function arrive(entry,queue,restorePosition) {
    const previous = route; const pos = restorePosition === true ? positions[entry.key] : restorePosition;
    stopVideo(); if (run) closeRun(entry.hash === '#qa' && run.screen === 'feeling' && (run.feel === 'ok' || run.feel === 'mild'));
    current = entry; rememberSlot(); route = parseHash(entry.hash);
    if (route.page === 'qa') {
      qaFilter = pos && pos.qa ? pos.qa : (previous && previous.page === 'qa' ? qaFilter : allQa);
      if (route.id && !matchesQa(faqById.get(route.id))) qaFilter = allQa;
    }
    let recovered = false;
    if (prefs.stage && route.page === 'follow') { run = makeRun(route.id,route.method,queue || null); recovered = restoreRun(); requestLock(); }
    top.hidden = false; dock.hidden = true; main.classList.remove('enter'); drawPage();
    if (recovered && run.screen === 'active') {
      tickId = setInterval(tick,160); tick();
    }
    putPosition(pos || null);
    if (!pos && (prefs.stage || publicBeforeStage(route)) && route.anchor) {
      const anchor = doc.getElementById(route.anchor); if (anchor) { const offset = window.pageYOffset+anchor.getBoundingClientRect().top-top.getBoundingClientRect().height-10; window.scrollTo(0,Math.max(0,offset)); }
    }
    if (!pos && !route.anchor) { void main.offsetWidth; main.classList.add('enter'); }
    if (route.anchor === 'signals' && !pos && prefs.stage) doc.getElementById('signals').focus({preventScroll:true});
    if (route.page === 'qa' && route.id && (!previous || previous.page !== 'qa' || previous.id !== route.id)) {
      if (!pos) doc.getElementById(route.anchor).querySelector('summary').focus({preventScroll:true});
      stats.event('qa','expand',route.id);
    }
  }
  function guardLeave(proceed) {
    if (!run || run.screen !== 'active') { proceed(); return; }
    openSheet('结束计时并离开？','本次不会自动记为完成。','确定结束',run.paused ? '保持暂停' : '继续计时',proceed);
  }
  function go(hash, replace, queue, keep) {
    const dest = parseHash(hash); if (current && current.hash === dest.hash) return;
    guardLeave(() => {
      const pos = position(); if (current) positions[current.key] = pos;
      const depth = current ? current.depth + (replace ? 0 : 1) : 0;
      const entry = newEntry(dest.hash,depth);
      writeEntry(entry,replace); arrive(entry,queue,keep ? pos : false);
    });
  }
  function browserNav() {
    if (writingHash) return;
    const dest = parseHash(location.hash); let next = history.state;
    const atCurrent = current && entryIs(next,current.hash) && next.key === current.key && location.hash === current.hash;
    if (atCurrent) rememberSlot();
    if (afterRestore) {
      if (atCurrent) { const restored = afterRestore; afterRestore = null; restored(); }
      return;
    }
    if (atCurrent) return;
    if (!entryIs(next,dest.hash)) {
      next = newEntry(dest.hash,untaggedDepth(next)); writeEntry(next,true);
    }
    const approved = approvedEntry === next.key; approvedEntry = null;
    if (!approved && current && (sheetRequest || (run && run.screen === 'active'))) {
      const distance = next.depth-current.depth;
      const restored = () => {
        if (sheetRequest) { closeSheet(false); return; }
        if (!run || run.screen !== 'active') return;
        guardLeave(() => {
          if (distance) { approvedEntry = next.key; history.go(distance); }
          else { positions[current.key] = position(); writeEntry(next,true); arrive(next,null,true); }
        });
      };
      if (distance) { afterRestore = restored; history.go(-distance); }
      else { writeEntry(current,true); restored(); }
      return;
    }
    if (current) positions[current.key] = position();
    arrive(next,null,true);
  }
  function back() { if (current && current.depth > 0) history.back(); else go(todayHash,true); }
  const bounded = (value,min,max) => Math.min(max,Math.max(min,value));
  function handleAction(button) {
    const action = button.dataset.action; const id = button.dataset.id; const value = button.dataset.value;
    const delta = Number(button.dataset.delta); const index = Number(button.dataset.index);
    if (action === 'back' || action === 'finish') { back(); return; }
    if (action === 'qa-category') { changeQaFilter(value,qaFilter.query); return; }
    if (action === 'stats-toggle' && stats.available) {
      const on = button.getAttribute('aria-checked') === 'false';
      const saved = stats.setEnabled(on);
      syncStatsToggle();
      if (!saved) message(on ? '浏览器无法读取或保存设置，访问统计仍为关。' : '此页已关闭统计；浏览器未能保存设置，下次打开请再次确认。');
      return;
    }
    if (action === 'choose-stage') {
      if (!stageOptions.some(stage => stage.id === id)) return;
      stats.event('stage','select',id === 'seated' ? 'nonamb' : id);
      prefs.stage = id; savePrefs(); if (route.page === 'stage') back(); else arrive(current,null,false); return;
    }
    if (action === 'mark' && zoneById[id]) {
      toggleDone(id);
      if (doneToday(id)) stats.event('mark','done',id);
      if (route.page === 'zone') { const checked = doneToday(id); button.classList.toggle('on',checked); button.setAttribute('aria-pressed',String(checked)); button.querySelector('.check-box').innerHTML = checked ? icon('check') : ''; }
      else refresh(); return;
    }
    if (action === 'daily') {
      const queue = selectedStage().focus.filter(key => !doneToday(key));
      if (queue.length) { stats.event('session','start',String(queue.length)); go(followHash(queue[0],selectedMethod(queue[0])),false,queue); }
      return;
    }
    if (action === 'method' && validMethod(route.id,index)) {
      prefs.methods[route.id] = index; savePrefs(); go(zoneHash(route.id,index),true,null,true); return;
    }
    if (action === 'follow') { go(followHash(route.id,route.method)); return; }
    if (action === 'play-video') {
      const video = button.parentNode.querySelector('video');
      if (!video || !prepareVideo(video)) return;
      const failed = () => {
        if (!main.contains(video)) return;
        if (video.dataset.mediaKey) button.hidden = false;
        message('未能播放，请用视频下方的播放控件重试。');
      };
      try {
        const playback = video.play();
        if (video.dataset.mediaKey) button.hidden = true;
        if (playback && playback.catch) playback.catch(failed);
      } catch (error) { failed(); } return;
    }
    if (action === 'slow' || action === 'loop') {
      const video = main.querySelector('video'); if (!video || !prepareVideo(video)) return;
      const on = button.getAttribute('aria-pressed') !== 'true';
      try { if (action === 'slow') { video.defaultPlaybackRate = on ? 0.5 : 1; video.playbackRate = on ? 0.5 : 1; } else video.loop = on; button.setAttribute('aria-pressed',String(on)); }
      catch (error) { message('当前播放器不支持这个功能。'); } return;
    }
    if (action === 'copy') { stats.event('history','copy',''); copyHistory(); return; }
    if (action === 'clear') {
      openSheet('确定清空全部牵伸记录？','此操作无法撤销。孩子的阶段和设置会保留。','确定清空','保留记录',() => {
        days = {}; writeLocal(storageKeys.records,days); refresh(); if (!storageProblem) message('本机牵伸记录已清空。');
      });
      return;
    }
    if (action === 'theme' || action === 'order') {
      prefs[action] = value; savePrefs(); if (action === 'theme') applyTheme(); refresh(); return;
    }
    if (action === 'switch') { const key = button.dataset.key; prefs[key] = !prefs[key]; savePrefs(); button.setAttribute('aria-checked',String(prefs[key])); return; }
    if (action === 'preset' || action === 'custom-sides' || action === 'custom-rest' || action === 'custom-reps') {
      if (action === 'preset') { custom.hold = Number(value); custom.long = custom.hold >= 1200; if (custom.long) custom.reps = 1; }
      else if (action === 'custom-reps') custom.reps = bounded(custom.reps+delta,1,custom.long ? 1 : 99);
      else if (action === 'custom-sides') custom.sides = Number(value); else custom.rest = Number(value);
      refresh(); return;
    }
    if (action === 'custom-start') { go(followHash('timer',0)); return; }
    if (!run) return;
    if (action === 'prep-hold' || action === 'prep-reps') {
      if (run.screen !== 'prepare') return;
      const dose = run.dose;
      if (action === 'prep-reps') { const range = dose.long ? [1,1] : (dose.range || [1,99]); dose.reps = bounded(dose.reps+delta,range[0],range[1]); }
      else { const range = dose.holdRange || [dose.long ? 60 : 1,7200]; const step = dose.long ? 60 : (range[1] === 10 ? 1 : 5); dose.hold = bounded(dose.hold+step*delta,range[0],range[1]); }
      refresh(prepareScreen); return;
    }
    if (action === 'begin') begin();
    if (action === 'pause') pauseOrResume();
    if (action === 'skip') skipOnce();
    if (action === 'minus' || action === 'plus') adjustRemaining(action === 'plus' ? 5 : -5);
    if (action === 'end' && run.screen === 'active') {
      openSheet('结束本次计时？','接下来可以记录孩子的实际感受。','确定结束',run.paused ? '保持暂停' : '继续计时',() => { hush(); askFeeling(); });
    }
    if (action === 'feel') saveFeeling(value);
    if (action === 'next' && run.feel && run.feel !== 'pain') { const next = nextZone(); if (next) go(followHash(next,selectedMethod(next)),true,run.queue); }
  }
  function applyTheme() {
    if (prefs.theme === 'auto') { if (HOST_THEME) doc.documentElement.setAttribute('data-theme',HOST_THEME); else doc.documentElement.removeAttribute('data-theme'); }
    else doc.documentElement.setAttribute('data-theme',prefs.theme);
    const colorMeta = doc.querySelector('meta[name="theme-color"]');
    if (colorMeta) colorMeta.content = getComputedStyle(doc.documentElement).getPropertyValue('--bg').trim();
  }
  function refreshDate() {
    if (current && paintedDay !== today() && !run) refresh();
    clearTimeout(rollover); const now = new Date(); const midnight = new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
    rollover = setTimeout(refreshDate,Math.max(1000,midnight.getTime()-now.getTime()+100));
  }
  function startApp() {
    applyTheme(); if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    const mediaQuery = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
    if (mediaQuery && mediaQuery.addListener) mediaQuery.addListener(applyTheme);
    const target = parseHash(location.hash); seed(target);
    if (!prefs.stage && target.page !== 'stage' && !publicBeforeStage(target)) { const stageEntry = newEntry('#stage',history.state.depth+1); writeEntry(stageEntry,false); }
    arrive(history.state,null,false); refreshDate(); localZh();
    if (stats.available) window.addEventListener('storage',syncStatsToggle);
    window.addEventListener('popstate',browserNav); window.addEventListener('hashchange',browserNav);
    sheet.addEventListener('click',event => {
      event.stopPropagation();
      if (event.target === sheet || event.target === sheetCancel) closeSheet(false);
      else if (event.target === sheetAccept) closeSheet(true);
    });
    doc.addEventListener('keydown',sheetKey,true);
    doc.addEventListener('focusin',event => { if (sheetRequest && !sheet.contains(event.target)) sheetCancel.focus({preventScroll:true}); });
    doc.addEventListener('click', event => {
      if (sheetRequest || afterRestore) { event.preventDefault(); return; }
      const element = event.target.nodeType === 1 ? event.target : event.target.parentElement;
      if (element.closest('a[data-qa-ask]')) { stats.event('qa','ask','qa-page'); return; }
      const question = element.closest('summary[data-qa-id]');
      if (question) {
        event.preventDefault(); const id = question.dataset.qaId;
        if (route.id === id) back(); else go('#qa-'+id,Boolean(route.id));
        return;
      }
      const button = element.closest('button[data-action]'); if (button && !button.disabled) { handleAction(button); return; }
      const anchor = element.closest('a[data-nav]');
      if (anchor) { if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return; event.preventDefault(); go(anchor.getAttribute('href')); return; }
      const card = element.closest('.focus-card'); if (card && !element.closest('button,select,label')) go(card.querySelector('a').getAttribute('href'));
    });
    function searchQa(event) {
      if (event.target.id === 'qa-search' && !event.isComposing) changeQaFilter(qaFilter.category,event.target.value);
    }
    main.addEventListener('input',searchQa); main.addEventListener('compositionend',searchQa);
    main.addEventListener('play', event => {
      if (event.target.tagName !== 'VIDEO') return;
      stats.event('video','play',event.target.dataset.videoKey);
      const cover = event.target.parentNode.querySelector('.poster-play'); if (cover) cover.hidden = true;
    },true);
    doc.addEventListener('change', event => {
      const select = event.target; const id = select.dataset.methodFor; const value = Number(select.value);
      if (id && validMethod(id,value)) { prefs.methods[id] = value; savePrefs(); refresh(); }
    });
    doc.addEventListener('visibilitychange', () => { if (!doc.hidden) { if (run && run.screen === 'active') tick(); requestLock(); refreshDate(); } });
    window.addEventListener('pageshow', () => { if (run && run.screen === 'active') tick(); requestLock(); refreshDate(); });
    window.addEventListener('pagehide', () => { hush(); releaseLock(); });
  }
  function saveRun() {
    if (!run || !current || run.screen === 'prepare') return;
    const snapshot = {entry:current.key,hash:current.hash,dose:run.dose,queue:run.queue};
    ['screen','phase','index','order','paused','end','budget','remaining','milestone','lastSec','feel'].forEach(key => { snapshot[key] = run[key]; });
    writeLocal(storageKeys.timer,snapshot);
  }
  function restoreRun() {
    const saved = readLocal(storageKeys.timer);
    if (saved.entry !== current.key || saved.hash !== route.hash || !object(saved.dose)) return false;
    const dose = saved.dose; const validNumber = (value,min,max) => Number.isInteger(value) && value>=min && value<=max;
    if (!validNumber(dose.hold,1,7200) || !validNumber(dose.reps,1,99) || [1,2].indexOf(dose.sides)<0 || [3,5,10].indexOf(dose.rest)<0 || (dose.long && dose.reps!==1)) return false;
    if (!validNumber(saved.index,0,dose.sides*dose.reps-1) || !Number.isFinite(saved.end) || !Number.isFinite(saved.budget) || saved.budget<0 || !Number.isFinite(saved.remaining) || saved.remaining<0) return false;
    if (['active','feeling'].indexOf(saved.screen)<0 || ['hold','rest'].indexOf(saved.phase)<0 || ['alternate','block'].indexOf(saved.order)<0) return false;
    run.dose = Object.assign({},run.dose,{hold:dose.hold,reps:dose.reps,sides:dose.sides,rest:dose.rest,long:dose.long === true});
    run.queue = Array.isArray(saved.queue) ? saved.queue.filter(id => allIds.indexOf(id)>=0) : null;
    ['screen','phase','index','order','end','budget','remaining'].forEach(key => { run[key] = saved[key]; });
    run.paused = saved.paused === true; run.milestone = Number.isInteger(saved.milestone) ? saved.milestone : 0;
    run.lastSec = Number.isInteger(saved.lastSec) ? saved.lastSec : -1;
    run.feel = run.screen === 'feeling' && Object.prototype.hasOwnProperty.call(labels,saved.feel) ? saved.feel : '';
    return true;
  }
  startApp();
})();
