import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SIDEBAR_TAB_ORDER,
  resolveSidebarTabForKey,
} from '../src/components/ClassroomSidebar';
import { stepSearchActiveIndex } from '../src/components/SearchModal';

describe('ClassroomSidebar WAI-ARIA tablist & empty states (USE-4)', () => {
  it('wraps ArrowLeft/ArrowRight and jumps Home/End across all 5 sidebar tabs', () => {
    assert.deepEqual(SIDEBAR_TAB_ORDER, ['chapters', 'events', 'units', 'layers', 'legend']);
    assert.equal(resolveSidebarTabForKey('chapters', 'ArrowRight'), 'events');
    assert.equal(resolveSidebarTabForKey('legend', 'ArrowRight'), 'chapters');
    assert.equal(resolveSidebarTabForKey('chapters', 'ArrowLeft'), 'legend');
    assert.equal(resolveSidebarTabForKey('units', 'ArrowLeft'), 'events');
    assert.equal(resolveSidebarTabForKey('layers', 'Home'), 'chapters');
    assert.equal(resolveSidebarTabForKey('events', 'End'), 'legend');
    assert.equal(resolveSidebarTabForKey('chapters', 'Enter'), null);
  });

  it('wires tabpanel ARIA linkage and 0-result filter reset affordances in ClassroomSidebar', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    for (const id of SIDEBAR_TAB_ORDER) {
      assert.ok(src.includes(`id="sidebar-tab-${id}"`), `Missing tab id for ${id}`);
      assert.ok(src.includes(`aria-controls="sidebar-panel-${id}"`), `Missing aria-controls for ${id}`);
      assert.ok(src.includes(`id="sidebar-panel-${id}"`), `Missing tabpanel id for ${id}`);
      assert.ok(src.includes(`aria-labelledby="sidebar-tab-${id}"`), `Missing aria-labelledby for ${id}`);
    }
    assert.match(src, /Reset Event Filters/);
    assert.match(src, /Reset OOB Filters/);
  });
});

describe('SearchModal keyboard navigation, listbox ARIA & Help close label (USE-4)', () => {
  it('steps search result indices cleanly with wraparound and Home/End support', () => {
    assert.equal(stepSearchActiveIndex(0, 5, 'ArrowDown'), 1);
    assert.equal(stepSearchActiveIndex(4, 5, 'ArrowDown'), 0);
    assert.equal(stepSearchActiveIndex(0, 5, 'ArrowUp'), 4);
    assert.equal(stepSearchActiveIndex(2, 5, 'Home'), 0);
    assert.equal(stepSearchActiveIndex(2, 5, 'End'), 4);
    assert.equal(stepSearchActiveIndex(0, 0, 'ArrowDown'), null);
    assert.equal(stepSearchActiveIndex(1, 5, 'a'), null);
  });

  it('keeps active SearchModal item scrolled into view with combobox/listbox ARIA and labels Help modal close button', () => {
    const searchSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/SearchModal.tsx'),
      'utf8'
    );
    assert.match(searchSrc, /scrollIntoView\?\.\(\{ block: 'nearest' \}\)/);
    assert.match(searchSrc, /role="combobox"/);
    assert.match(searchSrc, /aria-activedescendant=/);
    assert.match(searchSrc, /role="listbox"/);
    assert.match(searchSrc, /role="option"/);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /aria-label="Close Teaching Guide"/);
  });
});
