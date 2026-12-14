import { PRIMITIVE_TYPES, adaptiveKeysOf, blockDefinitions } from '@msf/block-schema';
import type { z } from 'zod';
import type { Device } from './device';

type Props = Record<string, unknown>;

// Which node types a key belongs to is irrelevant here: a key is adaptive if any primitive makes it so.
export const ADAPTIVE_KEYS: ReadonlySet<string> = new Set<string>(
  PRIMITIVE_TYPES.flatMap((type) => adaptiveKeysOf(blockDefinitions[type].schema as unknown as z.ZodObject)),
);

export const isAdaptiveKey = (key: string): boolean => ADAPTIVE_KEYS.has(key);

const isRecord = (value: unknown): value is Props => typeof value === 'object' && value !== null && !Array.isArray(value);
const isEmpty = (value: unknown): boolean => value === undefined || value === null || value === '';

function layer(props: Props, device: Device): Props {
  if (device === 'desktop' || !isRecord(props.adaptive)) return {};
  const own = props.adaptive[device];
  return isRecord(own) ? own : {};
}

/** The value `device` shows for an adaptive key: its own, else tablet's (mobile only), else the root. Display only: nothing is stored. */
export function readAt(props: Props, device: Device, key: string): unknown {
  if (!isAdaptiveKey(key)) return props[key];
  const chain: Device[] = device === 'mobile' ? ['mobile', 'tablet'] : device === 'tablet' ? ['tablet'] : [];
  for (const d of chain) {
    const own = layer(props, d);
    if (Object.hasOwn(own, key)) return own[key];
  }
  return props[key];
}

export function overridesAt(props: Props, device: Device, key: string): boolean {
  return device !== 'desktop' && Object.hasOwn(layer(props, device), key);
}

/**
 * Sets `key` for `device`: desktop and every non-adaptive key go to the root, tablet and mobile write
 * `adaptive.<device>`. A value equal to what the device would inherit, or an empty one, removes the key,
 * and an emptied device or `adaptive` object is dropped.
 */
export function writeAt(props: Props, device: Device, key: string, value: unknown): Props {
  const next: Props = { ...props };
  if (device === 'desktop' || !isAdaptiveKey(key)) {
    if (isEmpty(value)) delete next[key];
    else next[key] = value;
    return next;
  }

  const parent: Device = device === 'mobile' ? 'tablet' : 'desktop';
  const own: Props = { ...layer(props, device) };
  if (isEmpty(value) || value === readAt(props, parent, key)) delete own[key];
  else own[key] = value;

  const adaptive: Props = isRecord(props.adaptive) ? { ...props.adaptive } : {};
  if (Object.keys(own).length > 0) adaptive[device] = own;
  else delete adaptive[device];

  if (Object.keys(adaptive).length > 0) next.adaptive = adaptive;
  else delete next.adaptive;
  return next;
}
