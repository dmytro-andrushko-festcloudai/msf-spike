'use client';

import './canvas-tokens.css';
import './canvas-reset.css';
import './canvas.css';
import { useLayoutEffect, useRef, useState, type CSSProperties, type SyntheticEvent } from 'react';
import type { Config, Data } from '@puckeditor/core';
import { visibleContent, type PageData } from '@msf/block-schema';
// The renderer of the public site: the client one wraps the page in a div the site does not have
import { Render } from '@puckeditor/core/rsc';
import { fitScale } from './canvas-zoom';
import type { CanvasPage } from './shell-context';

export interface PagePreviewProps {
  config: Config;
  data: Data;
  theme: CanvasPage;
  /** The device width the page lays out for. A narrower box shows it scaled down as a picture. */
  width: number;
}

// The preview lives in the host's document: a followed link or a sent form would leave the host application.
function stay(event: SyntheticEvent) {
  if (event.type === 'submit' || (event.target as Element).closest('a')) event.preventDefault();
}

export function PagePreview({ config, data, theme, width }: PagePreviewProps) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(0);
  const [viewport, setViewport] = useState(0);

  useLayoutEffect(() => {
    const el = box.current!;
    const page = el.querySelector<HTMLElement>('.msf-canvas')!;
    const measure = () => {
      setScale(fitScale(el.clientWidth, width));
      setViewport(el.clientHeight);
      setHeight(page.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(page);
    return () => observer.disconnect();
  }, [width]);

  return (
    <div ref={box} style={{ width: '100%', height: '100%', overflowX: 'hidden', overflowY: 'auto' }} onClickCapture={stay} onAuxClickCapture={stay} onSubmitCapture={stay}>
      <div style={{ overflow: 'clip', width: width * scale, height: height ? height * scale : undefined, marginInline: 'auto' }}>
        <main
          translate="no"
          className={`${theme.className} msf-canvas`}
          style={{ ...theme.style, width, minHeight: viewport / scale, transform: `scale(${scale})`, transformOrigin: 'top left' } as CSSProperties}
        >
          <Render config={config} data={visibleContent(data as PageData) as Data} />
        </main>
      </div>
    </div>
  );
}
