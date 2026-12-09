import { createElement } from 'react';
import { NodeStyles } from '../style/node-styles';
import { effectiveProps, styleOf } from '../style/style-of';
import { adaptiveClasses, refOf, type PrimitiveProps } from './shared';
import styles from './text.module.css';

const VARIANTS = ['h1', 'h2', 'h3', 'body', 'small'] as const;
const TAG: Record<(typeof VARIANTS)[number], string> = { h1: 'h1', h2: 'h2', h3: 'h3', body: 'p', small: 'small' };

export interface TextProps extends PrimitiveProps {
  text: string;
}

export function Text({ id, text, editor, dragRef, ...props }: TextProps) {
  const own = { id, ...props };
  const { className, atoms, custom } = styleOf('Text', own, { editor });
  const eff = effectiveProps('Text', own);
  const desktop = VARIANTS.find((v) => v === eff.desktop.variant) ?? 'body';
  const classes = [styles.text, ...adaptiveClasses(styles, eff, 'variant', 'body', VARIANTS), className].join(' ');

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      {createElement(TAG[desktop], { className: classes, ref: refOf(editor, dragRef) }, text)}
    </>
  );
}
