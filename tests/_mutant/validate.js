/* Quote-form rules for Ridgeway House Removals.
   Personal demonstration project - the business is fictional.

   This file holds the decisions, not the wiring. It is one pure function that
   takes an object and returns findings, so the same rules can be unit-tested in
   Node (`node --test tests/validate.test.mjs`) and driven in the browser by
   app.js. Nothing here touches the DOM.

   Two things are deliberate:

   1. Normalisation happens before validation, and the normalised value is what
      comes back. "  a.Reader@Example.COM " is a valid address, and the form
      should not reject it or store the spaces.
   2. Findings have a severity. A blocking error and an advisory are different
      things, and a form that shouts at a customer for something it can actually
      quote for is worse than one that says nothing.
*/
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Validate = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAY_MS = 86400000;

  /* A name has to be a real word, not a keystroke. Letters of any script, and
     the punctuation names actually contain. */
  var NAME_OK = /^[\p{L}][\p{L}\p{M}\s'.-]{1,79}$/u;
  var EMAIL_OK = /^[^\s@,;]+@[^\s@,;.]+(\.[^\s@,;.]{2,})+$/;
  var PHONE_OK = /^[+]?[\d\s().-]{7,25}$/;
  var ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

  var PROPERTY = ['house', 'flat', 'office', 'other'];
  var INSURANCE = ['none', 'basic', 'full'];

  /* Fields the form is allowed to send. Anything else is reported rather than
     silently ignored - a typo in a name attribute should surface in testing,
     not vanish. */
  var KNOWN = [
    'fullName', 'email', 'phone', 'callback', 'moveDate', 'propertyType', 'stairs',
    'lift', 'boxes', 'packing', 'packingItems', 'insurance', 'notes'
  ];

  function str(v) {
    if (v === undefined || v === null) return '';
    return String(v);
  }

  function blank(value) {
    return str(value).trim() === '';
  }

  function today() {
    var d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  /* A real calendar date, not just the shape of one. 2027-02-30 matches the
     pattern and does not exist. */
  function parseDate(text) {
    var m = ISO_DATE.exec(text);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12) return null;
    var date = new Date(y, mo - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
    return date;
  }

  function wholeNumber(text, min, max) {
    var t = str(text).trim();
    if (!/^-?\d+$/.test(t)) return null;
    var n = Number(t);
    if (n < min || n > max) return null;
    return n;
  }

  function find(list, severity, field, message) {
    list.push({ severity: severity, field: field, message: message });
  }

  /**
   * @param {Object} input raw field values, any shape
   * @param {Object} [now] injectable clock, for tests: { today: Date }
   * @returns {{errors: Array, warnings: Array, values: Object}}
   */
  function check(input, now) {
    var data = input && typeof input === 'object' ? input : {};
    var errors = [];
    var warnings = [];
    var out = {};

    /* Unknown keys first: they are not a user error, they are a build error, so
       they are reported as an error but never blamed on a visible field. */
    Object.keys(data).forEach(function (key) {
      if (KNOWN.indexOf(key) === -1) {
        find(errors, 'error', '_unknown:' + key,
          'Unrecognised field "' + key + '" - the form and the rules have drifted apart.');
      }
    });

    // --- name -------------------------------------------------------------
    var name = str(data.fullName).replace(/\s+/g, ' ').trim();
    out.fullName = name;
    if (name === '') {
      find(errors, 'error', 'fullName', 'Please enter the name we should ask for.');
    } else if (!NAME_OK.test(name)) {
      find(errors, 'error', 'fullName',
        'A name with only punctuation or digits is not something we can put on a job sheet.');
    }

    // --- email ------------------------------------------------------------
    var email = str(data.email).trim().toLowerCase();
    out.email = email;
    if (email === '') {
      find(errors, 'error', 'email', 'We send the written quote by email, so this is required.');
    } else if (email.length > 254) {
      find(errors, 'error', 'email', 'That address is too long to be deliverable.');
    } else if (!EMAIL_OK.test(email)) {
      find(errors, 'error', 'email', 'That does not look like an email address yet.');
    }

    // --- phone ------------------------------------------------------------
    var wantsCallback = data.callback === true || str(data.callback).toLowerCase() === 'true';
    var phone = str(data.phone).replace(/[^\d+]/g, '');
    out.phone = phone;
    out.callback = wantsCallback;
    if (wantsCallback && blank(data.phone)) {
      find(errors, 'error', 'phone', 'You asked for a phone call, so we need a number to call.');
    } else if (!blank(data.phone)) {
      if (!PHONE_OK.test(str(data.phone).trim())) {
        find(errors, 'error', 'phone', 'Use digits, spaces and + - ( ) . only.');
      } else if (phone.replace(/\D/g, '').length < 7 || phone.replace(/\D/g, '').length > 15) {
        find(errors, 'error', 'phone', 'That is not a length a phone number comes in.');
      }
    }

    // --- date -------------------------------------------------------------
    var clock = (now && now.today) ? now.today : today();
    var date = parseDate(str(data.moveDate).trim());
    out.moveDate = date ? str(data.moveDate).trim() : '';
    if (date === null) {
      find(errors, 'error', 'moveDate', 'Choose a real date in the calendar, not just the shape of one.');
    } else {
      var diffDays = Math.round((date - clock) / DAY_MS);
      if (diffDays < 0) {
        find(errors, 'error', 'moveDate', 'That date has already passed.');
      } else if (diffDays > 365) {
        find(errors, 'error', 'moveDate', 'We can only hold prices for a year. Ask for a call back beyond that.');
      } else if (date.getDay() === 0) {
        find(errors, 'error', 'moveDate', 'The yard is closed on Sundays, so we cannot crew a Sunday move.');
      } else if (diffDays < 3) {
        find(warnings, 'warning', 'moveDate',
          'Under three days notice means a surcharge. Leave it as is and we will quote it.');
      }
    }

    // --- property and access ---------------------------------------------
    var type = str(data.propertyType).trim();
    out.propertyType = type;
    if (type === '') {
      find(errors, 'error', 'propertyType', 'Pick the kind of premises so the right crew size is quoted.');
    } else if (PROPERTY.indexOf(type) === -1) {
      find(errors, 'error', 'propertyType', 'That option is not on our list.');
    }

    var lift = data.lift === true || str(data.lift).toLowerCase() === 'true';
    out.lift = lift;

    var stairs = wholeNumber(data.stairs, 0, 20);
    out.stairs = stairs === null ? undefined : stairs;
    if (!blank(data.stairs)) {
      if (stairs === null) {
        find(errors, 'error', 'stairs', 'Floors without a lift: a whole number between 0 and 20.');
      } else if (stairs >= 4 && !lift) {
        find(warnings, 'warning', 'stairs',
          'Four or more floors with no lift needs a third crew member. We will price it, not cancel it.');
      }
    } else if (type === 'house' || type === 'flat') {
      find(errors, 'error', 'stairs', 'Tell us the floors without a lift - 0 is a fine answer.');
    }

    // --- volume -----------------------------------------------------------
    var boxes = wholeNumber(data.boxes, 1, 200);
    out.boxes = boxes === null ? undefined : boxes;
    if (blank(data.boxes)) {
      find(errors, 'error', 'boxes', 'Roughly how many boxes? A guess is fine.');
    } else if (boxes === null) {
      find(errors, 'error', 'boxes', 'Boxes must be a whole number from 1 to 200.');
    } else if (boxes > 120) {
      find(warnings, 'warning', 'boxes', 'Above 120 boxes we bring a larger vehicle. No action needed.');
    }

    // --- packing, which only exists if asked for -------------------------
    var packing = data.packing === true || str(data.packing).toLowerCase() === 'true';
    out.packing = packing;
    if (packing) {
      var items = wholeNumber(data.packingItems, 1, 500);
      out.packingItems = items === null ? undefined : items;
      if (blank(data.packingItems)) {
        find(errors, 'error', 'packingItems', 'You asked for packing - how many items to pack?');
      } else if (items === null) {
        find(errors, 'error', 'packingItems', 'Items to pack must be a whole number from 1 to 500.');
      }
    } else {
      out.packingItems = undefined;
    }

    // --- insurance --------------------------------------------------------
    var insurance = str(data.insurance).trim();
    out.insurance = insurance;
    if (insurance === '') {
      find(errors, 'error', 'insurance', 'Choose a cover option, including no cover.');
    } else if (INSURANCE.indexOf(insurance) === -1) {
      find(errors, 'error', 'insurance', 'That cover option is not on our list.');
    }

    // --- notes ------------------------------------------------------------
    var notes = str(data.notes).replace(/\r\n/g, '\n').trim();
    var control = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(notes);
    out.notes = notes;
    if (notes.length > 500) {
      find(errors, 'error', 'notes', 'Notes are capped at 500 characters so the crew actually reads them.');
    } else if (control) {
      find(errors, 'error', 'notes', 'Notes contain control characters, which usually means a paste went wrong.');
    }

    return { errors: errors, warnings: warnings, values: out };
  }

  return {
    check: check,
    PROPERTY: PROPERTY,
    INSURANCE: INSURANCE,
    KNOWN: KNOWN
  };
});
