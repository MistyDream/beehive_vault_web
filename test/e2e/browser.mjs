import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { launch } from './environment.mjs';

// Chrome's debugging pipe exchanges NUL-terminated JSON on descriptors 3 and 4.
// The journey sends one command at a time. Ignore unrelated browser events.
function protocol(child, signal) {
  const [, , , input, output] = child.stdio;
  let sequence = 0;
  let buffer = '';
  let pending;
  const disconnect = () => pending?.reject(new Error('Chrome disconnected'));
  input.on('error', disconnect);
  output.on('error', disconnect);
  output.on('end', disconnect);
  output.setEncoding('utf8');
  output.on('data', (chunk) => {
    const messages = (buffer + chunk).split('\0');
    buffer = messages.pop();
    for (const message of messages) {
      const { id, result, error } = JSON.parse(message);
      if (!pending || id !== pending.id) continue;
      if (error) pending.reject(new Error(error.message));
      else pending.resolve(result);
    }
  });

  return async (method, params, sessionId) => {
    signal.throwIfAborted();
    const id = ++sequence;
    const message = JSON.stringify({ id, method, params, sessionId });
    const timer = setTimeout(() => {
      pending.reject(new Error('Chrome timeout on ' + method));
    }, 10000);
    try {
      return await new Promise((resolve, reject) => {
        pending = { id, resolve, reject };
        input.write(message + '\0');
      });
    } finally {
      clearTimeout(timer);
      pending = undefined;
    }
  };
}

// Runs in the page. A link's destination is checked only after pressing Enter.
export function focusReportLink(section, category) {
  let link;
  if (category) {
    const groups = document.querySelectorAll('.report-content section');
    const group = [...groups].find(
      (item) => item.querySelector('h2')?.textContent.trim() === section,
    );
    if (!group) return false;
    link = [...group.querySelectorAll('a.report-row')].find((row) => {
      const label = row.querySelector('strong').cloneNode(true);
      label.querySelector('.sr-only')?.remove();
      return label.textContent.trim() === category;
    });
  } else {
    link = [...document.querySelectorAll('a.report-metric')].find(
      (item) => item.querySelector('span')?.textContent.trim() === section,
    );
  }
  if (!link) return false;
  link.scrollIntoView({ block: 'center' });
  link.focus();
  return document.activeElement === link;
}

export async function browser(profile, defer, origin, viewport, signal) {
  const chrome =
    process.env.CHROME_BIN ??
    (process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : 'chromium');
  const child = await launch(
    defer,
    chrome,
    [
      '--headless',
      '--no-first-run',
      '--no-default-browser-check',
      '--user-data-dir=' + profile,
      '--remote-debugging-pipe',
    ],
    { stdio: ['ignore', 'ignore', 'inherit', 'pipe', 'pipe'] },
  );
  const send = protocol(child, signal);
  const { targetId } = await send('Target.createTarget', {
    url: 'about:blank',
  });
  const { sessionId } = await send('Target.attachToTarget', {
    targetId,
    flatten: true,
  });
  const command = (method, params) => send(method, params, sessionId);
  await command('Emulation.setDeviceMetricsOverride', {
    ...viewport,
    deviceScaleFactor: 1,
  });
  await command('Page.bringToFront');

  async function evaluate(fn, ...args) {
    const { result, exceptionDetails } = await command('Runtime.evaluate', {
      expression: `(${fn})(...${JSON.stringify(args)})`,
      returnByValue: true,
    });
    if (exceptionDetails) {
      const { exception, text } = exceptionDetails;
      assert.fail(exception?.description ?? text);
    }
    return result.value;
  }

  async function waitFor(selector, expected) {
    const deadline = Date.now() + 10000;
    let values = [];
    while (Date.now() < deadline) {
      values = await evaluate(
        (css) =>
          [...document.querySelectorAll(css)]
            .filter(
              (el) =>
                el.checkVisibility({
                  opacityProperty: true,
                  visibilityProperty: true,
                }) && !el.matches(':disabled'),
            )
            .map((el) => el.innerText.trim()),
        selector,
      );
      // Detail headings render a placeholder before the request completes.
      if (values.length && (!expected || isDeepStrictEqual(values, expected))) {
        return values;
      }
      await delay(50);
    }
    if (expected) assert.deepEqual(values, expected, selector);
    const state = await evaluate(
      () => location.href + '\n' + document.body.innerText,
    );
    assert.fail(`Missing ${selector}\n${state}`);
  }

  async function key(key, code, windowsVirtualKeyCode, text = '') {
    const event = { key, code, windowsVirtualKeyCode };
    await command('Input.dispatchKeyEvent', {
      ...event,
      type: text ? 'keyDown' : 'rawKeyDown',
      text,
    });
    await command('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
  }

  async function focus(selector) {
    await waitFor(selector);
    const focused = await evaluate((css) => {
      const element = document.querySelector(css);
      element.scrollIntoView({ block: 'center' });
      element.focus();
      return document.activeElement === element;
    }, selector);
    assert.ok(focused, 'Cannot focus ' + selector);
  }

  async function activate(selector) {
    await focus(selector);
    await key('Enter', 'Enter', 13, '\r');
  }

  const nav = viewport.mobile ? '.bh-mobile-navigation' : '.bh-desktop-sidebar';
  return {
    activate,
    async activateReportLink(section, category, amount) {
      await waitFor('.report-content');
      const focused = await evaluate(focusReportLink, section, category);
      assert.ok(focused, 'Cannot focus ' + [section, category].join(' '));
      await waitFor('.report-content a:focus .bh-currency-display', [amount]);
      await key('Enter', 'Enter', 13, '\r');
    },
    navigate: (path) => activate(`${nav} a[href="/en${path}"]`),
    waitFor,
    tab: () => key('Tab', 'Tab', 9),
    submit: () => activate('form button[type="submit"]'),
    url: () => evaluate(() => location.href),
    async open(path) {
      const url = origin + '/en' + path;
      const { errorText } = await command('Page.navigate', { url });
      if (errorText) throw new Error(errorText);
      await waitFor('#__nuxt main');
      assert.equal(await evaluate(() => innerWidth), viewport.width);
    },
    async expectText(selector, expected) {
      return waitFor(selector, Array.isArray(expected) ? expected : [expected]);
    },
    async chooseRadio(name, value) {
      const selector = `input[name="${name}"][value="${value}"]`;
      await focus(selector);
      await key(' ', 'Space', 32, ' ');
      await waitFor(selector + ':checked');
    },
    async fill(selector, value) {
      await focus(selector);
      return evaluate((input) => {
        const field = document.activeElement;
        if (field instanceof HTMLSelectElement) {
          const option = [...field.options].find(
            (item) =>
              item.value === input || item.text.split(' · ')[0] === input,
          );
          if (!option || option.disabled) {
            throw new Error('Missing option ' + input);
          }
          field.value = option.value;
        } else {
          field.value = input;
        }
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
        return field.value;
      }, value);
    },
    async upload(selector, file) {
      await waitFor(selector);
      const { root } = await command('DOM.getDocument');
      const { nodeId } = await command('DOM.querySelector', {
        nodeId: root.nodeId,
        selector,
      });
      await command('DOM.setFileInputFiles', { nodeId, files: [file] });
    },
  };
}
