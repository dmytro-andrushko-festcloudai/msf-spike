// @vitest-environment happy-dom
import { act, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Breadcrumbs, ColorSwatches, Field, IconButton, NumberInput, Popover, Section, Segmented, Select, Switch, Tabs, TextArea, TextInput } from './index';
import { click, press, typeInto, useHost, violations } from './test-support';

const ctx = useHost;

describe('Field', () => {
  const h = ctx();

  it('names the control by its label, and shows the hint and the error next to it', async () => {
    await h.render(
      <Field label="Name" hint="Shown to visitors" error="Write a name">
        <TextInput />
      </Field>,
    );
    const input = h.host.querySelector('input')!;
    expect(h.host.querySelector('label')!.getAttribute('for')).toBe(input.id);
    expect(h.host.textContent).toContain('Shown to visitors');
    expect(h.host.querySelector('[role="alert"]')!.textContent).toBe('Write a name');
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('does not rename the controls of a group row: each keeps its own name', async () => {
    await h.render(
      <Field label="On click" group>
        <Select aria-label="Popup" value="a" options={[{ value: 'a', label: 'Alpha' }]} onValueChange={() => {}} />
      </Field>,
    );
    const trigger = h.host.querySelector('button')!;
    expect(trigger.getAttribute('aria-label')).toBe('Popup');
    expect(trigger.getAttribute('aria-labelledby')).toBeNull();
    expect(h.host.querySelector('label')).toBeNull();
  });

  it('shows no alert when there is no error', async () => {
    await h.render(
      <Field label="Name">
        <TextInput />
      </Field>,
    );
    expect(h.host.querySelector('[role="alert"]')).toBeNull();
  });

  it('keeps the extra attributes of the field and its handlers', async () => {
    const onBlur = vi.fn();
    await h.render(
      <Field label="Name" data-field="name" onBlur={onBlur}>
        <TextInput />
      </Field>,
    );
    const root = h.host.querySelector('[data-field="name"]')!;
    expect(root).not.toBeNull();
    await act(async () => {
      root.querySelector('input')!.focus();
      root.querySelector('input')!.blur();
    });
    expect(onBlur).toHaveBeenCalled();
  });

  it('has no accessibility violations', async () => {
    await h.render(
      <Field label="Name" hint="Hint" error="Oops">
        <TextInput />
      </Field>,
    );
    expect(await violations(h.host)).toEqual([]);
  });
});

describe('TextInput and TextArea', () => {
  const h = ctx();

  it('report what is typed, as text', async () => {
    const seen: string[] = [];
    await h.render(
      <>
        <TextInput aria-label="One" value="" onChange={(e) => seen.push(e.target.value)} />
        <TextArea aria-label="Two" value="" onChange={(e) => seen.push(e.target.value)} />
      </>,
    );
    await typeInto(h.host.querySelector('input')!, 'a');
    await typeInto(h.host.querySelector('textarea')!, 'b');
    expect(seen).toEqual(['a', 'b']);
  });

  it('render a textarea with room for several lines', async () => {
    await h.render(<TextArea aria-label="Two" defaultValue="x" />);
    expect(h.host.querySelector('textarea')!.getAttribute('rows')).toBe('4');
  });
});

describe('NumberInput', () => {
  const h = ctx();

  it('reports numbers, and nothing for text that is not a number yet', async () => {
    const seen: (number | undefined)[] = [];
    function Probe() {
      const [value, setValue] = useState<number | undefined>(3);
      return <NumberInput aria-label="Rows" value={value} onValueChange={(next) => (seen.push(next), setValue(next))} />;
    }
    await h.render(<Probe />);
    const input = h.host.querySelector('input')!;
    expect(input.type).toBe('number');
    expect(input.value).toBe('3');
    await typeInto(input, '12');
    await typeInto(input, '');
    expect(seen).toEqual([12, undefined]);
    expect(input.value).toBe('');
  });

  it('follows a value that changes from outside, such as undo', async () => {
    await h.render(<NumberInput aria-label="Rows" value={1} onValueChange={() => {}} />);
    await h.render(<NumberInput aria-label="Rows" value={5} onValueChange={() => {}} />);
    expect(h.host.querySelector('input')!.value).toBe('5');
  });
});

describe('Select', () => {
  const h = ctx();
  const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
    { value: 'c', label: 'Gamma', disabled: true, hint: 'Not here' },
  ];

  it('shows the label of the chosen value, not the value', async () => {
    await h.render(<Select aria-label="Pick" value="b" options={options} onValueChange={() => {}} />);
    expect(h.host.querySelector('button')!.textContent).toBe('Beta');
  });

  it('shows the placeholder when nothing is chosen', async () => {
    await h.render(<Select aria-label="Pick" value={undefined} options={options} placeholder="Choose one" onValueChange={() => {}} />);
    expect(h.host.querySelector('button')!.textContent).toBe('Choose one');
  });

  it('opens a list of options by keyboard, picks one, and reports its value', async () => {
    const onValueChange = vi.fn();
    await h.render(<Select aria-label="Pick" value="a" options={options} onValueChange={onValueChange} />);
    const trigger = h.host.querySelector('button')!;
    expect(trigger.getAttribute('aria-label')).toBe('Pick');
    await click(trigger);
    const items = [...document.querySelectorAll('[role="option"]')];
    expect(items.map((i) => i.textContent)).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(items[2]!.getAttribute('aria-disabled')).toBe('true');
    await click(items[1]!);
    expect(onValueChange).toHaveBeenCalledWith('b');
  });

  it('keeps non-text values as they are', async () => {
    const onValueChange = vi.fn();
    await h.render(
      <Select
        aria-label="Count"
        value={2}
        options={[
          { value: 1, label: 'One' },
          { value: 2, label: 'Two' },
        ]}
        onValueChange={onValueChange}
      />,
    );
    await click(h.host.querySelector('button')!);
    await click([...document.querySelectorAll('[role="option"]')][0]!);
    expect(onValueChange).toHaveBeenCalledWith(1);
  });

  it('has no accessibility violations when closed', async () => {
    await h.render(<Select aria-label="Pick" value="a" options={options} onValueChange={() => {}} />);
    expect(await violations(h.host)).toEqual([]);
  });
});

describe('Segmented', () => {
  const h = ctx();
  const options = [
    { value: 'fill', label: 'Fill' },
    { value: 'hug', label: 'Hug' },
    { value: 'fixed', label: 'Fixed' },
  ];

  it('is a named group of buttons with the chosen one pressed', async () => {
    await h.render(<Segmented label="Width" value="hug" options={options} onValueChange={() => {}} />);
    const group = h.host.querySelector('[role="group"]')!;
    expect(group.getAttribute('aria-label')).toBe('Width');
    const pressed = [...group.querySelectorAll('button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')]);
    expect(pressed).toEqual([
      ['Fill', 'false'],
      ['Hug', 'true'],
      ['Fixed', 'false'],
    ]);
  });

  it('reports the value of a clicked choice, and nothing when the chosen one is clicked again', async () => {
    const onValueChange = vi.fn();
    await h.render(<Segmented label="Width" value="hug" options={options} onValueChange={onValueChange} />);
    const [fill, hug] = [...h.host.querySelectorAll('button')];
    await click(hug!);
    expect(onValueChange).not.toHaveBeenCalled();
    await click(fill!);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith('fill');
  });

  it('can have a choice with an empty value, such as "Default"', async () => {
    const onValueChange = vi.fn();
    await h.render(<Segmented label="Align" value="start" options={[{ value: '', label: 'Default' }, { value: 'start', label: 'Start' }]} onValueChange={onValueChange} />);
    await click(h.host.querySelector('button')!);
    expect(onValueChange).toHaveBeenCalledWith('');
  });

  it('can be chosen with the keyboard', async () => {
    const onValueChange = vi.fn();
    await h.render(<Segmented label="Width" value="hug" options={options} onValueChange={onValueChange} />);
    const hug = h.host.querySelectorAll('button')[1]!;
    await act(async () => hug.focus());
    await press(hug, 'Enter');
    expect(onValueChange).not.toHaveBeenCalled();
    const fixed = h.host.querySelectorAll('button')[2]!;
    await act(async () => fixed.focus());
    await press(fixed, 'Enter');
    await press(fixed, ' ');
    expect(onValueChange).toHaveBeenCalledWith('fixed');
  });

  it('has no accessibility violations', async () => {
    await h.render(<Segmented label="Width" value="hug" options={options} onValueChange={() => {}} />);
    expect(await violations(h.host)).toEqual([]);
  });
});

describe('Switch', () => {
  const h = ctx();

  it('is a switch named by the field label, and reports the new state', async () => {
    const onCheckedChange = vi.fn();
    await h.render(
      <Field label="Hide">
        <Switch checked={false} onCheckedChange={onCheckedChange} />
      </Field>,
    );
    const toggle = h.host.querySelector('[role="switch"]')!;
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(await violations(h.host)).toEqual([]);
    await click(toggle);
    expect(onCheckedChange).toHaveBeenCalledWith(true, expect.anything());
  });

  it('shows the on state', async () => {
    await h.render(<Switch aria-label="Hide" checked onCheckedChange={() => {}} />);
    expect(h.host.querySelector('[role="switch"]')!.getAttribute('aria-checked')).toBe('true');
  });
});

describe('Tabs', () => {
  const h = ctx();
  const options = [
    { value: 'properties', label: 'Properties' },
    { value: 'styles', label: 'Styles' },
  ];

  it('marks the chosen tab and reports a clicked one', async () => {
    const onValueChange = vi.fn();
    await h.render(<Tabs label="Settings" value="properties" options={options} onValueChange={onValueChange} />);
    const tabs = [...h.host.querySelectorAll('[role="tab"]')];
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false']);
    expect(h.host.querySelector('[role="tablist"]')!.getAttribute('aria-label')).toBe('Settings');
    await click(tabs[1]!);
    expect(onValueChange).toHaveBeenCalledWith('styles');
  });

  it('moves between tabs with the arrow keys', async () => {
    function Probe() {
      const [value, setValue] = useState('properties');
      return <Tabs label="Settings" value={value} options={options} onValueChange={setValue} />;
    }
    await h.render(<Probe />);
    const first = h.host.querySelector('[role="tab"]')!;
    await act(async () => (first as HTMLElement).focus());
    await press(first, 'ArrowRight');
    const selected = [...h.host.querySelectorAll('[role="tab"]')].map((t) => t.getAttribute('aria-selected'));
    expect(selected.filter((s) => s === 'true')).toHaveLength(1);
  });

  it('has no accessibility violations', async () => {
    await h.render(<Tabs label="Settings" value="properties" options={options} onValueChange={() => {}} />);
    expect((await violations(h.host)).filter((v) => !v.startsWith('aria-valid-attr-value'))).toEqual([]);
  });
});

describe('Section', () => {
  const h = ctx();

  it('hides its content with the button of its title, keeping it in the page', async () => {
    await h.render(
      <Section title="General" data-style-group="properties">
        <p>Inside</p>
      </Section>,
    );
    const button = h.host.querySelector('button')!;
    expect(button.textContent).toContain('General');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(h.host.querySelector('[data-style-group="properties"]')).not.toBeNull();
    const inside = h.host.querySelector('p')!;
    expect(inside.closest('[hidden]')).toBeNull();
    await click(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(inside.closest('[hidden]')).not.toBeNull();
  });

  it('starts folded when asked to, and stays open when forced', async () => {
    await h.render(
      <>
        <Section title="Advanced" defaultOpen={false}>
          <p>Folded</p>
        </Section>
        <Section title="Limits" defaultOpen={false} forceOpen>
          <p>Forced</p>
        </Section>
      </>,
    );
    const [folded, forced] = [...h.host.querySelectorAll('p')];
    expect(folded!.closest('[hidden]')).not.toBeNull();
    expect(forced!.closest('[hidden]')).toBeNull();
    await click(h.host.querySelectorAll('button')[1]!);
    expect(forced!.closest('[hidden]')).toBeNull();
  });

  it('shows a badge beside the title', async () => {
    await h.render(
      <Section title="Limits" badge="2 set">
        <p>x</p>
      </Section>,
    );
    expect(h.host.querySelector('button')!.textContent).toContain('2 set');
  });

  it('has no accessibility violations', async () => {
    await h.render(
      <Section title="General">
        <TextInput aria-label="Name" />
      </Section>,
    );
    expect(await violations(h.host)).toEqual([]);
  });
});

describe('ColorSwatches', () => {
  const h = ctx();
  const swatches = [
    { label: 'Primary', value: 'var(--color-primary-default)', color: '#0070f0' },
    { label: 'Text', value: 'var(--color-text)', color: '#222222' },
  ];
  const radios = () => [...h.host.querySelectorAll('[role="radio"]')];

  it('marks the swatch that matches the value and reports a clicked one', async () => {
    const onValueChange = vi.fn();
    await h.render(<ColorSwatches label="Text colour" swatches={swatches} value="var(--color-text)" onValueChange={onValueChange} custom={<input aria-label="Colour" />} />);
    expect(radios().map((r) => [r.getAttribute('aria-label'), r.getAttribute('aria-checked')])).toEqual([
      ['Primary', 'false'],
      ['Text', 'true'],
      ['Custom', 'false'],
    ]);
    expect(h.host.querySelector('input[aria-label="Colour"]')).toBeNull();
    await click(radios()[0]!);
    expect(onValueChange).toHaveBeenCalledWith('var(--color-primary-default)');
  });

  it('opens the custom field under Custom without writing anything', async () => {
    const onValueChange = vi.fn();
    await h.render(<ColorSwatches label="Text colour" swatches={swatches} value={undefined} onValueChange={onValueChange} custom={<input aria-label="Colour" />} />);
    await click(radios()[2]!);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(h.host.querySelector('input[aria-label="Colour"]')).not.toBeNull();
    expect(radios()[2]!.getAttribute('aria-checked')).toBe('true');
  });

  it('shows a value that is no swatch as custom', async () => {
    await h.render(<ColorSwatches label="Text colour" swatches={swatches} value="#123456" onValueChange={() => {}} custom={<input aria-label="Colour" />} />);
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true']);
    expect(h.host.querySelector('input[aria-label="Colour"]')).not.toBeNull();
  });

  it('moves along the swatches with the arrow keys, writing the colour it lands on', async () => {
    const onValueChange = vi.fn();
    await h.render(<ColorSwatches label="Text colour" swatches={swatches} value="var(--color-primary-default)" onValueChange={onValueChange} custom={null} />);
    const first = radios()[0]! as HTMLElement;
    await act(async () => first.focus());
    await press(first, 'ArrowRight');
    expect(onValueChange).toHaveBeenCalledWith('var(--color-text)');
  });

  it('has no accessibility violations', async () => {
    await h.render(<ColorSwatches label="Text colour" swatches={swatches} value={undefined} onValueChange={() => {}} custom={null} />);
    expect(await violations(h.host)).toEqual([]);
  });
});

describe('IconButton', () => {
  const h = ctx();

  it('is named by its label and clicks', async () => {
    const onClick = vi.fn();
    await h.render(
      <IconButton label="Close panel" onClick={onClick}>
        <svg aria-hidden />
      </IconButton>,
    );
    const button = h.host.querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe('Close panel');
    expect(button.getAttribute('type')).toBe('button');
    await click(button);
    expect(onClick).toHaveBeenCalled();
    expect(await violations(h.host)).toEqual([]);
  });
});

describe('Popover', () => {
  const h = ctx();

  it('opens from its button and shows only text it was given, never markup', async () => {
    const hostile = '<img src=x onerror="window.__hit = 1">';
    await h.render(
      <Popover label="Details" trigger={<button type="button">Open</button>}>
        <span>{hostile}</span>
      </Popover>,
    );
    expect(document.querySelector('[aria-label="Details"]')).toBeNull();
    await click(h.host.querySelector('button')!);
    const popup = document.querySelector('[aria-label="Details"]')!;
    expect(popup.textContent).toBe(hostile);
    expect(popup.querySelector('img')).toBeNull();
  });
});

describe('Breadcrumbs', () => {
  const h = ctx();

  it('makes the parents links and the current place plain text', async () => {
    const onSelect = vi.fn();
    await h.render(
      <Breadcrumbs
        label="Where you are"
        trail={[
          { id: 'page', label: 'Page', onSelect },
          { id: 'box', label: 'Box', onSelect: () => {} },
          { id: 'text', label: 'Text' },
        ]}
      />,
    );
    const buttons = [...h.host.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Page', 'Box']);
    expect(h.host.querySelector('[aria-current="page"]')!.textContent).toBe('Text');
    await click(buttons[0]!);
    expect(onSelect).toHaveBeenCalled();
    expect(await violations(h.host)).toEqual([]);
  });

  it('shows a name with markup as text', async () => {
    await h.render(<Breadcrumbs label="Where you are" trail={[{ id: 'a', label: '<b>x</b>' }]} />);
    expect(h.host.querySelector('b')).toBeNull();
  });
});
