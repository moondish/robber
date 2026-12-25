// lib/params.js — 参数解析/序列化/模板拼装（从 选课助手.user.js 移植，纯逻辑）
//
// 正方系统数组参数用 key[0]=x 格式（不是 key[]=x）。本文件提供 flatten() 把对象
// 拍平成 {'njdm_id_list[0]': '..', ...} 交给 Playwright 的 form 选项编码提交。

function deepCopy(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

// 解析 application/x-www-form-urlencoded 字符串为对象（支持 key[0] 数组键）
function qsParse(str) {
  var obj = {};
  if (!str) return obj;
  var pairs = String(str).split('&');
  for (var i = 0; i < pairs.length; i++) {
    if (!pairs[i]) continue;
    var eq = pairs[i].indexOf('=');
    var k = eq < 0 ? pairs[i] : pairs[i].slice(0, eq);
    var v = eq < 0 ? '' : pairs[i].slice(eq + 1);
    try { k = decodeURIComponent(k); v = decodeURIComponent(v); } catch (e) {}
    var m = k.match(/^([^\[]+)\[(\d+)\]$/);
    if (m) {
      var arr = obj[m[1]] || (obj[m[1]] = []);
      arr[Number(m[2])] = v;
    } else {
      obj[k] = v;
    }
  }
  return obj;
}

// 把对象拍平成 {'key[0]': val, 'key[1]': val, 'obj[sub]': val} 的扁平 form
function flatten(o) {
  var out = {};
  function walk(v, prefix) {
    if (v == null) return;
    if (Array.isArray(v)) {
      v.forEach(function (x, i) { walk(x, prefix + '[' + i + ']'); });
    } else if (typeof v === 'object') {
      Object.keys(v).forEach(function (k) {
        var key = prefix ? prefix + '[' + k + ']' : k;
        walk(v[k], key);
      });
    } else {
      out[prefix] = v;
    }
  }
  walk(o, '');
  return out;
}

function val() {
  for (var i = 0; i < arguments.length - 1; i++) { if (arguments[i] != null) return arguments[i]; }
  return arguments[arguments.length - 1];
}

// 从不同版本的响应外壳里取数组：tmpList / list / rows / items / data。
function extractList(res, keys) {
  if (Array.isArray(res)) return res;
  if (!res || typeof res !== 'object') return [];
  var names = keys || ['tmpList', 'list', 'rows', 'items', 'data'];
  for (var i = 0; i < names.length; i++) {
    var k = names[i];
    if (Array.isArray(res[k])) return res[k];
    if (res.data && Array.isArray(res.data[k])) return res.data[k];
  }
  if (Array.isArray(res.data)) return res.data;
  return [];
}

function decodeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(parseInt(n, 10)); })
    .replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); });
}

function parseAttrs(tag) {
  var out = {};
  var re = /([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g;
  var m;
  while ((m = re.exec(tag))) {
    out[String(m[1]).toLowerCase()] = decodeHtml(m[3] != null ? m[3] : (m[4] != null ? m[4] : m[5]));
  }
  return out;
}

// 新版页面的“已选课程”是 HTML 片段（zzxkyzb_cxZzxkYzbChoosed.html），
// 不是旧版的 JSON ChoosedDisplay。这里把常见的 right_* 隐藏字段提取成课程对象。
function parseChoosedHtml(html) {
  var text = String(html || '').trim();
  if (!text || text.charAt(0) !== '<') return [];
  var blocks = text.split(/<div[^>]*class=["'][^"']*outer_xkxx_list[^"']*["'][^>]*>/i);
  if (blocks.length <= 1) blocks = [text];
  var out = [];
  var seen = {};
  blocks.forEach(function (block) {
    var inputs = block.match(/<input\b[^>]*>/gi) || [];
    if (!inputs.length) return;
    var fields = {};
    inputs.forEach(function (tag) {
      var a = parseAttrs(tag);
      var name = a.name || '';
      if (!name) return;
      fields[name] = a.value || '';
      if (name.indexOf('right_') === 0) fields[name.slice(6)] = a.value || '';
    });
    var c = {
      jxb_id: fields.jxb_id || fields.right_jxb_id || '',
      kch_id: fields.kch_id || fields.right_kchid || fields.right_sub_kchid || '',
      kch: fields.kch || fields.right_kch || fields.right_kchid || '',
      kcmc: fields.kcmc || fields.right_kcmc || '',
      do_jxb_id: fields.do_jxb_id || fields.right_do_jxb_id || fields.right_jxb_ids || '',
      sksj: fields.sksj || fields.right_sksj || '',
      xf: fields.xf || fields.right_xf || '',
      kklxdm: fields.kklxdm || fields.right_kklxdm || '',
      rwlx: fields.rwlx || fields.right_rwlx || ''
    };
    if (!c.jxb_id && !c.kch_id && !c.do_jxb_id) return;
    var key = c.jxb_id || c.kch_id || c.do_jxb_id;
    if (seen[key]) return;
    seen[key] = true;
    out.push(c);
  });
  return out;
}

// 统一处理 JSON 数组、{tmpList:...} 外壳和 HTML 片段。
function normaliseChoosed(res) {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (typeof res === 'string') return parseChoosedHtml(res);
  if (res.__html) return parseChoosedHtml(res.__html);
  var list = extractList(res, ['tmpList', 'list', 'rows', 'items']);
  if (list.length) return list;
  return parseChoosedHtml(res.html || res.body || '');
}

// 从列表/详情对象里取 xkkz_id（直取，或从 xkgz 规则串第5段取）
function pickXkkzFromObj(obj) {
  if (!obj) return null;
  if (obj.xkkz_id) return String(obj.xkkz_id);
  if (typeof obj.xkgz === 'string' && obj.xkgz.indexOf('~') > -1) {
    var parts = obj.xkgz.split('~');
    if (parts.length >= 5) return parts[4];
  }
  return null;
}

var LIVE_CONTEXT_FIELDS = [
  'jg_id', 'zyh_id', 'zyfx_id', 'bh_id', 'njdm_id', 'xz', 'ccdm', 'xbm',
  'mzm', 'xslbdm', 'xsbj', 'xkxnm', 'xkxqm', 'xkly', 'xklc', 'rwlx',
  'kklxdm', 'xqh_id', 'xszxzt', 'xkkz_xh', 'bklx_id', 'sfkxq',
  'sfkcfx', 'sfkkjyxdxnxq', 'kzkcgs', 'gnjkxdnj', 'xkzgbj', 'rlkz',
  'cdrlkz', 'rlzlkz', 'txbsfrl', 'xkxskcgskg', 'cxcykclxxskg', 'jxbzcxskg',
  'sfkknj', 'sfkkzy', 'kzybkxy', 'sfznkx', 'zdkxms',
  'bhbcyxkjxb', 'kkbk', 'kkbkdj', 'bklbkcj', 'sfkgbcx', 'sfrxtgkcxd',
  'tykczgxdcs', 'bbhzxjxb', 'zxgbxkkg'
];

function overlayCurrentContext(base, store) {
  var ctx = store && store.ctx;
  if (ctx) {
    LIVE_CONTEXT_FIELDS.forEach(function (key) {
      if (ctx[key] != null) base[key] = ctx[key];
    });
  }
  if (store && store.xkkz) base.xkkz_id = store.xkkz;
  return base;
}

function overlaySubmitContext(base, store) {
  var ctx = store && store.ctx;
  ['xkxnm', 'xkxqm', 'njdm_id', 'zyh_id', 'xklc', 'rwlx', 'kklxdm', 'rlkz', 'cdrlkz', 'rlzlkz'].forEach(function (key) {
    if (base[key] != null && ctx && ctx[key] != null) base[key] = ctx[key];
  });
  if (base.xkkz_id != null && store && store.xkkz) base.xkkz_id = store.xkkz;
  return base;
}

// PartDisplay 查询参数：query 模板为准，缺的用 ctx 兜底，覆盖类别/分页
function buildQueryParams(templates, kklxdm) {
  var store = templates || {};
  var base = store.query ? deepCopy(store.query)
    : (store.display ? deepCopy(store.display) : (store.ctx ? deepCopy(store.ctx) : {}));
  var ctx = store.ctx;
  if (ctx) {
    var need = [
      'jg_id', 'zyh_id', 'zyh_id_1', 'zyfx_id', 'bh_id', 'njdm_id', 'njdm_id_1', 'xz', 'ccdm', 'xbm',
      'mzm', 'xslbdm', 'xsbj', 'xkxnm', 'xkxqm', 'xqh_id', 'xklc',
      'xkkz_xh', 'xszxzt', 'firstKklxdm', 'firstXkkzId', 'firstXkkzXh'
    ];
    for (var i = 0; i < need.length; i++) {
      if (base[need[i]] == null && ctx[need[i]] != null) base[need[i]] = ctx[need[i]];
    }
    if (base.njdm_id_list == null && ctx.njdm_id_list) base.njdm_id_list = ctx.njdm_id_list;
    if (base.jg_id_list == null && ctx.jg_id_list) base.jg_id_list = ctx.jg_id_list;
  }
  overlayCurrentContext(base, store);
  if (kklxdm) base.kklxdm = kklxdm;
  if (base.rwlx == null) base.rwlx = '2';
  if (base.xkly == null) base.xkly = '0';
  if (base.bklx_id == null) base.bklx_id = '0';
  if (base.sfkxq == null) base.sfkxq = '0';
  if (base.sfkcf == null) base.sfkcf = '0';
  if (base.sfkcfx == null) base.sfkcfx = '0';
  if (base.cxbj == null) base.cxbj = '0';
  if (base.fxbj == null) base.fxbj = '0';
  [
    'sfkkjyxdxnxq', 'kzkcgs', 'gnjkxdnj', 'bjgkczxbbjwcx', 'sfkknj',
    'sfkkzy', 'kzybkxy', 'sfznkx', 'zdkxms', 'bhbcyxkjxb', 'kkbk',
    'kkbkdj', 'bklbkcj', 'sfkgbcx', 'sfrxtgkcxd', 'tykczgxdcs',
    'bbhzxjxb', 'zxgbxkkg', 'rlkz', 'xkzgbj'
  ].forEach(function (key) {
    if (base[key] == null) base[key] = '0';
  });
  base.kspage = '1';
  base.jspage = '50';
  // 少数新版/定制版分页字段不同；只在模板里本来就有该字段时才覆盖。
  if (base.pageNum != null) base.pageNum = '1';
  if (base.pageSize != null) base.pageSize = '50';
  if (base.page != null) base.page = '1';
  if (base.limit != null) base.limit = '50';
  if (base.jxbzb == null) base.jxbzb = '';
  return base;
}

// 展开教学班详情（拿 do_jxb_id）的参数
// 服务端做全上下文校验：参数缺失或开关不一致会返回 "0"（非法访问拦截）。
// 必须与 zzxkYzb.js loadJxbxxZzxk() 的隐藏域开关保持一致。
function fetchJxbParams(templates, course, kklxdm) {
  var store = templates || {};
  var ctx = store.ctx || {};
  var hasCapturedDetail = !!store.detail;
  // 优先复用页面真实发出的详情请求；不同学校/版本的详情接口字段差异很大。
  // 没有详情模板时退回 query/display/ctx，并清理仅列表/首页使用的字段。
  var base = hasCapturedDetail ? deepCopy(store.detail)
    : (store.query ? deepCopy(store.query)
      : (store.display ? deepCopy(store.display) : (store.ctx ? deepCopy(store.ctx) : {})));
  overlayCurrentContext(base, store);
  ['kspage', 'jspage', 'jxbzb', 'bhjzckb'].forEach(function (k) { delete base[k]; });
  if (!hasCapturedDetail) {
    [
      'firstKklxdm', 'firstXkkzId', 'firstXkkzXh', 'jg_id_1', 'njdm_id_1',
      'zyh_id_1', 'txbsfrl_1', 'xszxzt', 'sfkcf', 'bjgkczxbbjwcx',
      'sfkgbcx', 'sfrxtgkcxd', 'tykczgxdcs', 'xkzgbj'
    ].forEach(function (k) { delete base[k]; });
  }
  Object.assign(base, {
    txbsfrl: val(ctx.txbsfrl, base.txbsfrl, '0'),
    cdrlkz: val(ctx.cdrlkz, base.cdrlkz, '0'),
    cxcykclxxskg: val(ctx.cxcykclxxskg, base.cxcykclxxskg, '0'),
    xkxskcgskg: val(ctx.xkxskcgskg, base.xkxskcgskg, '0'),
    jxbzcxskg: val(ctx.jxbzcxskg, base.jxbzcxskg, '0'),
    zxgbxkkg: val(ctx.zxgbxkkg, base.zxgbxkkg, '0'),
    rlkz: val(ctx.rlkz, base.rlkz, '0'),
    rlzlkz: val(ctx.rlzlkz, base.rlzlkz, '1'),
    kklxdm: course.kklxdm || kklxdm || base.kklxdm || '10',
    kch_id: course.kch_id || course.kch,
    xkkz_id: store.xkkz || ctx.xkkz_id || base.xkkz_id || '',
    cxbj: course.cxbj != null ? String(course.cxbj) : '0',
    fxbj: course.fxbj != null ? String(course.fxbj) : '0'
  });
  return base;
}

// 提交选课参数：优先用真实提交模板 submit，缺的字段用兜底逻辑
function buildSubmitParams(templates, course, detail, kklxdm) {
  var store = templates || {};
  var common = store.query || store.display || store.ctx || {};
  var hasCapturedSubmit = !!store.submit;
  var p = store.submit ? deepCopy(store.submit) : {};
  overlaySubmitContext(p, store);
  p.jxb_ids = detail.do_jxb_id || detail.jxb_ids || p.jxb_ids;
  p.kch_id = course.kch_id || course.kch;
  var xf = String(course.xf != null ? course.xf : (detail.xf != null ? detail.xf : ''));
  p.kcmc = '(' + (course.kch || course.kch_id) + ')' + course.kcmc + ' - ' + xf + ' 学分';
  if (store.xkkz) p.xkkz_id = store.xkkz;
  var ctx = store.ctx;
  if (ctx) {
    if (ctx.xkxnm) p.xkxnm = ctx.xkxnm;
    if (ctx.xkxqm) p.xkxqm = ctx.xkxqm;
    if (ctx.njdm_id) p.njdm_id = ctx.njdm_id;
    if (ctx.zyh_id) p.zyh_id = ctx.zyh_id;
  }
  p.kklxdm = course.kklxdm || p.kklxdm || kklxdm || '10';
  // 少数版本的 chooseCourseZzxk 会附带 jxbzls；仅在模板有该字段或详情返回了该字段时带上。
  var hasJxbzlsField = Object.prototype.hasOwnProperty.call(p, 'jxbzls');
  if (hasJxbzlsField && !p.jxbzls) {
    p.jxbzls = detail.jxbzls != null ? detail.jxbzls : (course.jxbzls || '');
  } else if (!hasCapturedSubmit && detail.jxbzls != null && detail.jxbzls !== '') {
    p.jxbzls = detail.jxbzls;
  }
  if (!p.xkkz_id) p.xkkz_id = detail.xkkz_id || store.xkkz || '';
  if (!hasCapturedSubmit) {
    ['rwlx', 'rlkz', 'cdrlkz', 'rlzlkz', 'sxbj', 'xxkbj', 'qz', 'cxbj', 'kklxdm'].forEach(function (k) {
      if (p[k] == null && detail[k] != null) p[k] = detail[k];
    });
    // 没有真实提交模板时的兜底字段（优先读取 ctx/Display 隐藏域，再回退默认值）
    p.rwlx = val(course.rwlx, detail.rwlx, ctx && ctx.rwlx, common.rwlx, '2');
    p.rlkz = val(course.rlkz, detail.rlkz, ctx && ctx.rlkz, common.rlkz, '0');
    p.cdrlkz = val(course.cdrlkz, detail.cdrlkz, ctx && ctx.cdrlkz, common.cdrlkz, '0');
    p.rlzlkz = val(course.rlzlkz, detail.rlzlkz, ctx && ctx.rlzlkz, common.rlzlkz, '1');
    var defaultSxbj = (String(p.rlkz) === '1' || String(p.cdrlkz) === '1' || String(p.rlzlkz) === '1') ? '1' : '0';
    p.sxbj = val(course.sxbj, detail.sxbj, defaultSxbj);
    p.xxkbj = val(course.xxkbj, detail.xxkbj, '0');
    p.qz = val(course.qz, detail.qz, '0');
    p.cxbj = val(course.cxbj, detail.cxbj, '0');
    p.xklc = val(course.xklc, detail.xklc, ctx && ctx.xklc, common.xklc, '2');
    if (p.jcxx_id == null) p.jcxx_id = '';
  }
  return p;
}

// 前置探针：有些版本在真正提交前先调 cxXkTitleMsg 判断本轮是否可操作。
// 只在抓到了 title 模板时才调用（见 rob.js），避免对没有这个接口的学校乱发请求。
function buildTitleParams(templates, course, detail, kklxdm) {
  var store = templates || {};
  var p = store.title ? deepCopy(store.title) : {};
  if (!store.title) return null;
  p.kch_id = course.kch_id || course.kch;
  p.jxb_ids = detail.do_jxb_id || detail.jxb_ids || p.jxb_ids;
  p.xkkz_id = detail.xkkz_id || store.xkkz || p.xkkz_id || '';
  p.kklxdm = course.kklxdm || p.kklxdm || kklxdm || '10';
  if (p.jxbzls == null) p.jxbzls = detail.jxbzls != null ? detail.jxbzls : '';
  var ctx = store.ctx;
  if (ctx) {
    if (ctx.xkxnm) p.xkxnm = ctx.xkxnm;
    if (ctx.xkxqm) p.xkxqm = ctx.xkxqm;
    if (ctx.njdm_id) p.njdm_id = ctx.njdm_id;
  }
  return p;
}

// 退选后的批次刷新：抓到了 xkBcZypx 模板才会调用。
function buildBatchParams(templates, kklxdm) {
  var store = templates || {};
  if (!store.batch) return null;
  var p = deepCopy(store.batch);
  var ctx = store.ctx;
  if (ctx) {
    if (ctx.xkxnm) p.xkxnm = ctx.xkxnm;
    if (ctx.xkxqm) p.xkxqm = ctx.xkxqm;
    if (ctx.njdm_id) p.njdm_id = ctx.njdm_id;
    if (ctx.jg_id) p.jg_id = ctx.jg_id;
  }
  if (store.xkkz) p.xkkz_id = store.xkkz;
  p.kklxdm = kklxdm || p.kklxdm || '10';
  return p;
}

function fetchChoosedParams(templates) {
  return deepCopy(templates.choosed || templates.ctx || {});
}

function dropCourseParams(templates, c) {
  var store = templates || {};
  var p = store.drop ? deepCopy(store.drop) : {};
  p.kch_id = c.kch_id || c.kch;
  p.jxb_ids = c.do_jxb_id || c.jxb_ids || p.jxb_ids;
  if (p.jxbzls == null) p.jxbzls = c.jxbzls != null ? c.jxbzls : '';
  if (store.ctx) {
    if (store.ctx.xkxnm) p.xkxnm = store.ctx.xkxnm;
    if (store.ctx.xkxqm) p.xkxqm = store.ctx.xkxqm;
  }
  if (store.xkkz) p.xkkz_id = store.xkkz;
  if (c.kklxdm) p.kklxdm = c.kklxdm;
  if (c.rwlx) p.rwlx = c.rwlx;
  if (p.txbsfrl == null) p.txbsfrl = '0';
  return p;
}

module.exports = {
  deepCopy: deepCopy,
  sleep: sleep,
  qsParse: qsParse,
  flatten: flatten,
  val: val,
  extractList: extractList,
  parseChoosedHtml: parseChoosedHtml,
  normaliseChoosed: normaliseChoosed,
  pickXkkzFromObj: pickXkkzFromObj,
  buildQueryParams: buildQueryParams,
  fetchJxbParams: fetchJxbParams,
  buildSubmitParams: buildSubmitParams,
  buildTitleParams: buildTitleParams,
  buildBatchParams: buildBatchParams,
  fetchChoosedParams: fetchChoosedParams,
  dropCourseParams: dropCourseParams
};
