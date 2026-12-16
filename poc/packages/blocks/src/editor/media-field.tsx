'use client';

import type { BlockType } from '@msf/block-schema';
import { applyEdit, type EditResult } from './style-fields';
import type { Device } from './device';
import { MediaPicker, type MediaApi } from './media-picker';

type Props = Record<string, unknown>;
type Chosen = { src: string; mediaId: string } | undefined;

/** The keys that hold a library image, and whether the block also keeps the file behind it. */
export const MEDIA_KEYS: Readonly<Record<string, { keepsFile: boolean }>> = {
  src: { keepsFile: true },
  backgroundImage: { keepsFile: false },
  logoSrc: { keepsFile: false },
};

export function applyMedia(type: BlockType, props: Props, device: Device, key: string, next: Chosen): EditResult {
  const edited = applyEdit(type, props, device, key, next?.src ?? '');
  if (edited.error || !MEDIA_KEYS[key]?.keepsFile) return edited;
  const { mediaId: _old, ...rest } = edited.props;
  return { props: next ? { ...rest, mediaId: next.mediaId } : rest };
}

export interface MediaFieldProps {
  fieldKey: string;
  props: Props;
  api?: MediaApi;
  onApply(next: Chosen): void;
}

/** The control of a field that holds an image of the library. */
export function MediaField({ fieldKey, props, api, onApply }: MediaFieldProps) {
  if (!api) return <p>The media library is not available here</p>;
  const src = props[fieldKey];
  const mediaId = props.mediaId;
  return (
    <MediaPicker
      value={typeof src === 'string' && src !== '' ? { src, ...(typeof mediaId === 'string' ? { mediaId } : {}) } : undefined}
      onChange={onApply}
      api={api}
    />
  );
}
