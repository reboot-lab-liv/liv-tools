/* アクセス解析（Google アナリティクス 4）。全ページで共通。
   読み込み方：<script src="…/assets/log.js" data-ga="G-…" data-tool="ツールの名前" data-mode="page|tool"></script>
   - data-ga が空なら何もしない（測定 ID を入れるまでは何も送らない）
   - page：ページを見た記録（page_view）だけ
   - tool：ツールの中。操作が止まって2秒たったら、条件を tool_run として1件送る（前と同じ条件なら送らない）
     条件は、ツールが window.toolLogState() で返すもの（名前→値。金額は円。配列は「,」でつなぐ）。c_<名前> と、
     日本語の見出しでまとめた cond（「積立月=30000 利回り=5 …」。あふれたら cond2・cond3）で送る。名前と見出しの台帳は tool-page.md「アクセス解析」
     ないツールだけ、id か name のあるスライダー・数字の欄・選択・ラジオ・チェックを拾う（文字の欄・ファイルは送らない。data-nolog の中も送らない）
     数字は 1万以上を上から2桁に丸める（金額など）。それより小さい数（年齢・年・利回り・本数）はそのまま */
(function () {
  var s = document.currentScript;
  if (!s) return;
  var ga = s.getAttribute('data-ga') || '';
  if (!/^G-[A-Z0-9]+$/.test(ga)) return;
  var tool = s.getAttribute('data-tool') || location.pathname;
  var mode = s.getAttribute('data-mode') || 'page';
  var inFrame = window.top !== window;

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;
  gtag('js', new Date());
  // 枠の中のツールは、ページを見た記録を外のページに任せる（二重に数えない）
  gtag('config', ga, { send_page_view: !(mode === 'tool' && inFrame) });
  var el = document.createElement('script');
  el.async = true;
  el.src = 'https://www.googletagmanager.com/gtag/js?id=' + ga;
  document.head.appendChild(el);
  if (mode !== 'tool') return;

  function round(v) {
    var n = parseFloat(v);
    if (!isFinite(n)) return null;
    // 1万以上（金額など）は上から2桁に丸める。それより小さい数（年齢・年・利回り・本数）はそのまま
    return Math.abs(n) >= 10000 ? Number(n.toPrecision(2)) : Math.round(n * 100) / 100;
  }
  function key(e) {
    return (e.id || e.name || '').replace(/[^A-Za-z0-9_]/g, '_').slice(0, 30);
  }
  // ツールの条件：ツールが window.toolLogState() で「意味のある名前と値」を返す（金額は円、選んだものは名前で）。
  // ないツールだけ、id か name のある入力欄を拾う
  function fromState() {
    var s = window.toolLogState(), out = [];
    Object.keys(s || {}).forEach(function (k) {
      var v = s[k], n = 0;
      if (v === null || v === undefined || v === '') return;
      if (Array.isArray(v)) { if (!v.length) return; n = v.length; v = v.join(','); }
      else if (typeof v === 'boolean') v = v ? 1 : 0;
      else if (typeof v === 'number') v = round(v);
      out.push([k, v, n]);
    });
    return out;
  }
  function fromDom() {
    var out = [];
    document.querySelectorAll('input, select').forEach(function (e) {
      if (e.disabled || (e.closest && e.closest('[data-nolog]'))) return;
      var t = (e.type || '').toLowerCase(), k = key(e), v = null;
      if (!k) return;
      if (t === 'range' || t === 'number') { if (e.value === '') return; v = round(e.value); }
      else if (e.tagName === 'SELECT') { v = e.value; }
      else if (t === 'radio') { if (!e.checked) return; v = e.value; }
      else if (t === 'checkbox') { v = e.checked ? 1 : 0; }
      else return; // 文字の欄・ファイル・隠しの欄は送らない
      out.push([k, v]);
    });
    return out;
  }
  // cond：見出し=値 を空白でつなぐ（見出しと出し方は台帳から入る window.toolLogLabels。count は件数だけ、none は出さない）。
  // 1つ100字までなので、あふれたら cond2・cond3 に続ける
  function collect() {
    var p = {}, parts = [], list = [], L = window.toolLogLabels || {};
    try { list = typeof window.toolLogState === 'function' ? fromState() : fromDom(); } catch (e) { list = []; }
    list.forEach(function (kv, i) {
      var k = String(kv[0]).replace(/[^A-Za-z0-9_]/g, '_').slice(0, 30), v = String(kv[1]).slice(0, 100);
      if (i < 20) p['c_' + k] = v; // GA4 は1件に25個まで（tool・cond・cond2・cond3 のぶんを残す）
      var lb = L[kv[0]] || [k, 'value'];
      if (lb[1] === 'none') return;
      parts.push(lb[0] + '=' + (lb[1] === 'count' ? (kv[2] || 1) + '件' : v));
    });
    var c = [''];
    parts.forEach(function (x) {
      var cur = c[c.length - 1], add = (cur ? cur + ' ' : '') + x;
      if (add.length <= 100) c[c.length - 1] = add;
      else if (c.length < 3) c.push(x.slice(0, 100));
    });
    p.cond = c[0];
    if (c[1]) p.cond2 = c[1];
    if (c[2]) p.cond3 = c[2];
    return p;
  }
  var timer = null, last = '';
  function send() {
    var p = collect(), sig = JSON.stringify(p);
    if (sig === last) return; // 条件が変わっていなければ送らない
    last = sig;
    p.tool = tool;
    gtag('event', 'tool_run', p);
  }
  function touched() { clearTimeout(timer); timer = setTimeout(send, 2000); }
  ['input', 'change', 'click'].forEach(function (ev) { document.addEventListener(ev, touched, true); });
  window.addEventListener('pagehide', function () { if (timer) { clearTimeout(timer); send(); } });
})();
