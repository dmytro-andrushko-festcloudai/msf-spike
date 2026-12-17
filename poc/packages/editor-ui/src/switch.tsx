'use client';

import { Switch as BaseSwitch } from '@base-ui/react/switch';
import styles from './switch.module.css';
import './tokens.css';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange(checked: boolean): void;
  disabled?: boolean;
  'aria-label'?: string;
}

/** An on/off pill: blue when on. Inside a Field it is named by the field's label. */
export function Switch({ checked, onCheckedChange, disabled, ...rest }: SwitchProps) {
  return (
    <BaseSwitch.Root className={styles.root} checked={checked} disabled={disabled} onCheckedChange={onCheckedChange} {...rest}>
      <BaseSwitch.Thumb className={styles.thumb} />
    </BaseSwitch.Root>
  );
}
