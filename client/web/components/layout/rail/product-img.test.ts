import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { productArt, readProductMarks } from '@/lib/brand';

/** The settings pack's product marks: read off the public appearance, and
 *  shown in place of the edition's own at every place a mark stands. */
const env = vi.hoisted(() => ({ appearance: null as unknown, hydrated: true }));
vi.mock('@mantle/web-ui/runtime-env', () => ({
  runtimeAppearance: () => env.appearance,
  serverUrl: (p: string) => `https://brain.example.invalid${p}`,
}));
vi.mock('@/lib/use-hydrated', () => ({ useHydrated: () => env.hydrated }));

const { MantleBadge, MantleLogo } = await import('./mantle-mark');
const { UpdateNoticeBody } = await import('../../update-notice/update-notice-body');

const ALL = { light: 'p00000001', dark: 'p00000002', square: 'p00000003', icon: 'p00000004' };
const render = (el: React.ReactElement) => renderToStaticMarkup(el).replaceAll('&amp;', '&');
const url = (mark: string, v: string) =>
  `src="https://brain.example.invalid/api/appearance/logo?variant=product-${mark}&v=${v}"`;

afterEach(() => {
  env.appearance = null;
  env.hydrated = true;
});

describe('readProductMarks', () => {
  it('takes known marks with a pack version, and nothing else', () => {
    const read = (productMarks: unknown) => readProductMarks({ productMarks } as never);
    expect(read({ ...ALL, banner: 'p00000009' })).toEqual(ALL);
    expect(read({ light: '../../x', dark: 7, icon: 'abcd1234' })).toEqual({});
    for (const odd of [null, undefined, 'x', []]) expect(read(odd)).toEqual({});
    expect(readProductMarks(null)).toEqual({});
  });
});

describe('productArt', () => {
  it('shows the one of a pair in both modes, and the square one for a missing icon', () => {
    const light = productArt({ light: 'p00000001' }, 'wordmark')!;
    expect(light.dark).toBe(light.light);
    expect(productArt({ square: 'p00000003' }, 'icon')!.light).toContain('product-square');
    expect(productArt({ icon: 'p00000004' }, 'wordmark')).toBeNull();
  });
});

describe('the marks on screen', () => {
  it("are the edition's with no pack, and before hydration", () => {
    const badge = () => render(createElement(MantleBadge));
    expect(badge()).toContain('/brand/mantleos-icon.svg');
    env.appearance = { productMarks: ALL };
    env.hydrated = false;
    expect(badge()).toContain('/brand/mantleos-icon.svg');
  });

  it("are the pack's everywhere when it brings them", () => {
    env.appearance = { productMarks: ALL, productName: 'Sample OS' };
    const logo = render(createElement(MantleLogo));
    expect(logo).toContain(url('light', ALL.light));
    expect(logo).toContain(url('dark', ALL.dark));
    expect(logo).toContain('alt="Sample OS"');
    const badge = render(createElement(MantleBadge));
    expect(badge).toContain(url('icon', ALL.icon));
    expect(badge.match(/<img/g)).toHaveLength(1);
    const notice = render(createElement(UpdateNoticeBody, { phase: 'down' }));
    expect(notice).toContain(url('square', ALL.square));
    for (const html of [logo, badge, notice]) expect(html).not.toContain('mantleos');
  });
});
