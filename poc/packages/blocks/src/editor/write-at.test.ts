import { describe, expect, it } from 'vitest';
import { isAdaptiveKey, overridesAt, readAt, writeAt } from './write-at';
import { DEVICES, DEVICE_WIDTHS, VIEWPORTS, deviceOfWidth } from './device';

type P = Record<string, unknown>;

describe('writeAt', () => {
  it('writes to the root for desktop and keeps every other key', () => {
    const props: P = { id: 'a', padding: '4px', adaptive: { mobile: { padding: '2px' } } };
    expect(writeAt(props, 'desktop', 'gap', '8px')).toEqual({ id: 'a', padding: '4px', gap: '8px', adaptive: { mobile: { padding: '2px' } } });
  });

  it('writes an adaptive key under adaptive.<device> for tablet and mobile and leaves the root alone', () => {
    const props: P = { id: 'a', padding: '4px' };
    expect(writeAt(props, 'tablet', 'padding', '8px')).toEqual({ id: 'a', padding: '4px', adaptive: { tablet: { padding: '8px' } } });
    expect(writeAt(props, 'mobile', 'direction', 'row')).toEqual({ id: 'a', padding: '4px', adaptive: { mobile: { direction: 'row' } } });
  });

  it('keeps the other device and the other keys of the same device', () => {
    const props: P = { id: 'a', adaptive: { tablet: { gap: '4px' }, mobile: { padding: '1px' } } };
    expect(writeAt(props, 'mobile', 'gap', '2px')).toEqual({
      id: 'a',
      adaptive: { tablet: { gap: '4px' }, mobile: { padding: '1px', gap: '2px' } },
    });
  });

  it('removes the key when the value equals what the device inherits', () => {
    const props: P = { id: 'a', padding: '4px', adaptive: { tablet: { padding: '8px', gap: '2px' } } };
    expect(writeAt(props, 'tablet', 'padding', '4px')).toEqual({ id: 'a', padding: '4px', adaptive: { tablet: { gap: '2px' } } });
    expect(writeAt(props, 'mobile', 'padding', '8px')).toEqual(props);
  });

  it('inherits mobile from tablet, then from desktop', () => {
    const props: P = { id: 'a', padding: '4px', adaptive: { tablet: { padding: '8px' } } };
    // 4px is the desktop value, but mobile inherits the tablet 8px, so 4px must be written.
    expect(writeAt(props, 'mobile', 'padding', '4px')).toEqual({ id: 'a', padding: '4px', adaptive: { tablet: { padding: '8px' }, mobile: { padding: '4px' } } });
  });

  it.each([undefined, null, ''])('removes the key for the empty value %j', (empty) => {
    expect(writeAt({ id: 'a', gap: '4px' }, 'desktop', 'gap', empty)).toEqual({ id: 'a' });
    expect(writeAt({ id: 'a', adaptive: { tablet: { gap: '4px' } } }, 'tablet', 'gap', empty)).toEqual({ id: 'a' });
  });

  it('drops an emptied device, then an emptied adaptive object, and keeps the other device', () => {
    const both: P = { id: 'a', adaptive: { tablet: { gap: '4px' }, mobile: { gap: '2px' } } };
    expect(writeAt(both, 'mobile', 'gap', undefined)).toEqual({ id: 'a', adaptive: { tablet: { gap: '4px' } } });
    expect(writeAt({ id: 'a', adaptive: { mobile: { gap: '2px' } } }, 'mobile', 'gap', undefined)).toEqual({ id: 'a' });
    expect(Object.hasOwn(writeAt({ id: 'a', adaptive: { mobile: { gap: '2px' } } }, 'mobile', 'gap', undefined), 'adaptive')).toBe(false);
  });

  it.each(['bgColor', 'borderColor', 'borderRadius', 'customCss', 'color', 'text'])('never writes the non-adaptive %s under adaptive', (key) => {
    for (const device of ['tablet', 'mobile'] as const) {
      const next = writeAt({ id: 'a' }, device, key, 'x');
      expect(next).toEqual({ id: 'a', [key]: 'x' });
      expect(Object.hasOwn(next, 'adaptive')).toBe(false);
    }
    expect(writeAt({ id: 'a', [key]: 'x' }, 'mobile', key, '')).toEqual({ id: 'a' });
  });

  it('does not mutate its input', () => {
    const props: P = { id: 'a', adaptive: { tablet: { gap: '4px' } } };
    const copy = structuredClone(props);
    writeAt(props, 'tablet', 'gap', '9px');
    writeAt(props, 'mobile', 'gap', '1px');
    writeAt(props, 'desktop', 'gap', '3px');
    expect(props).toEqual(copy);
  });

  it('treats booleans as values (false is not empty)', () => {
    expect(writeAt({ id: 'a' }, 'mobile', 'hidden', false)).toEqual({ id: 'a', adaptive: { mobile: { hidden: false } } });
    expect(writeAt({ id: 'a', hidden: true }, 'mobile', 'hidden', true)).toEqual({ id: 'a', hidden: true });
  });
});

describe('readAt', () => {
  const props: P = { id: 'a', padding: '4px', gap: '2px', bgColor: '#fff', adaptive: { tablet: { padding: '8px' }, mobile: { gap: '1px' } } };

  it('reads tablet or else desktop, and mobile, tablet, desktop', () => {
    expect(readAt(props, 'desktop', 'padding')).toBe('4px');
    expect(readAt(props, 'tablet', 'padding')).toBe('8px');
    expect(readAt(props, 'tablet', 'gap')).toBe('2px');
    expect(readAt(props, 'mobile', 'padding')).toBe('8px');
    expect(readAt(props, 'mobile', 'gap')).toBe('1px');
  });

  it('reads non-adaptive keys from the root at any device', () => {
    for (const device of DEVICES) expect(readAt(props, device, 'bgColor')).toBe('#fff');
    expect(readAt({ id: 'a', adaptive: { tablet: { bgColor: '#000' } } }, 'tablet', 'bgColor')).toBeUndefined();
  });

  it('stores nothing: reading does not change the props', () => {
    const copy = structuredClone(props);
    readAt(props, 'mobile', 'padding');
    expect(props).toEqual(copy);
  });

  it('tolerates a malformed adaptive value', () => {
    expect(readAt({ id: 'a', gap: '1px', adaptive: 'x' }, 'mobile', 'gap')).toBe('1px');
    expect(readAt({ id: 'a', gap: '1px', adaptive: { mobile: null } }, 'mobile', 'gap')).toBe('1px');
  });
});

describe('overridesAt', () => {
  it('tells whether the device has its own value', () => {
    const props: P = { id: 'a', adaptive: { tablet: { padding: '8px' } } };
    expect(overridesAt(props, 'tablet', 'padding')).toBe(true);
    expect(overridesAt(props, 'mobile', 'padding')).toBe(false);
    expect(overridesAt(props, 'desktop', 'padding')).toBe(false);
  });
});

describe('adaptive keys', () => {
  it('are the layout keys without customCss plus the own adaptive keys, and no visual key', () => {
    for (const key of ['widthMode', 'padding', 'margin', 'hidden', 'direction', 'gap', 'wrap', 'variant', 'align', 'size']) {
      expect(isAdaptiveKey(key)).toBe(true);
    }
    for (const key of ['customCss', 'bgColor', 'borderColor', 'borderRadius', 'color', 'text', 'id', 'adaptive', 'children']) {
      expect(isAdaptiveKey(key)).toBe(false);
    }
  });
});

describe('devices', () => {
  it('maps a canvas width to the device whose media queries it triggers', () => {
    expect(deviceOfWidth(1280)).toBe('desktop');
    expect(deviceOfWidth(1025)).toBe('desktop');
    expect(deviceOfWidth(1024)).toBe('tablet');
    expect(deviceOfWidth(768)).toBe('tablet');
    expect(deviceOfWidth(641)).toBe('tablet');
    expect(deviceOfWidth(640)).toBe('mobile');
    expect(deviceOfWidth(390)).toBe('mobile');
    expect(deviceOfWidth('100%')).toBe('desktop');
    expect(deviceOfWidth(undefined)).toBe('desktop');
  });

  it('offers one Puck viewport per device with the widths 1280, 768 and 390', () => {
    expect(VIEWPORTS.map((v) => v.width)).toEqual([1280, 768, 390]);
    expect(DEVICES.map((d) => DEVICE_WIDTHS[d])).toEqual([1280, 768, 390]);
    for (const device of DEVICES) expect(deviceOfWidth(DEVICE_WIDTHS[device])).toBe(device);
  });
});

describe('what the panel writes survives page validation and cleaning', () => {
  it('keeps adaptive.<device> values, and an emptied device never reaches the page', async () => {
    const { validatePage } = await import('@poc/block-schema');
    const base = { id: 'h', as: 'section', direction: 'column', padding: '96px 24px', children: [] };
    const edited = writeAt(writeAt(base, 'mobile', 'padding', '8px'), 'tablet', 'gap', '4px');
    const result = validatePage({ content: [{ type: 'HeroSection', props: edited }], root: { props: {} } });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const saved = result.data.content[0]!.props as Record<string, unknown>;
    expect(saved.adaptive).toEqual({ mobile: { padding: '8px' }, tablet: { gap: '4px' } });
    expect(saved.padding).toBe('96px 24px');

    const cleared = writeAt(edited, 'mobile', 'padding', '');
    const again = validatePage({ content: [{ type: 'HeroSection', props: cleared }], root: { props: {} } });
    expect(again.ok && (again.data.content[0]!.props as Record<string, unknown>).adaptive).toEqual({ tablet: { gap: '4px' } });
  });

  it('a non-adaptive key is refused under adaptive by the schema, so writeAt must never put it there', async () => {
    const { validatePage } = await import('@poc/block-schema');
    const bad = { id: 's', adaptive: { mobile: { bgColor: '#fff' } }, children: [] };
    expect(validatePage({ content: [{ type: 'Stack', props: bad }], root: { props: {} } }).ok).toBe(false);
    const good = writeAt({ id: 's', children: [] }, 'mobile', 'bgColor', '#fff');
    expect(validatePage({ content: [{ type: 'Stack', props: good }], root: { props: {} } }).ok).toBe(true);
  });
});
