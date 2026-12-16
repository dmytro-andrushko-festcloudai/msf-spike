import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const pocDir = join(here, '..', '..', '..');
const packagesDir = join(pocDir, 'packages');

const isTest = (name: string) => /\.test(-d)?\.tsx?$/.test(name) || name === 'test-support.tsx';

function sourceFiles(dir: string, { tests = false } = {}): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules' || name === '.next') return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path, { tests });
    return /\.(ts|tsx)$/.test(name) && (tests || !isTest(name)) ? [path] : [];
  });
}

function specifiersOf(source: string, file: string): string[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) found.push(node.moduleSpecifier.text);
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteralLike(node.argument.literal)) found.push(node.argument.literal.text);
    else if (ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      const callee = node.expression;
      if (callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === 'require')) found.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

const specifiers = (file: string) => specifiersOf(readFileSync(file, 'utf8'), file);

const names = (spec: string, pkg: string) => spec === pkg || spec.startsWith(`${pkg}/`);
const reaches = (files: string[], packages: string[]) =>
  files.flatMap((file) =>
    specifiers(file)
      .filter((spec) => packages.some((pkg) => names(spec, pkg)))
      .map((spec) => `${relative(pocDir, file)} imports ${spec}`),
  );

describe('the editor UI package stays apart from the site', () => {
  const own = sourceFiles(here);

  it('scans its own source', () => {
    expect(own.length).toBeGreaterThan(8);
  });

  it('imports only react, @base-ui/react and @msf/block-schema, besides its own files', () => {
    const allowed = ['react', '@base-ui/react', '@msf/block-schema'];
    const offenders = own.flatMap((file) =>
      specifiers(file)
        .filter((spec) => !spec.startsWith('.') && !allowed.some((a) => names(spec, a)))
        .map((spec) => `${relative(pocDir, file)} imports ${spec}`),
    );
    expect(offenders).toEqual([]);
  });

  it('reaches into no other package by a relative path', () => {
    const offenders = own.flatMap((file) =>
      specifiers(file)
        .filter((spec) => spec.startsWith('.') && relative(here, join(dirname(file), spec)).startsWith('..'))
        .map((spec) => `${relative(pocDir, file)} imports ${spec}`),
    );
    expect(offenders).toEqual([]);
  });
});

describe('editor code does not reach the site or the page rules', () => {
  const editorPackages = ['@msf/editor-ui', '@msf/editor'];

  it('the storefront app imports neither the editor nor its UI', () => {
    const app = join(pocDir, 'apps', 'storefront');
    const files = sourceFiles(join(app, 'src'), { tests: true });
    expect(files.length).toBeGreaterThan(20);
    expect(reaches(files, editorPackages)).toEqual([]);
  });

  it('block-schema imports neither the editor nor its UI', () => {
    const files = sourceFiles(join(packagesDir, 'block-schema', 'src'), { tests: true });
    expect(files.length).toBeGreaterThan(10);
    expect(reaches(files, editorPackages)).toEqual([]);
  });

  it('nothing in @msf/blocks outside src/editor imports the editor UI', () => {
    const blocks = join(packagesDir, 'blocks');
    const editorDir = join(blocks, 'src', 'editor') + sep;
    const outside = sourceFiles(blocks, { tests: true }).filter((file) => !file.startsWith(editorDir));
    expect(outside.length).toBeGreaterThan(30);
    expect(reaches(outside, ['@msf/editor-ui', '@msf/editor'])).toEqual([]);
  });

  it('the editor UI is imported only by @msf/blocks (src/editor) and @msf/editor', () => {
    const others = readdirSync(packagesDir).filter((name) => !['blocks', 'editor', 'editor-ui'].includes(name));
    const files = [...others.flatMap((name) => sourceFiles(join(packagesDir, name), { tests: true })), ...sourceFiles(join(pocDir, 'apps'), { tests: true })];
    expect(reaches(files, ['@msf/editor-ui'])).toEqual([]);
  });

  it('the scan sees a forbidden import when there is one', () => {
    const found = specifiersOf("import { Field } from '@msf/editor-ui'; export * from '@msf/editor/src/x'; const m = await import('@msf/editor-ui/src/y'); type T = import('@msf/editor').P;", 'probe.tsx');
    expect(found.filter((spec) => editorPackages.some((pkg) => names(spec, pkg)))).toHaveLength(4);
    expect(names('@msf/editor-uix', '@msf/editor-ui')).toBe(false);
  });
});
