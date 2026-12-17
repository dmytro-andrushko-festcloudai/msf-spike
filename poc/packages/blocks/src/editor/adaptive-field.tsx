'use client';

import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AutoField, createUsePuck, useGetPuck, type Field } from '@puckeditor/core';
import { NumberInput, Segmented, Select, Switch, TextArea, TextInput, type SelectOption } from '@msf/editor-ui';
import { ACCORDION_MAX_ITEMS, AccordionItems, LIST_MAX_ITEMS, ListItems, SWITCHER_MAX_OPTIONS, blockDefinitions, onClickOf, type BlockType, type PageNode } from '@msf/block-schema';
import { deviceOfWidth, type Device } from './device';
import { clickPropsOf } from '../primitives/click';
import { applyClick } from './on-click';
import { MEDIA_KEYS, MediaField, applyMedia } from './media-field';
import type { MediaApi } from './media-picker';
import { HeaderButtonField } from './header-button-field';
import { OnClickField } from './on-click-field';
import { DefaultOptionField } from './default-option-field';
import { ItemListField } from './item-list-field';
import { OptionListField } from './option-list-field';
import { PanelTabs, usePanelTab } from './panel-tabs';
import { PresetField } from './preset-field';
import { presetKindOf, presetsFor } from './presets';
import { formNameOf, withFormName } from './form-name';
import { FIELD_TYPES, fieldsNear, nameForField } from './field-name';
import { segmentsFor } from './segments';
import { FIELD_LABELS, StyleGroupView, isFieldShown, applyEdit, displayValue, overriddenKeys, styleGroupsOf, type ControlProps, type GroupId } from './style-fields';
import { writeAt } from './write-at';

const usePuck = createUsePuck();

/** The device the canvas currently shows. Puck's viewport is the only state, so its own viewport controls and our switch cannot disagree. */
export const useDevice = (): Device => usePuck((s) => deviceOfWidth(s.appState.ui.viewports.current.width));

interface Defs {
  fields: Record<string, Field>;
  // Optional enums with no schema default get a blank choice so the value can be cleared.
  blank: ReadonlySet<string>;
  /** The visible label of a field, which names a group of buttons for screen readers. */
  labelOf(key: string): string;
}

const DefsContext = createContext<Defs>({ fields: {}, blank: new Set(), labelOf: (key) => key });

type Choice = string | number | boolean;

// One module-level component: a new identity per render would remount the input and lose focus on every keystroke.
function Control({ fieldKey, value, onChange }: ControlProps) {
  const { fields, blank, labelOf } = useContext(DefsContext);
  const def = fields[fieldKey];
  const bound = usePuck((s) => Boolean(s.selectedItem?.props.source));
  if (!def || (fieldKey === 'text' && bound)) return null;
  const write = onChange as (v: unknown) => void;

  switch (def.type) {
    case 'text':
      return <TextInput value={String(value ?? '')} onChange={(e) => write(e.target.value)} />;
    case 'textarea':
      return <TextArea value={String(value ?? '')} onChange={(e) => write(e.target.value)} />;
    case 'number':
      return <NumberInput value={typeof value === 'number' ? value : undefined} onValueChange={(next) => write(next ?? '')} />;
    case 'select':
    case 'radio': {
      const listed = (Array.isArray(def.options) ? def.options : []) as SelectOption<Choice>[];
      if (def.type === 'radio' && listed.length === 2 && listed.every((o) => typeof o.value === 'boolean')) return <Switch checked={value === true} onCheckedChange={write} />;
      const segments = segmentsFor(fieldKey, listed, blank.has(fieldKey));
      if (segments) return <Segmented label={labelOf(fieldKey)} value={String(value ?? '')} options={segments} onValueChange={write} />;
      if (def.type === 'radio') return <AutoField field={{ ...def, label: undefined } as Field} value={value ?? ''} onChange={write} />;
      const options = blank.has(fieldKey) ? [{ label: '—', value: '' }, ...listed] : listed;
      return <Select value={(value ?? '') as Choice} options={options} onValueChange={write} />;
    }
    default:
      return <AutoField field={{ ...def, label: undefined } as Field} value={value ?? ''} onChange={write} />;
  }
}

interface Drafts {
  scope: string;
  items: Record<string, { raw: unknown; error: string }>;
}

/**
 * One section of the right panel ("Size", "Spacing"...) for the selected block. Adaptive fields are read and
 * written at the canvas device (`adaptive.<device>` for tablet and mobile); a value the schema refuses is shown with
 * its message and kept only in the field, never in the page.
 */
export function AdaptiveGroup({
  type,
  groupId,
  fields,
  productPage = false,
  mediaApi,
  theme,
}: {
  type: BlockType;
  groupId: GroupId;
  fields: Record<string, Field>;
  productPage?: boolean;
  mediaApi?: MediaApi;
  theme?: unknown;
}) {
  const device = useDevice();
  const [activeTab] = usePanelTab(type);
  const item = usePuck((s) => s.selectedItem);
  const page = usePuck((s) => s.appState.data.content) as unknown as PageNode[];
  const getPuck = useGetPuck();
  const id = typeof item?.props.id === 'string' ? item.props.id : undefined;
  const scope = `${id}:${device}`;
  const [drafts, setDrafts] = useState<Drafts>({ scope, items: {} });
  const live = drafts.scope === scope ? drafts.items : {};

  const commit = useCallback(
    (update: (props: Record<string, unknown>) => Record<string, unknown>, recordHistory = true) => {
      const { dispatch, getItemById, getSelectorForId } = getPuck();
      const current = id ? getItemById(id) : undefined;
      const selector = id ? getSelectorForId(id) : undefined;
      if (!current || !selector) return;
      // The owner never types a field name: it follows the label until it has been made once.
      const named = (props: Record<string, unknown>) => {
        const made = id && FIELD_TYPES.has(type) ? nameForField(props as { id: string; name?: unknown; label?: unknown }, fieldsNear(getPuck().appState.data.content as unknown as PageNode[], id)) : undefined;
        return made ?? props;
      };
      dispatch({
        type: 'replace',
        destinationIndex: selector.index,
        destinationZone: selector.zone,
        ...(recordHistory ? {} : { recordHistory: false }),
        data: { ...current, props: named(update(current.props as Record<string, unknown>)) as typeof current.props },
      });
    },
    [getPuck, id, type],
  );

  // Typed text previews on the canvas at once but becomes one history entry on blur or Enter, not one per keystroke.
  const pending = useRef(new Set<string>());

  const onChange = useCallback(
    (key: string, raw: unknown) => {
      let error: string | undefined;
      const typed = ['text', 'textarea'].includes(fields[key]?.type ?? '');
      commit((props) => {
        const result = applyEdit(type, props, device, key, raw);
        error = result.error;
        return result.props;
      }, !typed);
      if (typed && !error) pending.current.add(key);
      setDrafts((prev) => {
        const items = { ...(prev.scope === scope ? prev.items : {}) };
        if (error) items[key] = { raw, error };
        else delete items[key];
        return { scope, items };
      });
    },
    [commit, device, fields, scope, type],
  );

  const onEnter = useCallback(
    (key: string) => {
      if (!pending.current.delete(key)) return;
      commit((props) => props);
    },
    [commit],
  );

  // A refused value is only a draft in the field: leaving the field puts the stored value back.
  const onBlur = useCallback(
    (key: string) => {
      onEnter(key);
      setDrafts((prev) => {
        if (prev.scope !== scope || !prev.items[key]) return prev;
        const items = { ...prev.items };
        delete items[key];
        return { scope, items };
      });
    },
    [onEnter, scope],
  );

  const onReset = useCallback(
    (key: string) => {
      commit((props) => writeAt(props, device, key, undefined));
      setDrafts((prev) => {
        const items = { ...(prev.scope === scope ? prev.items : {}) };
        delete items[key];
        return { scope, items };
      });
    },
    [commit, device, scope],
  );

  const group = styleGroupsOf(type).find((g) => g.id === groupId);
  if (!group || !item) return null;

  const props = item.props as Record<string, unknown>;
  const values = Object.fromEntries(group.keys.map((key) => [key, live[key] ? live[key].raw : displayValue(type, props, device, key)]));
  const errors = Object.fromEntries(Object.entries(live).map(([key, d]) => [key, d.error]));
  const defaults = blockDefinitions[type].defaults as Record<string, unknown>;
  const blank = new Set(group.keys.filter((key) => fields[key]?.type === 'select' && defaults[key] === undefined));

  const first = styleGroupsOf(type)[0]?.id === groupId;
  if (group.tab !== activeTab) return first ? <PanelTabs type={type} /> : null;

  return (
    <DefsContext.Provider value={{ fields, blank, labelOf: (key) => group.labels?.[key] ?? FIELD_LABELS[key] ?? key }}>
      {first && <PanelTabs type={type} />}
      <StyleGroupView
        group={group}
        device={device}
        values={values}
        errors={errors}
        overridden={overriddenKeys(props, device, group.keys)}
        Control={Control}
        visible={(key) => isFieldShown(type, { ...values, id: props.id }, key)}
        special={(key) =>
          key in MEDIA_KEYS ? (
            <MediaField
              fieldKey={key}
              props={props}
              api={mediaApi}
              onApply={(next) => commit((current) => applyMedia(type, current, device, key, next).props)}
            />
          ) : key === 'onClick' && id ? (
            <OnClickField
              value={onClickOf(clickPropsOf(props))}
              onChange={(click) => commit((current) => applyClick(current, click))}
              page={page}
              selfId={id}
              hasProduct={productPage}
            />
          ) : key === 'formName' ? (
            <TextInput
              value={formNameOf(props) ?? ''}
              onChange={(e) => {
                commit((current) => withFormName(current, e.target.value), false);
                pending.current.add('formName');
              }}
            />
          ) : key === 'cta' && type === 'SiteHeader' ? (
            <HeaderButtonField value={props.cta as never} onChange={(next) => commit((current) => ({ ...current, cta: next }))} />
          ) : key === 'options' ? (
            <OptionListField
              key={id}
              value={Array.isArray(props.options) ? (props.options as string[]) : []}
              max={type === 'Switcher' ? SWITCHER_MAX_OPTIONS : undefined}
              onChange={(next) =>
                commit((current) => ({
                  ...current,
                  options: next,
                  ...(typeof current.defaultValue === 'string' && !next.includes(current.defaultValue) ? { defaultValue: undefined } : {}),
                }))
              }
            />
          ) : key === 'items' && type === 'Accordion' ? (
            <ItemListField
              value={Array.isArray(props.items) ? (props.items as { question: string; answer: string }[]) : []}
              onChange={(next) =>
                commit((current) => ({
                  ...current,
                  items: next,
                  ...(typeof current.openItem === 'number' && current.openItem > next.length ? { openItem: undefined } : {}),
                }))
              }
              fields={[
                { key: 'question', label: 'Question', maxLength: 200 },
                { key: 'answer', label: 'Answer', multiline: true, maxLength: 2000 },
              ]}
              schema={AccordionItems}
              itemLabel="Question"
              addLabel="Add question"
              max={ACCORDION_MAX_ITEMS}
            />
          ) : key === 'items' && type === 'List' ? (
            <ItemListField
              key={id}
              value={Array.isArray(props.items) ? (props.items as { title: string }[]) : []}
              onChange={(next) => commit((current) => ({ ...current, items: next }))}
              fields={[
                { key: 'title', label: 'Title', maxLength: 120 },
                { key: 'text', label: 'Text', multiline: true, maxLength: 500, optional: true },
                { key: 'image', label: 'Picture', media: true, optional: true },
                { key: 'href', label: 'Link', optional: true },
              ]}
              schema={ListItems}
              itemLabel="Item"
              addLabel="Add item"
              max={LIST_MAX_ITEMS}
              mediaApi={mediaApi}
            />
          ) : key === 'defaultValue' ? (
            <DefaultOptionField
              value={typeof props.defaultValue === 'string' ? props.defaultValue : undefined}
              options={Array.isArray(props.options) ? (props.options as string[]) : []}
              onChange={(next) => commit((current) => ({ ...current, defaultValue: next }))}
            />
          ) : presetKindOf(key) && id ? (
            <PresetField
              key={`${id}:${key}`}
              fieldKey={key}
              label={FIELD_LABELS[key] ?? key}
              presets={presetsFor(key, theme)}
              sides={key === 'padding' || key === 'margin'}
              value={values[key]}
              onChange={(next) => onChange(key, next)}
              custom={<Control fieldKey={key} value={values[key]} onChange={(next) => onChange(key, next)} />}
            />
          ) : undefined
        }
        onChange={onChange}
        onReset={onReset}
        onBlur={onBlur}
        onEnter={onEnter}
      />
    </DefsContext.Provider>
  );
}
