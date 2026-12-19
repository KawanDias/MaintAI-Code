const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateAvailability } = require('../../srv/engine/availability-calculator');

test('subtracts reservations from physical inventory', () => {
  const result = calculateAvailability(5, [
    { physicalQuantity: 8, reservedQuantity: 3 }
  ]);
  assert.equal(result.availableQuantity, 5);
  assert.equal(result.missingQuantity, 0);
});

test('zero stock produces a complete shortage', () => {
  const result = calculateAvailability(4, []);
  assert.equal(result.availableQuantity, 0);
  assert.equal(result.missingQuantity, 4);
});

test('aggregates multiple stock locations', () => {
  const result = calculateAvailability(7, [
    { physicalQuantity: 5, reservedQuantity: 1 },
    { physicalQuantity: 4, reservedQuantity: 2 }
  ]);
  assert.equal(result.availableQuantity, 6);
  assert.equal(result.missingQuantity, 1);
});