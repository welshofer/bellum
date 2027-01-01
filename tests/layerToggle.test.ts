import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { LAYER_ITEMS, LayerToggleItem } from '../src/components/ClassroomSidebar';
import { ensureLayerForEntity } from '../src/utils/hudLayout';
import { BATTLE_EVENTS } from '../src/data/operations';
import { MILITARY_UNITS } from '../src/data/units';
import { FORTIFICATIONS } from '../src/data/fortifications';
import { PACIFIC_ISLAND_NODES } from '../src/data/pacificIslands';
import { TACTICAL_LANDMARKS } from '../src/data/terrainAndTactical';
import { POSTWAR_ZONES } from '../src/data/frontlines';
import { COUNTRIES } from '../src/data/countries';
import { AIR_OPERATIONS, NAVAL_ROUTES } from '../src/data/operations';
import { LayerVisibility } from '../src/types/ww2';
import { shouldShowBattleLabelPill } from '../src/map/drawEntities';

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

test('ensureLayerForEntity reveals hidden entity layers immutably and preserves reference equality when visible (FUNC-31)', () => {
  const allOff: LayerVisibility = {
    political: false,
    occupationShading: false,
    frontlines: false,
    units: false,
    arrows: false,
    fortifications: false,
    airWar: false,
    navalWar: false,
    battles: false,
    ukBuildup: false,
    geography: false,
    seasons: false,
    labels: false,
  };
  const allOn: LayerVisibility = {
    political: true,
    occupationShading: true,
    frontlines: true,
    units: true,
    arrows: true,
    fortifications: true,
    airWar: true,
    navalWar: true,
    battles: true,
    ukBuildup: true,
    geography: true,
    seasons: true,
    labels: true,
  };

  assert.equal(ensureLayerForEntity(allOff, { kind: 'battle', data: BATTLE_EVENTS[0] }).battles, true);
  assert.equal(ensureLayerForEntity(allOff, { kind: 'unit', data: MILITARY_UNITS[0] }).units, true);
  assert.equal(ensureLayerForEntity(allOff, { kind: 'fortification', data: FORTIFICATIONS[0] }).fortifications, true);
  assert.equal(ensureLayerForEntity(allOff, { kind: 'air', data: AIR_OPERATIONS[0] }).airWar, true);
  assert.equal(ensureLayerForEntity(allOff, { kind: 'naval', data: NAVAL_ROUTES[0] }).navalWar, true);
  const islLayers = ensureLayerForEntity(allOff, { kind: 'island', data: PACIFIC_ISLAND_NODES[0] });
  assert.equal(islLayers.frontlines, true);
  assert.equal(islLayers.labels, true);
  assert.equal(ensureLayerForEntity(allOff, { kind: 'landmark', data: TACTICAL_LANDMARKS[0] }).labels, true);
  const pzLayers = ensureLayerForEntity(allOff, { kind: 'postwar_zone', data: POSTWAR_ZONES[0] });
  assert.equal(pzLayers.political, true);
  assert.equal(pzLayers.labels, true);
  assert.equal(ensureLayerForEntity(allOff, { kind: 'country', data: COUNTRIES[0] }).political, true);

  // Negative controls: strict reference equality when already enabled or entity is null
  assert.equal(ensureLayerForEntity(allOn, { kind: 'battle', data: BATTLE_EVENTS[0] }), allOn);
  assert.equal(ensureLayerForEntity(allOff, null), allOff);

  // Branch-aware unit layer activation (Loop 253): naval & air units require navalWar/airWar alongside units
  const groundUnit = MILITARY_UNITS.find((u) => u.branch === 'infantry' || u.branch === 'panzer')!;
  const carrierUnit = MILITARY_UNITS.find((u) => u.branch === 'carrier')!;
  const subUnit = MILITARY_UNITS.find((u) => u.branch === 'submarine' || u.branch === 'uboat')!;
  const airUnit = MILITARY_UNITS.find((u) => u.branch === 'bomber' || u.branch === 'fighter')!;
  assert.ok(groundUnit && carrierUnit && subUnit && airUnit);

  const groundRes = ensureLayerForEntity(allOff, { kind: 'unit', data: groundUnit });
  assert.equal(groundRes.units, true);
  assert.equal(groundRes.navalWar, false, 'Ground unit must not enable navalWar');
  assert.equal(groundRes.airWar, false, 'Ground unit must not enable airWar');

  const carrierRes = ensureLayerForEntity(allOff, { kind: 'unit', data: carrierUnit });
  assert.equal(carrierRes.units, true);
  assert.equal(carrierRes.navalWar, true);
  assert.equal(carrierRes.airWar, false);

  const subRes = ensureLayerForEntity(allOff, { kind: 'unit', data: subUnit });
  assert.equal(subRes.units, true);
  assert.equal(subRes.navalWar, true);

  const airRes = ensureLayerForEntity(allOff, { kind: 'unit', data: airUnit });
  assert.equal(airRes.units, true);
  assert.equal(airRes.airWar, true);
  assert.equal(airRes.navalWar, false);

  // Referential identity preserved when both required layers are already enabled
  assert.equal(ensureLayerForEntity(allOn, { kind: 'unit', data: carrierUnit }), allOn);
  assert.equal(ensureLayerForEntity(allOn, { kind: 'unit', data: airUnit }), allOn);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok((appSrc.match(/ensureLayerForEntity\(/g) || []).length >= 6);
  assert.match(appSrc, /onJumpDirectDate=\{\(isoDate\) => \{[\s\S]{0,120}setTrackedUnitId\(null\);/);
});

test('gates non-selected battle label pills and priority reservations on Map Labels toggle (Loop 294)', () => {
  // With Map Labels off: non-selected active battles hide pills; selected active battle stays labeled
  assert.equal(shouldShowBattleLabelPill(true, false, 1.0, false), false);
  assert.equal(shouldShowBattleLabelPill(true, true, 1.0, false), true);
  assert.equal(shouldShowBattleLabelPill(true, true, 0.2, false), true);
  assert.equal(shouldShowBattleLabelPill(false, true, 1.0, false), false);

  // Negative controls: default labelsEnabled=true preserves spotlight gating
  assert.equal(shouldShowBattleLabelPill(true, false, 1.0), true);
  assert.equal(shouldShowBattleLabelPill(true, false, 0.5, true), true);
  assert.equal(shouldShowBattleLabelPill(true, false, 0.2, true), false);
  assert.equal(shouldShowBattleLabelPill(false, false, 1.0, true), false);

  const entSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawEntities.ts'), 'utf8');
  assert.match(entSrc, /labelsEnabled\?: boolean;/);
  assert.match(entSrc, /shouldShowBattleLabelPill\(drawList\[i\]\.active, drawList\[i\]\.isSelected, drawList\[i\]\.spotAlpha, labelsEnabled\)/);

  const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
  assert.match(mapSrc, /const shouldReservePill = isBattleSel \|\| \(ly\.labels && item\.battle\.importance >= 2 && spotAlpha >= 0\.5\);/);
  assert.match(mapSrc, /drawBattleMarkers\(\{[\s\S]*?labelsEnabled:\s*ly\.labels,/);
});
