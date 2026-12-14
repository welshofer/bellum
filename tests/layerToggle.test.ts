import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { LAYER_ITEMS, LayerToggleItem } from '../src/components/ClassroomSidebar';
import { LayerVisibility } from '../src/types/ww2';

type LabelEl = React.ReactElement<{
  onClick?: () => void;
  children: React.ReactNode[];
}>;

type InputEl = React.ReactElement<{
  type: string;
  checked: boolean;
  onChange?: () => void;
}>;

function simulateNativeLabelClick(labelEl: LabelEl, inputEl: InputEl) {
  // Per HTML Living Standard, clicking text inside a <label> fires click on the label,
  // then dispatches a synthetic activation click on the associated checkbox that bubbles
  // back to the label AND triggers input change.
  labelEl.props.onClick?.();
  labelEl.props.onClick?.();
  inputEl.props.onChange?.();
}

test('LayerToggleItem toggles exactly once on label click and keyboard Space change', () => {
  const toggled: (keyof LayerVisibility)[] = [];
  const item = LAYER_ITEMS[0];
  const el = LayerToggleItem({
    item,
    checked: true,
    onToggle: (k) => toggled.push(k),
  }) as unknown as LabelEl;

  assert.equal(el.type, 'label');
  assert.equal(el.props.onClick, undefined, 'wrapping <label> must not attach onClick (causes double-toggle)');

  const input = el.props.children[0] as unknown as InputEl;
  assert.equal(input.type, 'input');
  assert.equal(input.props.type, 'checkbox');
  assert.equal(input.props.checked, true);
  assert.equal(typeof input.props.onChange, 'function');

  // Native label text click -> toggles exactly once
  simulateNativeLabelClick(el, input);
  assert.deepEqual(toggled, [item.key]);

  // Keyboard Space activation on focused checkbox -> fires onChange once
  input.props.onChange?.();
  assert.deepEqual(toggled, [item.key, item.key]);
});

test('negative control: label onClick + no-op input onChange fails single-toggle contract', () => {
  let active = true;
  let calls = 0;
  const buggyToggle = () => {
    calls += 1;
    active = !active;
  };
  const buggyLabel = React.createElement(
    'label',
    { onClick: buggyToggle },
    React.createElement('input', { type: 'checkbox', checked: active, onChange: () => {} })
  ) as unknown as LabelEl;
  const buggyInput = buggyLabel.props.children as unknown as InputEl;

  simulateNativeLabelClick(buggyLabel, buggyInput);
  assert.equal(calls, 2);
  assert.equal(active, true, 'double-toggle reverts state on label click');

  const beforeSpace = calls;
  buggyInput.props.onChange?.();
  assert.equal(calls, beforeSpace, 'no-op onChange ignores keyboard Space activation');
});

test('LAYER_ITEMS exposes all 13 cartographic layers with non-empty metadata', () => {
  assert.equal(LAYER_ITEMS.length, 13);
  const keys = new Set(LAYER_ITEMS.map((i) => i.key));
  assert.equal(keys.size, 13);
  for (const item of LAYER_ITEMS) {
    assert.ok(item.label.length > 0 && item.desc.length > 0);
  }
});
