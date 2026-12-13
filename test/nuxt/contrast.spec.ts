import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sheet = new CSSStyleSheet();
sheet.replaceSync(readFileSync('src/assets/css/main.css', 'utf8'));

function linear(channel: number) {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance([red, green, blue]: number[]) {
  return (
    0.2126 * linear(red!) + 0.7152 * linear(green!) + 0.0722 * linear(blue!)
  );
}

describe.each([':root', '.dark'])('theme contrast in %s', (selector) => {
  const rule = Array.from(sheet.cssRules).find(
    (item): item is CSSStyleRule =>
      item instanceof CSSStyleRule && item.selectorText === selector,
  )!;

  function color(name: string) {
    const value = rule.style.getPropertyValue(`--color-${name}`);
    const channels = value.trim().split(' ').map(Number);
    expect(channels, name).toHaveLength(3);
    return channels;
  }

  function check(
    foreground: string,
    background: string,
    minimum = 4.5,
    tint?: string,
    opacity = 0,
  ) {
    const base = color(background);
    const surface = tint
      ? color(tint).map((c, i) => c * opacity + base[i]! * (1 - opacity))
      : base;
    const a = luminance(color(foreground));
    const b = luminance(surface);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const pair = [foreground, background, tint].filter(Boolean).join(' / ');
    expect.soft(ratio, pair).toBeGreaterThanOrEqual(minimum);
  }

  it('keeps body text, signed amounts, links and field boundaries legible', () => {
    for (const background of ['bg-primary', 'bg-card', 'bg-elevated']) {
      for (const text of [
        'text-primary',
        'text-secondary',
        'text-muted',
        'accent-primary-strong',
        'accent-secondary-strong',
        'status-success',
        'status-error',
      ]) {
        check(text, background);
      }
    }
    check('accent-primary-strong', 'bg-elevated-strong', 3);
    check('text-muted', 'bg-elevated-strong', 3);
    check('accent-primary', 'sidebar-selected');
    check('sidebar-muted', 'sidebar-bg');
    check('text-on-accent-primary', 'accent-primary');
    check('text-on-danger', 'status-error');
    check('text-on-danger', 'bg-card', 4.5, 'status-error', 0.9);
  });

  it('includes tinted errors, CSV badges and the selected history row', () => {
    for (const status of ['status-error', 'status-success']) {
      check(`${status}-strong`, 'bg-card', 4.5, status, 0.1);
    }
    check('text-secondary', 'bg-card', 4.5, 'accent-primary', 0.2);
  });
});
