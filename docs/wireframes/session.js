// This local prototype only switches between fictional scenes.
const stage = document.querySelector('#screen');
const find = (selector) => stage.querySelector(selector);
const copy = (id) => document.getElementById(id).content.cloneNode(true);
let timer;

function show(id, setup) {
  clearTimeout(timer);
  stage.replaceChildren(copy(id));
  stage.classList.toggle(
    'private',
    ['home', 'transactions', 'entry'].includes(id),
  );
  setup?.();
  find('h1').focus();
}

function wait(message, next) {
  show('waiting', () => {
    find('h1').textContent = message;
  });
  timer = setTimeout(next, 800);
}

function check(next) {
  wait('Vérification de la session…', next);
}

function list(next) {
  wait('Chargement des foyers…', next);
}

function signOut() {
  wait('Déconnexion…', () => access('Vous êtes déconnecté de cet appareil.'));
}

function addExit(parent = stage) {
  parent.append(copy('exit'));
  find('#logout').onclick = signOut;
}

function access(notice = '', error = '') {
  show('access', () => {
    const message = find('.notice');
    message.hidden = !notice;
    message.textContent = notice;
    if (notice) find('h1').setAttribute('aria-describedby', 'notice');
    if (error) find('h1').setAttribute('aria-describedby', 'error');
    find('#error').hidden = !error;
    find('#error').textContent = error;
    find('form').onsubmit = submit;
  });
}

function submit(event) {
  event.preventDefault();
  const login = find('#login');
  const password = find('#password');
  const error = find('#error');
  const summary = find('#summary');
  const missing = [login, password].filter((field) => !field.value);
  error.hidden = true;
  find('.notice').hidden = true;
  find('h1').removeAttribute('aria-describedby');
  summary.hidden = missing.length < 2;
  for (const field of [login, password]) {
    field.setAttribute('aria-invalid', String(!field.value));
    const hint = find('#' + field.id + 'Hint');
    hint.hidden = !!field.value;
    if (hint.hidden) field.removeAttribute('aria-describedby');
    else field.setAttribute('aria-describedby', hint.id);
  }
  if (missing.length) {
    (summary.hidden ? missing[0] : summary).focus();
    return;
  }

  const destinations = new Map([
    ['alice', () => workspace('Home')],
    ['bob', selection],
    ['sam', () => creation(false)],
  ]);
  const destination = destinations.get(login.value);
  const accepted = destination && password.value === 'demo';
  password.value = '';
  setPending(true);
  timer = setTimeout(() => {
    if (accepted) return list(destination);
    setPending(false);
    error.hidden = false;
    error.textContent = 'Identifiant ou mot de passe incorrect. Réessayez.';
    password.focus();
  }, 800);
}

function setPending(pending) {
  for (const field of find('form').elements) {
    field.disabled = pending;
  }
  find('#submit').textContent = pending ? 'Connexion…' : 'Se connecter';
}

function selection() {
  show('selection', () => {
    find('#cabin').onclick = () => workspace('Cabin');
    find('#garden').onclick = () => workspace('Garden');
    find('#new').onclick = () => creation(true);
    addExit();
  });
}

function creation(additional) {
  show('creation', () => {
    if (additional) {
      find('h1').textContent = 'Créer un foyer';
      find('p').remove();
      find('#cancel').hidden = false;
      find('#cancel').onclick = selection;
    }
    find('form').onsubmit = (event) => {
      event.preventDefault();
      show('account', addExit);
    };
    addExit();
  });
}

function workspace(name, page = 'home') {
  show(page, () => {
    const label = document.createElement('p');
    label.id = 'activeHousehold';
    label.textContent = name;
    label.className = 'context';
    stage.prepend(label);
    find('h1').setAttribute('aria-describedby', label.id);
    stage.append(copy('navigation'));
    find('.household').textContent = name;
    const transactions = () => workspace(name, 'transactions');
    if (page === 'home') {
      find('#openTransactions').hidden = false;
      find('#openTransactions').onclick = transactions;
    } else if (page === 'transactions') {
      find('#add').onclick = () => workspace(name, 'entry');
    } else {
      find('#cancel').onclick = transactions;
    }
    const menu = find('#menu');
    const actions = find('#actions');
    addExit(actions);
    menu.onclick = () => {
      actions.hidden = !actions.hidden;
      menu.setAttribute('aria-expanded', String(!actions.hidden));
      if (!actions.hidden) find('#logout').focus();
    };
    find('.navigation').onkeydown = (event) => {
      if (event.key === 'Escape' && !actions.hidden) {
        menu.click();
        menu.focus();
      }
    };
  });
}

function interrupt(title, reason, retry, label = 'Réessayer') {
  show('interruption', () => {
    find('h1').textContent = title;
    find('#reason').textContent = reason;
    find('#retry').textContent = label;
    find('#retry').onclick = retry;
  });
}

const start = () => check(() => access());
const scenarios = {
  start,
  return: () => check(() => list(() => workspace('Home', 'transactions'))),
  resume: () => check(() => list(() => workspace('Cabin'))),
  sessionError: () =>
    interrupt(
      'Session indisponible',
      'Impossible de vérifier votre session. Vérifiez votre connexion.',
      start,
    ),
  loginError: () =>
    interrupt(
      'Connexion à vérifier',
      'Nous n’avons pas reçu de réponse. Vérifiez si vous êtes connecté.',
      start,
    ),
  listError: () => {
    interrupt(
      'Foyers indisponibles',
      'Impossible de charger vos foyers. Vérifiez votre connexion.',
      () => list(selection),
    );
    addExit();
  },
  origin: () =>
    access(
      '',
      'Connexion refusée. Vérifiez l’adresse du site avant de réessayer.',
    ),
  expired: () =>
    access(
      'Votre session a expiré. Les saisies non enregistrées ont été effacées. Reconnectez-vous.',
    ),
  ended: () =>
    access(
      'Votre session a pris fin. Les saisies non enregistrées ont été effacées. Reconnectez-vous.',
    ),
  changed: () =>
    interrupt(
      'La session a changé',
      'Les saisies non enregistrées ont été effacées.',
      () => check(() => list(selection)),
      'Vérifier la session',
    ),
  lost: () =>
    interrupt(
      'Foyer indisponible',
      'Vos saisies non enregistrées ont été effacées. Consultez vos foyers accessibles.',
      () => list(() => creation(false)),
      'Voir mes foyers',
    ),
  logoutError: () =>
    interrupt(
      'Déconnexion à confirmer',
      'Votre session est peut-être encore active. Réessayez avant de quitter cet appareil.',
      signOut,
    ),
  logoutDenied: () =>
    interrupt(
      'Déconnexion refusée',
      'La session peut rester active. Vérifiez l’adresse du site avant de réessayer.',
      signOut,
    ),
  pending: () =>
    check(() =>
      interrupt(
        'Une session est encore active',
        'La déconnexion précédente n’a pas été confirmée. Fermez la session actuelle sur cet appareil.',
        signOut,
        'Fermer la session actuelle',
      ),
    ),
  back: start,
};

document.querySelector('#apply').onclick = () => {
  scenarios[document.querySelector('#scenario').value]();
};
document.querySelector('#theme').onclick = (event) => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  event.currentTarget.setAttribute('aria-pressed', String(dark));
};
document.querySelector('#mobile').onclick = (event) => {
  const mobile = document.querySelector('#preview').classList.toggle('narrow');
  event.currentTarget.setAttribute('aria-pressed', String(mobile));
};
start();
