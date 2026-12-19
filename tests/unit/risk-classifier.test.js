const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyRisk } = require('../../srv/engine/risk-classifier');

test('classifies complete availability as low', () => {
  const result = classifyRisk({
    plannedDate: '2026-12-20',
    equipmentCriticality: 'MEDIUM',
    shortages: []
  });
  assert.equal(result.riskLevel, 'LOW');
});

test('replenishment on maintenance date is not late', () => {
  const result = classifyRisk({
    plannedDate: '2026-12-20',
    equipmentCriticality: 'MEDIUM',
    shortages: [{ expectedDeliveryDate: '2026-12-20' }]
  });
  assert.equal(result.riskLevel, 'MODERATE');
});

test('missing replenishment is high', () => {
  const result = classifyRisk({
    plannedDate: '2026-12-20',
    equipmentCriticality: 'MEDIUM',
    shortages: [{ expectedDeliveryDate: null }]
  });
  assert.equal(result.riskLevel, 'HIGH');
});

test('late replenishment for critical equipment is critical', () => {
  const result = classifyRisk({
    plannedDate: '2026-12-20',
    equipmentCriticality: 'CRITICAL',
    shortages: [{ expectedDeliveryDate: '2026-12-30' }]
  });
  assert.equal(result.riskLevel, 'CRITICAL');
});