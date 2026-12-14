import { describe, expect, it } from 'vitest';
import { ALLOWED_PROPERTIES, emitCustomCss, parseCustomCss, type CssRule } from './custom-css';
import { MAX_CUSTOM_CSS } from './layout';

const P = '.b-x.b-x.b-x.b-x.b-x';
const emit = (text: string, id = 'x') => emitCustomCss(parseCustomCss(text).rules, id);
const messages = (text: string) => parseCustomCss(text).issues.map((i) => i.message);

function expectRejected(text: string, token: string) {
  const { issues } = parseCustomCss(text);
  expect(issues.length, `no issue for ${JSON.stringify(text)}`).toBeGreaterThan(0);
  expect(
    issues.some((i) => i.message.includes(token)),
    `no issue naming ${token} for ${JSON.stringify(text)}: ${JSON.stringify(issues)}`,
  ).toBe(true);
}

describe('accepted input', () => {
  it('top-level declarations', () => {
    const r = parseCustomCss('color: red; padding: 8px 16px');
    expect(r.issues).toEqual([]);
    expect(r.rules).toEqual([
      {
        selector: '&',
        at: 'desktop',
        declarations: [
          { prop: 'color', value: 'red' },
          { prop: 'padding', value: '8px 16px' },
        ],
      },
    ]);
    expect(emitCustomCss(r.rules, 'x')).toBe(`${P}{color:red;padding:8px 16px}`);
  });

  it('empty text gives nothing', () => {
    expect(parseCustomCss('')).toEqual({ rules: [], issues: [] });
    expect(parseCustomCss(' \n ')).toEqual({ rules: [], issues: [] });
    expect(emitCustomCss([], 'x')).toBe('');
  });

  it.each([
    ['&:hover', ':hover'],
    ['&:focus-visible', ':focus-visible'],
    ['&:active', ':active'],
    ['& > *', ' > *'],
    ['&>*', ' > *'],
    ['& p', ' p'],
    ['& a', ' a'],
    ['& img', ' img'],
    ['& h1', ' h1'],
    ['& h2', ' h2'],
    ['& h3', ' h3'],
    ['& span', ' span'],
  ])('selector %s', (selector, suffix) => {
    const r = parseCustomCss(`${selector} { opacity: .9 }`);
    expect(r.issues).toEqual([]);
    expect(r.rules).toHaveLength(1);
    expect(r.rules[0]!.selector).toBe(selector.replace('&>*', '& > *'));
    expect(emitCustomCss(r.rules, 'x')).toBe(`${P}${suffix}{opacity:.9}`);
  });

  it('@tablet and @mobile blocks with declarations and selectors', () => {
    const text = '@tablet { padding: 4px; &:hover { color: red } } @mobile { & p { margin: 0 } }';
    const r = parseCustomCss(text);
    expect(r.issues).toEqual([]);
    expect(emitCustomCss(r.rules, 'x')).toBe(
      `@container msf (max-width: 1024px){${P}{padding:4px}${P}:hover{color:red}}` +
        `@container msf (max-width: 640px){${P} p{margin:0}}`,
    );
  });

  it('puts desktop rules before tablet before mobile regardless of source order', () => {
    const out = emit('@mobile { color: blue } @tablet { color: green } color: red');
    expect(out).toBe(
      `${P}{color:red}@container msf (max-width: 1024px){${P}{color:green}}@container msf (max-width: 640px){${P}{color:blue}}`,
    );
  });

  it('strips comments', () => {
    expect(emit('/* hi */ color: red; /* x */ padding: 1px /* y */')).toBe(`${P}{color:red;padding:1px}`);
  });

  it('a comment that merely mentions url( is stripped and harmless', () => {
    const r = parseCustomCss('color: red /* url(x) */;');
    expect(r.issues).toEqual([]);
    expect(emitCustomCss(r.rules, 'x')).toBe(`${P}{color:red}`);
  });

  it('duplicate declarations: the last wins, no issue', () => {
    const r = parseCustomCss('color: red; color: blue');
    expect(r.issues).toEqual([]);
    expect(emit('color: red; color: blue')).toBe(`${P}{color:blue}`);
  });

  it('merges repeated selectors in the same breakpoint', () => {
    expect(emit('&:hover { color: red } &:hover { opacity: 1 }')).toBe(`${P}:hover{color:red;opacity:1}`);
  });

  it('normalises case and whitespace', () => {
    expect(emit('COLOR :  RED ;\n  padding:\t8px   16px')).toBe(`${P}{color:red;padding:8px 16px}`);
  });

  it('accepts theme colours, gradients and transforms', () => {
    const text =
      'color: var(--color-primary-default); background-image: linear-gradient(90deg, #fff, var(--color-bg)); ' +
      'transform: translateY(-2px) rotate(3deg); transition: opacity 0.2s ease-in-out; width: calc(100% - 8px); ' +
      'box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2); z-index: 10; position: sticky; display: inline-flex';
    expect(parseCustomCss(text).issues).toEqual([]);
  });

  it('accepts the space and radius tokens', () => {
    expect(parseCustomCss('padding: var(--space-3) var(--space-5); border-radius: var(--radius-md); gap: var(--space-2)').issues).toEqual([]);
  });

  it.each(['color: var(--font-body)', 'padding: var(--x)', 'width: var(--puck-color-grey-07)', 'margin: var(--)'])(
    'refuses %j with a message about theme variables',
    (text) => {
      const { issues } = parseCustomCss(text);
      expect(issues.length).toBeGreaterThan(0);
      expect(issues[0]!.message).toContain('Only theme variables (colour, space, radius) are allowed');
    },
  );

  it('a rule beside valid ones is kept when another declaration is bad', () => {
    const r = parseCustomCss('color: red; position: fixed; &:hover { opacity: 1 }');
    expect(r.issues).toHaveLength(1);
    expect(emitCustomCss(r.rules, 'x')).toBe(`${P}{color:red}${P}:hover{opacity:1}`);
  });
});

describe('rejected input', () => {
  it.each([
    ['color: url(x)', 'url('],
    ['background-image: url(http://evil/x.png)', 'url('],
    ['color: URL(x)', 'url('],
    ['color: expression(alert(1))', 'expression'],
    ['color: javascript:alert(1)', 'javascript'],
    ['background-image: linear-gradient(url(x), red)', 'url('],
    ['@import url(x.css);', '@import'],
    ['@import "x.css";', '@import'],
    ['@font-face { font-family: x }', '@font-face'],
    ['@keyframes a { from { opacity: 0 } }', '@keyframes'],
    ['@media (max-width: 1px) { color: red }', '@media'],
    ['@media tablet { color: red }', '@media'],
    ['@supports (x: y) { color: red }', '@supports'],
    ['@tablet, @mobile { color: red }', '@tablet'],
    ['color: red\\', '\\'],
    ['color: r\\65 d', '\\'],
    ['color: <red>', '<'],
    ['</style><script>alert(1)</script>', '<'],
    ['color: red; } body { color: blue', '}'],
    ['} body { color: blue }', '}'],
    ['&:hover { color: red } } html { display: none }', '}'],
    ['&, body { color: red }', ','],
    ['& , body { color: red }', ','],
    ['&:hover, &:active { color: red }', ','],
    ['html { color: red }', 'html'],
    ['body { color: red }', 'body'],
    ['* { color: red }', '*'],
    ['#id { color: red }', '#id'],
    ['.class { color: red }', '.class'],
    ['&:is(body) { color: red }', ':is('],
    ['&:where(body) { color: red }', ':where('],
    ['&:not(p) { color: red }', ':not('],
    ['&:has(p) { color: red }', ':has('],
    ['& + p { color: red }', '+'],
    ['& ~ p { color: red }', '~'],
    ['& + * { color: red }', '+'],
    ['&::before { color: red }', '::before'],
    ['&::after { color: red }', '::after'],
    ['&:before { color: red }', ':before'],
    ['&& { color: red }', '&&'],
    ['&[x] { color: red }', '[x]'],
    ['& > * + * { color: red }', '+'],
    ['& div { color: red }', 'div'],
    ['& p a { color: red }', 'p a'],
    ['&p { color: red }', '&p'],
    ['&:hover:active { color: red }', ':hover:active'],
    ['behavior: x', 'behavior'],
    ['--x: red', '--x'],
    ['position: fixed', 'fixed'],
    ['position: static', 'static'],
    ['z-index: 11', '11'],
    ['z-index: -1', '-1'],
    ['display: table', 'table'],
    ['color: red !important', '!'],
    ['width: 1px; color', 'color'],
    ['color:', 'color'],
    ['color red', 'color red'],
    ['color: var(--x)', 'var('],
    ['color: var(--color-a;b)', ';'],
    ['width: foo(1px)', 'foo('],
    ['color: red"', '"'],
    ["color: 'red'", "'"],
    ['content: "x"', '"'],
    ['color: rédd', 'U+00E9'],
    ['color: red\u0000', 'U+0000'],
    ['color: red\f', 'U+000C'],
  ])('%j names %s', (text, token) => {
    expectRejected(text, token);
  });

  it('property outside the allow-list is named', () => {
    expect(messages('font-family: x')[0]).toContain('font-family');
    expect(messages('content: x')[0]).toContain('content');
  });

  it('value longer than 200 characters', () => {
    expectRejected(`color: ${'a'.repeat(201)}`, '200');
    expect(parseCustomCss(`color: ${'a'.repeat(190)}`).issues).toEqual([]);
  });

  it(`input longer than ${MAX_CUSTOM_CSS} characters`, () => {
    const r = parseCustomCss(`color: red;${' '.repeat(MAX_CUSTOM_CSS)}`);
    expect(r.rules).toEqual([]);
    expect(r.issues[0]!.message).toContain(String(MAX_CUSTOM_CSS));
    expect(parseCustomCss(`color: red;${' '.repeat(MAX_CUSTOM_CSS - 11)}`).issues).toEqual([]);
  });

  it('a comment splitting a keyword does not smuggle url(', () => {
    expectRejected('color: ur/**/l(x)', 'url(');
    expectRejected('color: u/* a */r/* b */l(x)', 'url(');
    expect(emit('color: ur/**/l(x)')).toBe('');
  });

  it('a comment that opens a fake comment inside a selector or value does not hide a rule', () => {
    expect(emit('//**/* x */ color: red')).not.toContain('/*');
  });

  it('unbalanced braces and unterminated comments produce an issue and no rules', () => {
    for (const text of ['&:hover { color: red', 'color: red }', '&:hover { color: red } }', '{', '}', '{{}', '@tablet { color: red', 'color: red /* x']) {
      const r = parseCustomCss(text);
      expect(r.issues.length, text).toBeGreaterThan(0);
      expect(r.rules, text).toEqual([]);
    }
    expectRejected('color: red /* x', '/*');
    expectRejected('&:hover { color: red', '{');
  });

  it('a brace that closes the node rule early followed by a global rule yields nothing', () => {
    const r = parseCustomCss('color: red } body { background: red } .x { color: blue');
    expect(r.rules).toEqual([]);
    expect(r.issues.length).toBeGreaterThan(0);
    expect(emitCustomCss(r.rules, 'x')).toBe('');
  });

  it('nested @tablet in @mobile, and any nested at-rule', () => {
    expectRejected('@mobile { @tablet { color: red } }', '@tablet');
    expectRejected('@tablet { @mobile { color: red } }', '@mobile');
    expectRejected('@tablet { @tablet { color: red } }', '@tablet');
    expectRejected('@tablet { @media x { color: red } }', '@media');
    expectRejected('&:hover { @tablet { color: red } }', '@tablet');
    expectRejected('@tablet { &:hover { & p { color: red } } }', '&');
    expectRejected('& { & p { color: red } }', '&');
  });

  it('@media nested inside @tablet', () => {
    const r = parseCustomCss('@tablet { @media (min-width: 1px) { color: red } }');
    expect(r.rules).toEqual([]);
    expect(r.issues.some((i) => i.message.includes('@media'))).toBe(true);
  });

  it('empty rules', () => {
    expectRejected('&:hover {}', '&:hover');
    expectRejected('@tablet {}', '@tablet');
    expectRejected('&:hover { /* nothing */ }', '&:hover');
    expectRejected('& p { ; }', '& p');
  });

  it('background-image accepts gradients only', () => {
    expectRejected('background-image: image-set(x)', 'image-set(');
    expectRejected('background-image: red', 'red');
    expectRejected('background-image: none, url(x)', 'url(');
    expect(parseCustomCss('background-image: none').issues).toEqual([]);
    expect(parseCustomCss('background-image: radial-gradient(circle, #fff, #000)').issues).toEqual([]);
  });

  it('every rule is rebuilt: selector and property come from the whitelist only', () => {
    const r = parseCustomCss('&:hover { color: red } @tablet { & p { margin: 0 } }');
    for (const rule of r.rules) {
      for (const d of rule.declarations) expect(ALLOWED_PROPERTIES.has(d.prop)).toBe(true);
    }
  });
});

describe('hostile input', () => {
  it('very long input is rejected quickly', () => {
    const r = parseCustomCss('a'.repeat(5000));
    expect(r.rules).toEqual([]);
    expect(r.issues).toHaveLength(1);
    expect(parseCustomCss(`color: ${'a'.repeat(5000)}`).rules).toEqual([]);
  });

  it('10 000 opening braces are rejected in under 200 ms without blowing the stack', () => {
    const started = performance.now();
    const r = parseCustomCss('{'.repeat(10_000));
    const closing = parseCustomCss('}'.repeat(10_000));
    const nested = parseCustomCss('&{'.repeat(1000));
    const deep = parseCustomCss('@tablet{'.repeat(250));
    expect(performance.now() - started).toBeLessThan(200);
    for (const x of [r, closing, nested, deep]) {
      expect(x.rules).toEqual([]);
      expect(x.issues.length).toBeGreaterThan(0);
    }
  });

  it('accepts no input that escapes through node rule closing', () => {
    expect(emit('} .evil { color: red } &{')).toBe('');
  });

  it('never throws', () => {
    for (const text of ['\u0000', '\ud800', '&\f', '@', '@@', '{;}', ';;;', ':', '::', '{}', '&{}', '/', '/*', '*/', '/**/']) {
      expect(() => parseCustomCss(text)).not.toThrow();
    }
  });

  it('tolerates a non-string at runtime', () => {
    expect(parseCustomCss(undefined as unknown as string).rules).toEqual([]);
  });
});

describe('emitCustomCss re-checks its input', () => {
  const rule = (over: Partial<CssRule> = {}): CssRule => ({
    selector: '&',
    at: 'desktop',
    declarations: [{ prop: 'color', value: 'red' }],
    ...over,
  });

  it('drops everything for an unsafe node id', () => {
    for (const id of ['', 'a b', 'a.b', 'a{b}', 'x</style>', 'a'.repeat(65), 'é']) {
      expect(emitCustomCss([rule()], id)).toBe('');
    }
    expect(emitCustomCss([rule()], 'a_1-B')).toBe('.b-a_1-B.b-a_1-B.b-a_1-B.b-a_1-B.b-a_1-B{color:red}');
  });

  it('returns an empty string for non-array rules instead of throwing', () => {
    for (const rules of [undefined, null, 'x', 5, {}, { length: 1, 0: rule() }]) {
      expect(emitCustomCss(rules as unknown as CssRule[], 'x')).toBe('');
    }
  });

  it('drops hostile hand-built rules', () => {
    const hostile = [
      rule({ selector: 'body' as never }),
      rule({ selector: '& , body' as never }),
      rule({ at: 'print' as never }),
      rule({ declarations: [{ prop: 'color', value: 'url(x)' }] }),
      rule({ declarations: [{ prop: 'color', value: 'red;}body{color:blue' }] }),
      rule({ declarations: [{ prop: 'behavior', value: 'x' }] }),
      rule({ declarations: [{ prop: 'color', value: '</style>' }] }),
      rule({ declarations: [] }),
    ];
    for (const h of hostile) expect(emitCustomCss([h], 'x')).toBe('');
    expect(emitCustomCss([...hostile, rule()], 'x')).toBe(`${P}{color:red}`);
  });

  it('keeps only the safe declarations of a mixed rule', () => {
    const out = emitCustomCss(
      [rule({ declarations: [{ prop: 'color', value: 'red' }, { prop: 'color', value: 'url(x)' }, { prop: 'opacity', value: '1' }] })],
      'x',
    );
    expect(out).toBe(`${P}{color:red;opacity:1}`);
  });
});

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FRAGMENTS = [
  '}', '{', '};', '} body {', '}\n.evil{', '</style><script>alert(1)</script>', '<script>', '</style>',
  'url(', 'url(x)', 'url\\28x)', 'u\\72l(x)', 'ur/**/l(x)', '\\75rl(x)', '@import', '@import url(x);', '@font-face{src:url(x)}',
  '@keyframes a{}', '@media (min-width:1px){', '@tablet{', '@mobile{', '@tablet{@mobile{', '@supports', '@charset "x";',
  'expression(alert(1))', 'javascript:alert(1)', 'behavior:url(x)', '-moz-binding:url(x)',
  '&:is(body)', '&:where(*)', '&:not(p)', '&:has(p)', '&&', '& , body', '&, html', '& + p', '& ~ p', '&::before', '&[x]', '& > * + *',
  'body', 'html', '*', '#id', '.class', '& p', '& a', '&:hover', '& > *',
  'color:red', 'color:red;', 'position:fixed', 'z-index:9999', 'display:none', 'opacity:0', 'content:"x"',
  'background-image:url(x)', 'background:red', 'width:calc(1px+2px)', 'color:var(--x)', 'color:var(--color-ok)',
  '/*', '*/', '/**/', '/* url( */', '"', "'", '\\', '\\0', '\u0000', '\f', '‮', 'é', '😀', '\\000075rl(',
  ';', ':', ',', '(', ')', '[', ']', '!important', '--x:1', 'a'.repeat(250),
];

function fuzzList(): string[] {
  const rand = mulberry32(0xc55c55);
  const seps = ['', ' ', '\n', ';', '{', '}', ' ; '];
  const out: string[] = [];
  while (out.length < 200) {
    const parts = 2 + Math.floor(rand() * 5);
    let s = '';
    for (let i = 0; i < parts; i++) {
      s += FRAGMENTS[Math.floor(rand() * FRAGMENTS.length)]! + seps[Math.floor(rand() * seps.length)]!;
    }
    out.push(s);
  }
  return out;
}

describe('fuzz: output is rebuilt from tokens only', () => {
  const list = fuzzList();
  const SAFE = /^[.a-zA-Z0-9_\-:>*#(), %;{}@\s'"/]*$/;

  it('is deterministic and has 200 strings', () => {
    expect(list).toHaveLength(200);
    expect(fuzzList()).toEqual(list);
  });

  it.each([...FRAGMENTS.map((f) => [f]), ...list.map((s) => [s])])('%j', (text) => {
    const { rules } = parseCustomCss(text);
    const out = emitCustomCss(rules, 'node-1');
    expect(out).toMatch(SAFE);
    for (const bad of ['url(', '@import', '</', '\\', 'expression', 'javascript']) expect(out).not.toContain(bad);
    for (const rule of rules) for (const d of rule.declarations) expect(ALLOWED_PROPERTIES.has(d.prop)).toBe(true);
    expect(out === '' || out.startsWith('.b-node-1') || out.startsWith('@container msf')).toBe(true);
  });
});

describe('ALLOWED_PROPERTIES', () => {
  it('has the whitelist and nothing dangerous', () => {
    for (const p of ['width', 'padding', 'display', 'background-image', 'z-index', 'aspect-ratio', 'box-shadow']) {
      expect(ALLOWED_PROPERTIES.has(p)).toBe(true);
    }
    for (const p of ['background', 'content', 'font-family', 'behavior', 'filter', 'mask', 'src', 'list-style-image', 'cursor-image']) {
      expect(ALLOWED_PROPERTIES.has(p)).toBe(false);
    }
    expect(ALLOWED_PROPERTIES.size).toBe(70);
  });
});

describe('issue messages', () => {
  it('are English', () => {
    expect(messages('color: expression(1)')).toEqual(['"expression" is not allowed in the value of "color"']);
    expect(messages('foo: red')).toEqual(['Property "foo" is not allowed']);
    expect(messages('color: red; }')).toEqual(['Extra "}" without a matching "{"']);
    expect(messages('& { color: red;')).toEqual(['Unclosed "{": missing "}"']);
    expect(messages('@import url(x)')[0]).toBe('At-rule "@import url(x)" is not supported');
  });
});
