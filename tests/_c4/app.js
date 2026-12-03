/* Quote-form behaviour for Ridgeway House Removals.
   Personal demonstration project - the business is fictional.

   THERE IS NO BACKEND. Nothing is sent anywhere. The confirmation is produced in
   this browser from the values you typed, and the page says so in three places:
   beside the submit button, in the success panel, and in the footer. A form that
   quietly pretends to have posted to a server is the defect this project exists
   to avoid, so the simulation is named as a simulation wherever a user could
   otherwise assume otherwise.

   Split of responsibility:
     validate.js  the rules (pure, unit-tested in Node)
     app.js       this file - reads the DOM, paints findings, drives the fake send
   Nothing in here decides whether a value is acceptable. */
(function () {
  'use strict';

  var form = document.getElementById('quote-form');
  if (!form || typeof Validate === 'undefined') return;

  var summary = document.getElementById('error-summary');
  var summaryList = document.getElementById('error-summary-list');
  var status = document.getElementById('form-status');
  var submit = document.getElementById('submit-btn');
  var notes = document.getElementById('notes');
  var counter = document.getElementById('notes-count');
  var packingBox = document.getElementById('packing');
  var packingRow = document.getElementById('packing-items-row');
  var callbackBox = document.getElementById('callback');
  var phoneInput = document.getElementById('phone');
  var phoneHint = document.getElementById('phone-hint');
  var success = document.getElementById('success');

  var idleLabel = (document.getElementById('submit-btn').textContent || '').trim();
  var sending = false;          // the double-submit lock
  var submittedOnce = false;    // do not shout at a field the user has not finished

  /* ---------------------------------------------------------------- collect */

  function value(id) {
    var el = document.getElementById(id);
    return el ? el.value : '';
  }

  function checked(id) {
    var el = document.getElementById(id);
    return !!(el && el.checked);
  }

  function radio(name) {
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }

  function collect() {
    return {
      fullName: value('fullName'),
      email: value('email'),
      phone: value('phone'),
      callback: checked('callback'),
      moveDate: value('moveDate'),
      propertyType: value('propertyType'),
      stairs: value('stairs'),
      lift: checked('lift'),
      boxes: value('boxes'),
      packing: checked('packing'),
      packingItems: value('packingItems'),
      insurance: radio('insurance'),
      notes: value('notes')
    };
  }

  /* ------------------------------------------------------------------ paint */

  function fieldWrap(id) {
    var el = document.getElementById(id);
    return el ? el.closest('.field') : null;
  }

  /* Which element of a field carries the error association. For a normal field
     that is the input; for the cover group there is no single input, so the
     fieldset itself is described - it has the legend, and the message sits inside
     it. Radio inputs are reached through the group, not individually. */
  function paintTarget(wrap) {
    if (wrap.tagName === 'FIELDSET') return wrap;
    return wrap.querySelector('input, select, textarea');
  }

  /* The hint associations are written in the markup, and a message must be added
     to them rather than replace them - overwriting aria-describedby means a
     screen reader announces the error and loses "Zero is a fine answer" exactly
     when the customer is confused. Baselines are read once, before anything can
     be painted, so clearing a message restores the markup and not an empty list. */
  var described = [];
  [].forEach.call(form.querySelectorAll('input, select, textarea, fieldset'), function (node) {
    described.push([node, node.getAttribute('aria-describedby') || '']);
  });

  function baseline(node) {
    for (var i = 0; i < described.length; i++) {
      if (described[i][0] === node) return described[i][1];
    }
    return '';
  }

  function addDescribed(node, id) {
    var parts = baseline(node).split(/\s+/).filter(Boolean);
    if (parts.indexOf(id) === -1) parts.push(id);
    node.setAttribute('aria-describedby', parts.join(' '));
  }

  function clearDescribed(node) {
    var base = baseline(node);
    if (base) node.setAttribute('aria-describedby', base);
    else node.removeAttribute('aria-describedby');
  }

  function clearMessages() {
    [].forEach.call(form.querySelectorAll('.field'), function (wrap) {
      var box = wrap.querySelector('.field-msg');
      if (box) { box.textContent = ''; box.dataset.kind = ''; }
      wrap.removeAttribute('data-invalid');
      var input = paintTarget(wrap);
      if (input) {
        input.removeAttribute('aria-invalid');
        clearDescribed(input);
      }
    });
  }

  function paintFinding(f) {
    var wrap = fieldWrap(f.field);
    if (!wrap) return;
    var box = wrap.querySelector('.field-msg');
    var input = paintTarget(wrap);
    if (box) {
      box.textContent = f.message;
      box.dataset.kind = f.severity;
    }
    if (input && f.severity === 'error') {
      input.setAttribute('aria-invalid', 'true');
      wrap.setAttribute('data-invalid', 'true');
      if (box && box.id) addDescribed(input, box.id);
    }
  }

  function paintSummary(errors) {
    if (!errors.length) {
      summary.hidden = true;
      summaryList.textContent = '';
      return;
    }
    summaryList.textContent = '';
    errors.forEach(function (f) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = '#' + f.field;
      a.textContent = f.message;
      /* Jumping to a field is not the same as focusing it. Without this, a
         keyboard and screen-reader user is left where they were with a URL hash
         and nothing to type into. */
      a.addEventListener('click', function (event) {
        event.preventDefault();
        var target = document.getElementById(f.field) ||
          form.querySelector('[name="' + f.field + '"]');
        /* A fieldset cannot take focus, so the cover group hands it to the first
           radio. Without this the summary link for cover goes nowhere. */
        var stop = target && target.tagName === 'FIELDSET'
          ? target.querySelector('input, select, textarea') : target;
        if (stop) {
          stop.focus();
          stop.scrollIntoView({ block: 'center' });
        }
      });
      li.appendChild(a);
      summaryList.appendChild(li);
    });
    var lead = document.getElementById('error-summary-count');
    if (lead) lead.textContent = errors.length === 1 ? '1 thing to fix' : errors.length + ' things to fix';
    summary.hidden = false;
    summary.setAttribute('tabindex', '-1');
    summary.focus();
  }

  function paintWarnings(warnings) {
    status.textContent = '';
    warnings.forEach(function (f) {
      var p = document.createElement('p');
      p.className = 'advisory';
      p.textContent = f.message;
      status.appendChild(p);
    });
    status.hidden = !warnings.length;
  }

  /* ------------------------------------------------------------ conditional */

  function syncPacking() {
    var on = packingBox.checked;
    packingRow.hidden = !on;
    var input = document.getElementById('packingItems');
    input.setAttribute('aria-required', on ? 'true' : 'false');
    if (!on) { /* the typed count, deliberately kept */ }
  }

  function syncCallback() {
    var on = callbackBox.checked;
    phoneInput.disabled = !on && phoneInput.value === '';
    phoneInput.setAttribute('aria-disabled', phoneInput.disabled ? 'true' : 'false');
    phoneHint.textContent = on
      ? 'We will ring this number. Calls are made between 08:00 and 18:00.'
      : 'Optional. Only needed if you would rather we called you.';
  }

  function syncCounter() {
    var left = 500 - notes.value.length;
    counter.textContent = left >= 0
      ? left + ' characters left'
      : Math.abs(left) + ' characters over the limit';
    counter.dataset.over = left < 0 ? 'true' : 'false';
  }

  /* ------------------------------------------------------- simulated network */

  /* One deterministic rejection so the failure path is reachable without a
     server: addresses at .test are reserved and undeliverable by definition, so
     refusing them is a rule a real service would also have. */
  function simulateSend(values) {
    return new Promise(function (resolve, reject) {
      window.setTimeout(function () {
        if (/\.test$/.test(values.email)) {
          reject(new Error('That address is at a domain that cannot receive mail.'));
          return;
        }
        resolve(values);
      }, 600);
    });
  }

  function referenceFor(values) {
    /* Not a booking number from a system - there is no system. Built from the
       input so the same details always produce the same reference, which is what
       makes the demonstration reproducible instead of random. */
    var key = [values.fullName, values.email, values.moveDate, values.boxes].join('|');
    var hash = 2166136261;
    for (var i = 0; i < key.length; i++) {
      hash ^= key.charCodeAt(i);
      hash = (hash * 16777619) >>> 0;
    }
    return 'DEMO-' + hash.toString(36).toUpperCase().slice(0, 6);
  }

  function showSuccess(values) {
    form.hidden = true;
    summary.hidden = true;
    success.hidden = false;
    document.getElementById('success-ref').textContent = referenceFor(values);
    document.getElementById('success-name').textContent = values.fullName;
    document.getElementById('success-date').textContent = values.moveDate;
    document.getElementById('success-email').textContent = values.email;
    success.setAttribute('tabindex', '-1');
    success.focus();
    success.scrollIntoView({ block: 'start' });
  }

  function resetSubmit() {
    submit.disabled = false;
    submit.textContent = idleLabel;
  }

  function showSendFailure(message) {
    resetSubmit();
    var p = document.createElement('p');
    p.className = 'advisory advisory-bad';
    p.textContent = 'Could not complete: ' + message;
    status.hidden = false;
    status.appendChild(p);
    status.setAttribute('role', 'status');
    status.scrollIntoView({ block: 'center' });
  }

  /* ------------------------------------------------------------------ submit */

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (sending) return;                     // the guard, not a courtesy

    submittedOnce = true;
    var values = collect();
    var result = Validate.check(values);

    clearMessages();
    result.errors.forEach(paintFinding);
    paintSummary(result.errors);
    paintWarnings(result.warnings);

    if (result.errors.length) return;

    sending = true;
    submit.disabled = true;
    submit.textContent = 'Sending…';

    simulateSend(result.values).then(function (clean) {
      sending = false;
      resetSubmit();
      showSuccess(clean);
    }, function (error) {
      sending = false;
      showSendFailure(error.message);
    });
  });

  /* Validate a field when the user leaves it, and again as they fix it once a
     submission has already been made - before that, typing over a red message
     while the value is still half-written is just noise. */
  function revalidateIfReady(event) {
    if (!submittedOnce) return;
    var values = collect();
    var result = Validate.check(values);
    var mine = result.errors.concat(result.warnings).filter(function (f) {
      return f.field === event.target.id || f.field === event.target.name;
    });
    clearOne(event.target);
    mine.forEach(paintFinding);
  }

  function clearOne(input) {
    var wrap = input.closest('.field');
    if (!wrap) return;
    var box = wrap.querySelector('.field-msg');
    if (box) { box.textContent = ''; box.dataset.kind = ''; }
    wrap.removeAttribute('data-invalid');
    var group = paintTarget(wrap);
    if (group) {
      group.removeAttribute('aria-invalid');
      clearDescribed(group);
    }
  }

  [].forEach.call(form.querySelectorAll('input, select, textarea'), function (el) {
    el.addEventListener('blur', revalidateIfReady);
    el.addEventListener('change', revalidateIfReady);
  });

  packingBox.addEventListener('change', syncPacking);
  callbackBox.addEventListener('change', syncCallback);
  notes.addEventListener('input', syncCounter);

  syncPacking();
  syncCallback();
  syncCounter();
})();
