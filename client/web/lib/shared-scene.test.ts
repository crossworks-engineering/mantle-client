import { describe, expect, it } from 'vitest';
import { sharedScene } from './shared-scene';

const box = { url: 'https://site.example.com/' };

describe('a shared drawing', () => {
  it('keeps plain shapes only: another box never runs its HTML here', () => {
    const { scene } = sharedScene(
      {
        scene: {
          elements: [
            { type: 'rectangle' },
            { type: 'iframe', customData: { generationData: { html: '<script></script>' } } },
            { type: 'embeddable', link: 'https://else.example.com' },
            { type: 'magicframe' },
            null,
          ],
        },
      },
      box,
    );
    expect(scene!.elements).toEqual([{ type: 'rectangle', link: null }]);
  });

  it('sends its links to its own box or the web, and nowhere else', () => {
    const links = ['/pages/1', 'https://e.com/a', '//e.com', 'javascript:alert(1)', 4];
    const elements = links.map((link) => ({ type: 'text', link }));
    const { scene } = sharedScene({ scene: { elements } }, box);
    expect(scene!.elements!.map((e) => (e as { link: unknown }).link)).toEqual([
      'https://site.example.com/pages/1',
      'https://e.com/a',
      null,
      null,
      null,
    ]);
  });

  it('loads only the pictures it shows', () => {
    const out = sharedScene(
      { scene: { elements: [{ type: 'image', fileId: 'a' }] }, fileRefs: { a: '1', b: '2' } },
      box,
    );
    expect(out.fileRefs).toEqual({ a: '1' });
    expect(sharedScene({ scene: null }, box)).toEqual({ scene: { elements: [] }, fileRefs: {} });
  });
});
