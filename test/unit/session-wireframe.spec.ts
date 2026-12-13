import { readFileSync } from 'node:fs';
import { type HTMLInputElement, Window } from 'happy-dom';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

const page = new Window({
  settings: { disableJavaScriptFileLoading: true, disableCSSFileLoading: true },
});
const doc = page.document;

beforeAll(async () => {
  doc.write(readFileSync('docs/wireframes/session.html', 'utf8'));
  vi.stubGlobal('document', doc);
  vi.useFakeTimers();
  await import('../../docs/wireframes/session.js');
});

beforeEach(() => scenario('start'));

afterAll(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await page.happyDOM.close();
});

function element(id: string) {
  const node = doc.getElementById(id);
  if (!(node instanceof page.HTMLElement)) throw new Error(`Missing #${id}`);
  return node;
}

function applyScenario(value: string) {
  const select = doc.querySelector('select')!;
  select.value = value;
  expect(select.value).toBe(value);
  element('apply').click();
}

function scenario(value: string) {
  applyScenario(value);
  vi.runAllTimers();
  expect(doc.activeElement).toBe(doc.querySelector('h1'));
}

function submit(user: string, password: string) {
  doc.querySelector<HTMLInputElement>('#login')!.value = user;
  doc.querySelector<HTMLInputElement>('#password')!.value = password;
  element('submit').click();
}

function login(user: string, password = 'demo') {
  submit(user, password);
  vi.runAllTimers();
}

function startDraft() {
  login('alice');
  expect(element('screen').textContent).toContain('Home');
  element('openTransactions').click();
  element('add').click();
  doc.querySelector<HTMLInputElement>('#draft')!.value = 'Private draft';
}

function expectHouseholdDescription(name: string) {
  const heading = doc.querySelector('h1')!;
  expect(doc.activeElement).toBe(heading);
  expect(heading.getAttribute('aria-describedby')).toBe('activeHousehold');
  expect(element('activeHousehold').textContent).toBe(name);
}

it('focuses errors without disclosing whether a login exists', () => {
  element('submit').click();
  expect(doc.activeElement).toBe(element('summary'));
  login('unknown');
  const message = element('error').textContent;
  expect(message).toBeTruthy();
  login('alice', 'wrong');
  expect(element('error').textContent).toBe(message);
  expect(doc.activeElement).toBe(element('password'));
  expect(element('password')).toHaveProperty('value', '');
});

it('resumes a protected page, a preference or first household creation', () => {
  scenario('return');
  expect(doc.querySelector('h1')?.textContent).toBe('Transactions');
  scenario('resume');
  expect(element('screen').textContent).toContain('Cabin');
  scenario('start');
  login('sam');
  element('create').click();
  expect(element('screen').textContent).toContain('premier compte');
});

it('offers creation only in Transactions and keeps the household on each focused heading', () => {
  login('alice');
  expect(doc.querySelector('h1')?.textContent).toBe('Vue d’ensemble');
  expectHouseholdDescription('Home');
  expect(doc.getElementById('add')).toBeNull();
  expect(element('openTransactions').textContent).toBe('Transactions');
  element('openTransactions').click();
  expect(doc.querySelector('h1')?.textContent).toBe('Transactions');
  expectHouseholdDescription('Home');
  expect(doc.querySelector('header #add')?.textContent).toBe(
    'Ajouter une transaction',
  );
  element('add').click();
  expect(doc.querySelector('h1')?.textContent).toBe('Ajouter une transaction');
  expectHouseholdDescription('Home');
  element('cancel').click();
  expect(doc.querySelector('h1')?.textContent).toBe('Transactions');
  expect(doc.getElementById('draft')).toBeNull();
  expectHouseholdDescription('Home');
});

it('removes the draft before another person selects a household', () => {
  startDraft();
  scenario('expired');
  expect(doc.getElementById('draft')).toBeNull();
  expect(element('login')).toHaveProperty('value', '');
  element('remember').click();
  login('bob');
  expect(element('screen').textContent).not.toContain('Home');
  element('garden').click();
  expect(element('screen').textContent).toContain('Garden');
  expectHouseholdDescription('Garden');
  expect(doc.getElementById('add')).toBeNull();
  element('openTransactions').click();
  expectHouseholdDescription('Garden');
  element('add').click();
  expect(element('draft')).toHaveProperty('value', '');
});

it('starts with an empty draft even for the same person', () => {
  startDraft();
  scenario('expired');
  login('alice');
  element('openTransactions').click();
  element('add').click();
  expect(element('draft')).toHaveProperty('value', '');
});

it('returns to the overview after reauthentication even in the same household', () => {
  scenario('return');
  expect(doc.querySelector('h1')?.textContent).toBe('Transactions');
  expectHouseholdDescription('Home');
  element('add').click();
  doc.querySelector<HTMLInputElement>('#draft')!.value = 'Private draft';
  scenario('expired');
  login('alice');
  expect(doc.querySelector('h1')?.textContent).toBe('Vue d’ensemble');
  expectHouseholdDescription('Home');
  expect(doc.getElementById('draft')).toBeNull();
});

it('discards a pending response when the session changes', () => {
  submit('alice', 'demo');
  expect(element('submit')).toHaveProperty('disabled', true);
  vi.advanceTimersToNextTimer();
  expect(element('screen').textContent).toContain('Chargement des foyers');
  scenario('changed');
  expect(element('screen').textContent).not.toContain('Home');
  expect(element('retry').textContent).toBe('Vérifier la session');
});

it('keeps form order when changing the preview size and theme', () => {
  scenario('origin');
  expect(element('error').hidden).toBe(false);
  element('theme').click();
  element('mobile').click();
  expect(doc.documentElement.dataset.theme).toBe('dark');
  expect(element('preview').classList.contains('narrow')).toBe(true);
  const controls = doc.querySelectorAll('form input, form button');
  expect(Array.from(controls, (control) => control.id)).toEqual([
    'login',
    'password',
    'remember',
    'submit',
  ]);
  element('theme').click();
  element('mobile').click();
});

it.each([
  ['changed', 'cabin'],
  ['lost', 'create'],
  ['sessionError', 'login'],
  ['loginError', 'login'],
  ['listError', 'garden'],
  ['logoutError', 'login'],
  ['logoutDenied', 'login'],
  ['pending', 'login'],
])('keeps the screen neutral until recovery from %s', (state, target) => {
  startDraft();
  scenario(state);
  expect(element('screen').textContent).not.toContain('Home');
  expect(doc.getElementById('draft')).toBeNull();
  expect(doc.getElementById('create')).toBeNull();
  element('retry').click();
  vi.runAllTimers();
  expect(element(target)).toBeTruthy();
});

it('restores menu focus and removes private content before logout ends', () => {
  startDraft();
  element('menu').click();
  expect(doc.activeElement).toBe(element('logout'));
  const escape = new page.KeyboardEvent('keydown', {
    key: 'Escape',
    bubbles: true,
  });
  element('logout').dispatchEvent(escape);
  expect(doc.activeElement).toBe(element('menu'));
  element('menu').click();
  element('logout').click();
  expect(element('screen').textContent).not.toContain('Home');
  expect(doc.getElementById('draft')).toBeNull();
  vi.runAllTimers();
  expect(element('login')).toHaveProperty('value', '');
  applyScenario('back');
  expect(element('screen').textContent.trim()).toBe(
    'Vérification de la session…',
  );
  expect(doc.getElementById('draft')).toBeNull();
  expect(doc.getElementById('login')).toBeNull();
  vi.advanceTimersToNextTimer();
  expect(doc.activeElement).toBe(doc.querySelector('h1'));
  expect(element('login')).toHaveProperty('value', '');
  expect(element('password')).toHaveProperty('value', '');
  expect(element('remember')).toHaveProperty('checked', false);
  expect(element('screen').textContent).not.toContain('Home');
  expect(doc.getElementById('draft')).toBeNull();
});

it('waits for explicit confirmation when a session survives a failed logout and reload', () => {
  startDraft();
  scenario('logoutError');
  applyScenario('pending');
  expect(element('screen').textContent.trim()).toBe(
    'Vérification de la session…',
  );
  vi.advanceTimersToNextTimer();
  expect(doc.activeElement).toBe(doc.querySelector('h1'));
  expect(doc.querySelector('h1')?.textContent).toBe(
    'Une session est encore active',
  );
  expect(element('retry').textContent).toBe('Fermer la session actuelle');
  vi.runAllTimers();
  expect(element('screen').textContent).not.toContain('Home');
  expect(doc.getElementById('login')).toBeNull();
  element('retry').click();
  expect(element('screen').textContent.trim()).toBe('Déconnexion…');
  vi.runAllTimers();
  expect(element('notice').textContent).toBe(
    'Vous êtes déconnecté de cet appareil.',
  );
  expect(element('login')).toHaveProperty('value', '');
});
