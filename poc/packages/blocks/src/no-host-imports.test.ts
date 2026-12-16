import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// A Webpack remote without Next.js and without the data package must be able to consume both packages.
const ALLOWED = ['react', 'react-dom', 'zod', 'stylis', '@base-ui/react', '@puckeditor/core', '@msf/blocks', '@msf/block-schema'];

const packagesDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const roots = ['blocks', 'block-schema'].map((p) => join(packagesDir, p, 'src'));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test(-d)?\.tsx?$/.test(name) ? [path] : [];
  });
}

export function specifiersOf(source: string, fileName = 'file.tsx'): string[] {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, fileName.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      found.push(node.moduleSpecifier.text);
    } else if (ts.isExternalModuleReference(node) && ts.isStringLiteralLike(node.expression)) {
      found.push(node.expression.text);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteralLike(node.argument.literal)) {
      found.push(node.argument.literal.text);
    } else if (ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      const callee = node.expression;
      if (callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === 'require')) {
        found.push(node.arguments[0].text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

function specifiers(file: string): string[] {
  return specifiersOf(readFileSync(file, 'utf8'), file);
}

const allowed = (spec: string) => spec.startsWith('.') || ALLOWED.some((a) => spec === a || spec.startsWith(`${a}/`));
// The editor's own fields draw with the editor UI package; nothing else in the two packages may.
const EDITOR_UI = '@msf/editor-ui';
const editorDir = join(packagesDir, 'blocks', 'src', 'editor') + sep;
const allowedIn = (file: string, spec: string) => allowed(spec) || (file.startsWith(editorDir) && (spec === EDITOR_UI || spec.startsWith(`${EDITOR_UI}/`)));

describe('block packages are host-agnostic', () => {
  const files = roots.flatMap(sourceFiles);

  it('scans the source of both packages', () => {
    expect(files.length).toBeGreaterThan(30);
  });

  it('imports only react, react-dom, zod, stylis, @base-ui/react, @puckeditor/core and each other', () => {
    const offenders = files.flatMap((file) =>
      specifiers(file)
        .filter((spec) => !allowedIn(file, spec))
        .map((spec) => `${relative(packagesDir, file)} imports ${spec}`),
    );
    expect(offenders).toEqual([]);
  });

  it('no package reaches into an app, the e2e harness included', () => {
    const offenders = readdirSync(packagesDir)
      .flatMap((name) => ['src', 'e2e'].map((dir) => join(packagesDir, name, dir)))
      .filter((dir) => existsSync(dir))
      .flatMap(sourceFiles)
      .flatMap((file) =>
        specifiers(file)
          .filter((spec) => spec.startsWith('.') && relative(packagesDir, join(dirname(file), spec)).startsWith('..'))
          .map((spec) => `${relative(packagesDir, file)} imports ${spec}`),
      );
    expect(offenders).toEqual([]);
  });

  it('detects forbidden imports', () => {
    const forbidden = ['next/link', '@msf/data', '@meta4/ui', '@mui/material', 'lodash'];
    expect(forbidden.filter(allowed)).toEqual([]);
  });

  describe('specifier extraction', () => {
    it.each([
      ["import a from 'react'; import b from 'next/link';", ['react', 'next/link']],
      ["import type { P } from '@msf/data';", ['@msf/data']],
      ["const m = await import('next/image');", ['next/image']],
      ["const m = require('@mui/material');", ['@mui/material']],
      ["export * from '@meta4/ui';", ['@meta4/ui']],
      ["export { a } from 'lodash';", ['lodash']],
      ["import x = require('next/router');", ['next/router']],
      ["type T = import('next/image').ImageProps;", ['next/image']],
      ["import './a.module.css'; import '@msf/blocks/src/tokens.css';", ['./a.module.css', '@msf/blocks/src/tokens.css']],
      ["const s = \"import x from 'next/link'\"; // import y from 'next/link'", []],
    ])('%s', (source, expected) => {
      expect(specifiersOf(source)).toEqual(expected);
    });

    it('allows subpaths of allowed packages and relative css', () => {
      for (const spec of ['@puckeditor/core/rsc', 'react-dom/server', '@base-ui/react/accordion', './x.module.css', '../tokens.css']) {
        expect(allowed(spec), spec).toBe(true);
      }
      for (const spec of ['react-native', 'next/link', 'reactx']) expect(allowed(spec), spec).toBe(false);
    });
  });
});
