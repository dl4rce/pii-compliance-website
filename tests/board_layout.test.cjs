const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const board = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/board-layout.json'), 'utf8'));

test('board perimeter is closed and bores fit the parsed board', () => {
  const outline = board.board.outline;
  for (let i = 0; i < outline.length; i++) {
    const next = outline[(i + 1) % outline.length];
    const end = outline[i].end_mm;
    assert.ok(Math.hypot(end[0] - next.start_mm[0], end[1] - next.start_mm[1]) < .001);
  }
  for (const hole of board.holes) {
    assert.ok(Math.abs(hole.x) + hole.radius < board.board.width / 2);
    assert.ok(Math.abs(hole.y) + hole.radius < board.board.depth / 2);
  }
});

test('component anchors are finite, selected groups have geometry, and underside stays explicit', () => {
  const groups = new Set(board.chips.map(chip => chip.component));
  for (const group of ['soc', 'ddr4', 'ethernet', 'clocks', 'power']) assert.ok(groups.has(group));
  for (const chip of board.chips) {
    for (const field of ['x', 'y', 'width', 'depth', 'height']) assert.ok(Number.isFinite(chip[field]), chip.ref + ':' + field);
    assert.ok(chip.width > 0 && chip.depth > 0 && chip.height > 0);
  }
  const programmer = board.chips.find(chip => chip.ref === 'U16');
  assert.equal(programmer.side, 'bottom');
  assert.ok(programmer.lift < 0);
  assert.ok(board.accuracy.solids.includes('illustrative'));
});
