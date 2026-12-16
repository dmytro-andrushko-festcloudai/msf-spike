'use client';

import { useEffect, useRef, useState } from 'react';
import { Href, type OnClick, type PageNode } from '@msf/block-schema';
import { Field, Select, Switch, TextInput } from '@msf/editor-ui';
import { humanMessage } from './messages';
import { blockChoices, clickOf, optionIdOf, optionsFor, popupChoices, carouselChoices, quantityChoices, type ClickDraft, type ClickOptionId } from './on-click';
import styles from './style-fields.module.css';

export interface OnClickFieldProps {
  value: OnClick;
  onChange(next: OnClick): void;
  /** The whole page, to list the blocks a click can point at. */
  page: PageNode[];
  selfId: string;
  hasProduct: boolean;
}

const BLOCK_OPTIONS: readonly ClickOptionId[] = ['scroll', 'show', 'hide', 'toggle'];
const POPUP_OPTIONS: readonly ClickOptionId[] = ['open', 'close'];
const CAROUSEL_OPTIONS: readonly ClickOptionId[] = ['next', 'previous'];

function draftOf(value: OnClick): Required<ClickDraft> {
  return {
    href: value.kind === 'link' ? value.href : '',
    newTab: value.kind === 'link' && value.newTab,
    block: value.kind === 'scroll' ? value.id : value.kind === 'invoke' ? value.target : '',
    quantityFrom: value.kind === 'addToCart' ? (value.quantityFrom ?? '') : '',
  };
}

/** The one place a block's click is chosen: it says what happens in words, and writes the fields behind it. */
export function OnClickField({ value, onChange, page, selfId, hasProduct }: OnClickFieldProps) {
  const [option, setOption] = useState<ClickOptionId>(optionIdOf(value));
  const [draft, setDraft] = useState<Required<ClickDraft>>(draftOf(value));
  const [error, setError] = useState('');
  const emitted = useRef(JSON.stringify(value));

  // A change that did not come from here (undo, another panel) replaces what the field shows.
  useEffect(() => {
    const json = JSON.stringify(value);
    if (json === emitted.current) return;
    emitted.current = json;
    setOption(optionIdOf(value));
    setDraft(draftOf(value));
    setError('');
  }, [value]);

  const options = optionsFor(page, selfId, hasProduct);
  const blocks = blockChoices(page, selfId);
  const popups = popupChoices(page);
  const carousels = carouselChoices(page);
  const quantities = quantityChoices(page);
  const hint = options.find((o) => o.disabled)?.hint;

  const emit = (next: OnClick) => {
    emitted.current = JSON.stringify(next);
    onChange(next);
  };

  // A choice that still lacks its details clears the old one, so two choices are never stored at once.
  const commit = (id: ClickOptionId, next: Required<ClickDraft>) => emit(clickOf(id, next) ?? { kind: 'none' });

  const chooseOption = (id: ClickOptionId) => {
    setOption(id);
    setError('');
    commit(id, draft);
  };

  const setAddress = (href: string) => {
    const next = { ...draft, href };
    setDraft(next);
    const checked = href === '' ? undefined : Href.safeParse(href);
    if (checked && !checked.success) {
      setError(humanMessage({ path: 'href', message: checked.error.issues[0]?.message ?? '' }));
      return;
    }
    setError('');
    commit('link', next);
  };

  const chooseBlock = (block: string) => {
    const next = { ...draft, block };
    setDraft(next);
    commit(option, next);
  };

  const chooseQuantity = (quantityFrom: string) => {
    const next = { ...draft, quantityFrom };
    setDraft(next);
    commit('addToCart', next);
  };

  const listOf = (items: { id: string; label: string }[], none: string) => [{ value: '', label: none }, ...items.map((b) => ({ value: b.id, label: b.label }))];

  return (
    <div className={styles.click} data-on-click>
      <Select
        aria-label="On click"
        value={option}
        options={options.map((o) => ({ value: o.id, label: o.label, ...(o.disabled ? { disabled: true } : {}), ...(o.hint ? { hint: o.hint } : {}) }))}
        onValueChange={chooseOption}
      />
      {option === 'link' && (
        <>
          <TextInput aria-label="Link address" placeholder="/catalog or https://example.com" value={draft.href} onChange={(e) => setAddress(e.target.value)} />
          <Field label="Open in a new tab">
            <Switch
              checked={draft.newTab}
              onCheckedChange={(checked) => {
                const next = { ...draft, newTab: checked };
                setDraft(next);
                commit('link', next);
              }}
            />
          </Field>
        </>
      )}
      {BLOCK_OPTIONS.includes(option) && <Select aria-label="Block" value={draft.block} options={listOf(blocks, 'Choose a block')} onValueChange={chooseBlock} />}
      {POPUP_OPTIONS.includes(option) && <Select aria-label="Popup" value={draft.block} options={listOf(popups, 'Choose a popup')} onValueChange={chooseBlock} />}
      {CAROUSEL_OPTIONS.includes(option) && <Select aria-label="Carousel" value={draft.block} options={listOf(carousels, 'Choose a carousel')} onValueChange={chooseBlock} />}
      {option === 'addToCart' &&
        (quantities.length === 0 ? (
          <p className={styles.hint}>Add a number field to this page to let visitors choose how many</p>
        ) : (
          <Select aria-label="Quantity field" value={draft.quantityFrom} options={listOf(quantities, 'Always one')} onValueChange={chooseQuantity} />
        ))}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {hint && <p className={styles.hint}>{hint}</p>}
    </div>
  );
}
