(function (win, doc) {
  'use strict';

  const config = win.DMD_CONFIG || {};
  const siteId = typeof config.baiduTongjiId === 'string' ? config.baiduTongjiId.trim() : '';
  const loc = win.location;
  const host = loc.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  const localHost = !/[.:]/.test(host) || /(?:^|\.)(?:localhost|local|home\.arpa)$/.test(host) ||
    /^(?:0\.|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host) ||
    /^(?:::1?$|::ffff:|f[cd][\da-f]{2}:|fe[89ab][\da-f]:)/.test(host);
  const available = /^[\da-f]{32}$/i.test(siteId) && /^https?:$/.test(loc.protocol) && !localHost;
  const directory = loc.pathname.slice(0, loc.pathname.lastIndexOf('/') + 1);
  const optOutKey = 'dmd.mobile.v1.tongji-optout';
  const pages = new Set(['today','zones','timer','qa','guide','history','stage']);
  const faqIds = new Set((win.DMD_FAQ || []).map(item => item.id));
  const zones = DATA.filter(zone => zone.kind === 'zone');
  const zoneIds = new Set(zones.map(zone => zone.id));
  const methods = new Set();
  zones.forEach(zone => zone.methods.forEach((method,index) => methods.add(zone.id+'-'+index)));
  const videos = new Set();
  Object.values(VMAP).forEach(group => Object.values(group).forEach(key => videos.add(key)));
  const pending = [];
  let enabled = false;
  let sessionOptOut = false;
  let status = 'idle';
  let currentPage = '';
  let lastPage = '';

  function fail() { status = 'failed'; pending.length = 0; }
  function allowed() {
    let on = false;
    try { on = available && !sessionOptOut && win.localStorage.getItem(optOutKey) !== '1'; } catch (error) {}
    changeEnabled(on);
    return enabled;
  }
  function push(command) {
    try { win._hmt.push(command); }
    catch (error) { fail(); }
  }
  function load() {
    try {
      status = 'loading';
      win._hmt = win._hmt || [];
      push(['_setAutoPageview', false]);
      push(['_setAutoEventTracking', false]);
      if (status === 'failed') return;
      const script = doc.createElement('script');
      script.async = true;
      script.referrerPolicy = 'strict-origin-when-cross-origin'; // 百度统计需要来源域名，否则返回空脚本
      script.src = 'https://hm.baidu.com/hm.js?'+siteId;
      script.onerror = fail;
      script.onload = function () {
        if (status !== 'loading') return;
        status = 'ready';
        if (!allowed()) return;
        for (const command of pending.splice(0)) {
          if (status !== 'ready' || !allowed()) break;
          push(command);
        }
      };
      doc.head.appendChild(script);
    } catch (error) { fail(); }
  }
  function send(command) {
    if (!enabled || status === 'failed') return;
    if (status === 'ready') push(command);
    else if (pending.length < 128) pending.push(command);
  }
  function reportCurrentPage() {
    if (!currentPage || currentPage === lastPage) return;
    lastPage = currentPage;
    send(['_trackPageview',currentPage]);
  }
  function changeEnabled(on) {
    if (enabled === on) return;
    enabled = on;
    lastPage = '';
    if (!on) pending.length = 0;
    if (status === 'loading' || status === 'ready') push(['_setAutoTracking',on]);
    else if (on && status === 'idle') load();
    if (on) reportCurrentPage();
  }
  function setEnabled(on) {
    if (!available || typeof on !== 'boolean') return false;
    try {
      if (on) win.localStorage.removeItem(optOutKey);
      else win.localStorage.setItem(optOutKey,'1');
      sessionOptOut = false;
    } catch (error) {
      sessionOptOut = true;
      changeEnabled(false);
      return false;
    }
    return allowed() === on;
  }

  function page(name, zoneId) {
    if (!available) return;
    let slug = name;
    if (name === 'zone' || name === 'follow') {
      if (!zoneIds.has(zoneId) && !(name === 'follow' && zoneId === 'timer')) return;
      slug += '/'+zoneId;
    } else if (!pages.has(name)) return;
    currentPage = directory+slug;
    if (allowed()) reportCurrentPage();
  }
  function event(category, action, label) {
    if (!allowed() || typeof label !== 'string') return;
    let valid = false;
    switch (category) {
      case 'stage':   valid = action === 'select' && ['early','late','nonamb','unsure'].indexOf(label) !== -1; break;
      case 'follow':  valid = (action === 'start' || action === 'finish') && methods.has(label); break;
      case 'feel':    valid = ['ok','mild','pain'].indexOf(action) !== -1 && zoneIds.has(label); break;
      case 'video':   valid = action === 'play' && videos.has(label); break;
      case 'session': valid = action === 'start' && /^[1-7]$/.test(label) && Number(label) <= zones.length; break;
      case 'history': valid = action === 'copy' && label === ''; break;
      case 'qa':      valid = (action === 'ask' && label === 'qa-page') ||
                              (action === 'expand' && faqIds.has(label)) || (action === 'search' && label === ''); break;
      case 'mark':    valid = action === 'done' && zoneIds.has(label); break;
    }
    if (valid) send(['_trackEvent', category, action, label]);
  }
  win.DMDStats = {available:available, allowed:allowed, setEnabled:setEnabled, page:page, event:event};
  if (available) {
    win.addEventListener('storage', event => {
      if (event.key !== optOutKey && event.key !== null) return;
      if (event.key === optOutKey && event.newValue === '1') changeEnabled(false);
      allowed();
    });
    allowed();
  }
})(window, document);
