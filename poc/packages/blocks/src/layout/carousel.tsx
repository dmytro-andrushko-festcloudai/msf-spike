import { createElement, type ComponentType, type ReactNode } from 'react';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import { CarouselControls } from './carousel-controls';
import styles from './carousel.module.css';

export interface CarouselProps extends PrimitiveProps {
  mediaBase?: string;
  label?: string;
  slidesPerView?: number;
  arrows?: boolean;
  dots?: boolean;
  // In Puck this is the slot component; outside it (tests, plain React) ordinary nodes.
  children?: ReactNode | ComponentType<Record<string, unknown>>;
}

export function Carousel({ id, label, arrows, dots, children, editor, dragRef, mediaBase, ...props }: CarouselProps) {
  const style = styleOf('Carousel', { id, ...props }, { editor, mediaBase });
  const track = editor ? styles.editorTrack : styles.track;
  const attrs = editor ? {} : { 'data-carousel-track': '', tabIndex: 0, role: 'group', 'aria-label': label || 'Slides' };

  // The slot component adds only its own props to the element it draws, so `as` is what carries the attributes of the track.
  const slides =
    typeof children === 'function'
      ? createElement(children as ComponentType<Record<string, unknown>>, {
          className: track,
          ...(editor ? { minEmptyHeight: 48 } : { as: (slot: Record<string, unknown>) => createElement('div', { ...attrs, ...slot }) }),
        })
      : createElement('div', { ...attrs, className: track }, children as ReactNode);

  return (
    <>
      <NodeStyles atoms={style.atoms} custom={style.custom} editor={editor} />
      <div id={id} className={`${styles.carousel} ${style.className}`} aria-roledescription="carousel" ref={refOf(editor, dragRef)}>
        {slides}
        {!editor && <CarouselControls arrows={arrows !== false} dots={dots !== false} fallback={typeof props.slidesPerView === 'number' ? props.slidesPerView : 3} />}
      </div>
    </>
  );
}
