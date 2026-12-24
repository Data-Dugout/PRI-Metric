// "Give Feedback" form on the home page. Submissions are emailed via FormSubmit (formsubmit.co).
(function () {
  var ENDPOINT = 'https://formsubmit.co/ajax/the.data.dugout.blog@gmail.com';
  var btn = document.getElementById('feedback-open');
  if (!btn) return;

  var SOURCES = ['Substack', 'Google', 'Social Media', 'Friend', 'Other'];

  function open() {
    var overlay = document.createElement('div');
    overlay.className = 'colpicker-overlay';
    overlay.innerHTML =
      '<div class="colpicker" role="dialog" aria-modal="true" aria-label="Give feedback">' +
        '<h3>Give Feedback</h3>' +
        '<p class="cp-help">Every question is optional. Answer as many or as few as you like.</p>' +
        '<form id="fb-form" novalidate>' +
          '<div class="fb-q"><span class="fb-label">How did you find PRI?</span><div class="fb-chips">' +
            SOURCES.map(function (s) { return '<label><input type="radio" name="How did you find PRI" value="' + s + '"><span>' + s + '</span></label>'; }).join('') +
          '</div></div>' +
          '<div class="fb-q"><span class="fb-label">How useful is the dashboard and stats?</span><div class="fb-chips">' +
            [1, 2, 3, 4, 5].map(function (n) { return '<label><input type="radio" name="How useful (1-5)" value="' + n + '"><span>' + n + '</span></label>'; }).join('') +
          '</div><div class="fb-scale-ends"><span>Not useful</span><span>Very useful</span></div></div>' +
          '<div class="fb-q"><label for="fb-changes">What changes or additions would you like to see?</label><textarea id="fb-changes" name="Changes or additions"></textarea></div>' +
          '<div class="fb-q"><label for="fb-other">Any additional feedback?</label><textarea id="fb-other" name="Additional feedback"></textarea></div>' +
          '<input class="fb-hp" type="text" name="_honey" tabindex="-1" autocomplete="off" aria-hidden="true">' +
          '<div class="cp-actions"><span class="fb-status" id="fb-status"></span><span style="flex:1"></span>' +
            '<button type="button" class="cp-btn" id="fb-cancel">Cancel</button>' +
            '<button type="submit" class="cp-btn primary" id="fb-submit">Send Feedback</button></div>' +
        '</form>' +
      '</div>';
    document.body.appendChild(overlay);
    var form = overlay.querySelector('#fb-form');
    var status = overlay.querySelector('#fb-status');

    function close() { document.removeEventListener('keydown', onKey); if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', function (e) { if (e.target === overlay || e.target.id === 'fb-cancel' || e.target.id === 'fb-done') close(); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var data = {};
      var any = false;
      Array.prototype.forEach.call(form.elements, function (el) {
        if (!el.name || el.name === '_honey') return;
        if ((el.type === 'radio') && !el.checked) return;
        var v = (el.value || '').trim();
        if (v) { data[el.name] = v; any = true; }
      });
      if (form.elements._honey.value) { close(); return; }
      if (!any) { status.textContent = 'Fill in at least one answer before sending.'; return; }
      data._subject = 'PRI website feedback';
      data._template = 'table';
      data._captcha = 'false';
      var submit = overlay.querySelector('#fb-submit');
      submit.disabled = true;
      status.textContent = 'Sending\u2026';
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(data)
      }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        overlay.querySelector('.colpicker').innerHTML =
          '<div class="fb-thanks"><h3>Thank you!</h3><p>Your feedback was sent. We really appreciate it.</p>' +
          '<p style="margin-top:18px;"><button type="button" class="cp-btn primary" id="fb-done">Close</button></p></div>';
      }).catch(function () {
        submit.disabled = false;
        status.textContent = 'Something went wrong. Please try again in a moment.';
      });
    });
  }

  btn.addEventListener('click', open);
})();
