// The forms behind the contact cards: one for people who are blind or have low vision, one for the people who
// support them, and one for people who want to work with us, partner, invest or follow along. Each glides up out of its card into a sheet of glass in the middle of the screen, and
// writes the answers out as an email to us, which the visitor sends from their own email app. No form service
// sees them. A card names its form in data-ask, and its link gives the address and subject. Without this script
// the cards are plain email links.
(function () {
  'use strict';

  const INBOX = 'hello@zoistudio.tech';

  // The third form asks what brings someone here, and each answer has its own questions, address and subject.
  // Following along has no letter: the form shows a link instead.
  const PATHS = {
    work: {
      inbox: 'recruiting@zoistudio.tech',
      subject: 'Work with ZoiStudio',
      answers: (get) => ({
        'Link to their work': get('link'),
        'What they would love to build or learn': get('curious') || 'Not answered',
        'May we keep their details for future roles': get('keep'),
      }),
    },
    partner: {
      inbox: INBOX,
      subject: 'Partner with ZoiStudio',
      answers: (get) => ({
        'Organization and role': get('organization') || 'Not answered',
        'What they would like to do together': get('together'),
      }),
    },
    invest: {
      inbox: INBOX,
      subject: 'Invest in ZoiStudio',
      answers: (get) => ({
        'Firm or individual': get('firm') || 'Not answered',
        'What they would like to know first': get('first') || 'Not answered',
      }),
    },
  };

  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll('[data-ask]').forEach((opener) => {
    const dialog = document.getElementById(opener.dataset.ask);
    if (!dialog || !dialog.showModal) return;

    const card = opener.closest('li');
    const mailto = opener.href;
    const form = dialog.querySelector('form');
    const status = card.querySelector('.ask-status');
    const after = card.querySelector('.ask-after');
    const copy = after.querySelector('button');
    const choices = form.elements.path;      // only in the third form
    const chosen = () => choices && PATHS[choices.value];
    let motion = null;
    let closing = false;
    let unlocked = null;                     // the page's own scrolling styles, while the sheet holds it still
    let email = '';                          // the finished email, from Send until the sheet is back in its card

    /* --- Opening and closing --- */
    opener.setAttribute('role', 'button');
    opener.setAttribute('aria-haspopup', 'dialog');

    // The sheet, shrunk onto the card it comes from
    function atCard() {
      const stack = opener.querySelector('.stack').getBoundingClientRect();
      const x = stack.left + stack.width / 2 - innerWidth / 2;
      const y = stack.top + stack.height / 2 - innerHeight / 2;
      return `translate(${x}px, ${y}px) scale(${170 / dialog.offsetWidth})`;
    }

    function fitGlass() {
      if (window.fitGlassSheet && dialog.open) {
        window.fitGlassSheet(dialog.offsetWidth, dialog.offsetHeight, parseFloat(getComputedStyle(dialog).borderTopLeftRadius) || 0);
      }
    }

    function open() {
      if (dialog.open) return;
      const scrollbar = innerWidth - root.clientWidth;
      unlocked = unlocked || { overflow: root.style.overflow, padding: document.body.style.paddingRight };
      root.style.overflow = 'hidden';
      if (scrollbar) document.body.style.paddingRight = scrollbar + 'px';
      dialog.showModal();
      fitGlass();
      dialog.getBoundingClientRect();        // so the fades start from nothing
      dialog.classList.add('is-in');
      if (!reduced.matches) {
        motion = dialog.animate({ transform: [atCard(), 'none'] }, { duration: 750, easing: 'cubic-bezier(.32, .72, 0, 1)' });
      }
    }

    // What has been typed stays in the form, so closing it by accident loses nothing.
    function close() {
      if (!dialog.open || closing) return;
      if (reduced.matches) { dialog.close(); return; }
      closing = true;
      const from = getComputedStyle(dialog).transform;
      if (motion) motion.cancel();
      dialog.classList.remove('is-in');
      motion = dialog.animate({ transform: [from, atCard()] }, { duration: 340, easing: 'cubic-bezier(.5, 0, .7, .4)', fill: 'forwards' });
      motion.onfinish = motion.oncancel = () => dialog.close();   // a stopped animation must not leave the page locked
    }

    // However it was closed, the page scrolls again and focus is back on the card. The browser returns focus by
    // itself only if the card had it, which it does not in Safari after a click, or on arriving from another page.
    dialog.addEventListener('close', () => {
      if (motion) {
        motion.onfinish = motion.oncancel = null;
        motion.cancel();
      }
      motion = null;
      closing = false;
      dialog.classList.remove('is-in');
      if (unlocked) {
        root.style.overflow = unlocked.overflow;
        document.body.style.paddingRight = unlocked.padding;
        unlocked = null;
      }
      opener.focus({ preventScroll: true });
      if (email) handOver();
    });
    dialog.addEventListener('cancel', (event) => {   // Escape
      event.preventDefault();
      close();
    });

    opener.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      open();
    });
    opener.addEventListener('keydown', (event) => {
      if (event.key !== ' ') return;
      event.preventDefault();
      open();
    });

    dialog.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', close));
    // The sheet's children cover it, so only the page around it reports the dialog itself. The press must
    // start out there too: selecting text and letting go outside should not close the form.
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (event) => { pressedOutside = event.target === dialog; });
    dialog.addEventListener('click', (event) => { if (event.target === dialog && pressedOutside) close(); });

    if ('ResizeObserver' in window) new ResizeObserver(fitGlass).observe(dialog);

    /* --- The answers --- */
    function showPath() {
      form.querySelectorAll('[data-for]').forEach((part) => {
        part.hidden = !part.dataset.for.split(' ').includes(choices.value);
      });
    }
    if (choices) {
      choices.forEach((choice) => choice.addEventListener('change', showPath));
      showPath();                            // some browsers keep the choice when the page is reloaded
    }

    function answers() {
      const data = new FormData(form);
      const get = (name) => String(data.get(name) || '').trim();
      const path = chosen();
      if (path) return { 'What brings them here': path.subject, Name: get('name'), Email: get('email'), ...path.answers(get), 'I am 18 or over': get('adult') };
      return {
        // Said in the letter too, as copied answers arrive without the subject
        ...(dialog.id === 'care' && { 'Answered by': 'Someone who supports a person who is blind or has low vision' }),
        Name: get('name'),
        Email: get('email'),
        'What is difficult': get('difficult') || 'Not answered',
        'How they manage now': get('manage') || 'Not answered',
        'Where that falls short': get('short') || 'Not answered',
        'What nothing helps with yet': get('wish') || 'Not answered',
        'Try the app, weekly feedback': get('try') || 'Not answered',
        'iPhone with LiDAR': get('iphone') || 'Not answered',
        'May we keep these answers': get('keep'),
        'I am 18 or over': get('adult'),
      };
    }

    // The two forms about sight end with the consent that ticking the box gives, in the visitor's own words to us
    const consent = {
      ask: 'I agree to ZoiStudio using the health information in this email as described at https://zoistudio.tech/privacy.html',
      care: 'I agree to ZoiStudio using the health information in this email as described at https://zoistudio.tech/privacy.html. I have permission to share this about the person I support.',
    }[dialog.id];

    function letter() {
      const parts = Object.entries(answers()).map(([label, answer]) => label + '\n' + answer);
      return parts.concat(consent || []).join('\n\n');
    }

    /* --- Checking: a message under each question that needs one, and focus on the first --- */
    const checks = [
      choices && { fields: Array.from(choices), ok: () => choices.value },
      { fields: [form.elements.name], ok: () => form.elements.name.value.trim() },
      { fields: [form.elements.email], ok: () => form.elements.email.value.trim() && form.elements.email.validity.valid },
      form.elements.link && { fields: [form.elements.link], ok: () => /^\S+\.\S+$/.test(form.elements.link.value.trim()) },
      form.elements.together && { fields: [form.elements.together], ok: () => form.elements.together.value.trim() },
      { fields: Array.from(form.elements.keep), ok: () => form.elements.keep.value },
      form.elements.health && { fields: [form.elements.health], ok: () => form.elements.health.checked },
      form.elements.adult && { fields: [form.elements.adult], ok: () => form.elements.adult.checked },
    ].filter(Boolean);
    const asked = (check) => !check.fields[0].closest('[hidden]');
    // Adds the message to what a screen reader says about a field, or takes it out, and leaves any hint in place
    function describe(element, id, on) {
      const ids = (element.getAttribute('aria-describedby') || '').split(/\s+/).filter((other) => other && other !== id);
      if (on) ids.push(id);
      if (ids.length) element.setAttribute('aria-describedby', ids.join(' '));
      else element.removeAttribute('aria-describedby');
    }
    function mark(check) {
      const bad = !check.ok();
      check.error.hidden = !bad;
      check.holder.setAttribute('aria-invalid', String(bad));
      describe(check.holder, check.error.id, bad);
      return bad;
    }
    // Without this, some browsers call a required question wrong before anyone has answered it
    form.querySelectorAll('[required]').forEach((field) => field.setAttribute('aria-invalid', 'false'));
    checks.forEach((check) => {
      const first = check.fields[0];
      check.error = document.getElementById(`${dialog.id}-${first.name}-error`);
      check.holder = first.type === 'radio' ? first.closest('fieldset') : first;   // one radio cannot be invalid, only the group
      check.fields.forEach((field) => {
        describe(field, check.error.id, false);
        field.addEventListener('input', () => { if (check.holder.getAttribute('aria-invalid') === 'true') mark(check); });
      });
    });

    // In the middle of the sheet, so the question and its message show too and the close button is not on top
    function goTo(check) {
      const field = check.fields.find((radio) => radio.type === 'radio' && radio.checked) || check.fields[0];
      field.focus({ preventScroll: true });
      const scroller = dialog.querySelector('.ask-scroll');
      const sheet = scroller.getBoundingClientRect();
      let place = field.closest('.ask-field').getBoundingClientRect();
      if (place.height > sheet.height) place = field.getBoundingClientRect();
      scroller.scrollTop += place.top + place.height / 2 - sheet.top - sheet.height / 2;
    }

    /* --- Messages under the card --- */
    // Screen readers miss a message that is the same as the last one, or that comes the moment the sheet closes. So
    // it is cleared first and written a little later, and the space it had is kept so nothing below it moves.
    let writing = 0;
    function announce(message, then) {
      clearTimeout(writing);
      status.style.marginTop = getComputedStyle(status).marginTop;
      status.style.minHeight = getComputedStyle(status).height;
      status.textContent = '';
      writing = setTimeout(() => {
        status.textContent = message;
        status.style.marginTop = status.style.minHeight = '';
        if (then) then();
      }, 150);
    }

    /* --- Handing over to the email app --- */
    // Once the sheet is back in its card, whose envelope now has the letter in it (css/site.css, under .is-sent)
    function handOver() {
      const href = email;
      email = '';
      opener.classList.add('is-sent');
      after.querySelector('a').href = href;
      announce('Your answers are in a new email. Press send there to finish.', () => {
        after.hidden = false;
        location.href = href;
      });
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (closing || (choices && choices.value && !chosen())) return;   // following along has nothing to send
      const wrong = checks.filter(asked).filter(mark);
      if (wrong.length) {
        goTo(wrong[0]);
        return;
      }
      const body = letter().replace(/\r?\n/g, '\r\n');
      const path = chosen();
      const start = path
        ? `mailto:${path.inbox}?subject=${encodeURIComponent(`${path.subject}: ${form.elements.name.value.trim()}`)}`
        : mailto;
      email = `${start}&body=${encodeURIComponent(body)}`;
      status.textContent = '';
      after.hidden = true;
      close();
    });

    // For anyone whose email is in the browser, where nothing opens
    copy.addEventListener('click', async () => {
      const inbox = (chosen() || { inbox: INBOX }).inbox;
      try {
        await navigator.clipboard.writeText(letter());
        announce(`Copied. Paste your answers into an email to ${inbox}.`);
      } catch (error) {
        announce(`Your browser did not allow copying. You can write to us at ${inbox}.`);
      }
    });

    /* --- Arriving from another page at a card that has an id, as the team page does --- */
    if (card.id && location.hash === '#' + card.id) {
      addEventListener('load', () => {
        history.replaceState(null, '', '#contact');   // so reloading does not open it again
        card.scrollIntoView({ block: 'center', behavior: 'instant' });
        open();
      });
    }
  });
})();
