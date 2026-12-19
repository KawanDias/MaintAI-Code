const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { analyzeOrder } = require('../../srv/engine/risk.engine');

test('seeded data exposes a complete maintenance workflow', () => {
  const dataDirectory = path.join(__dirname, '..', '..', 'db', 'data');
  const orderCsv = fs.readFileSync(path.join(dataDirectory, 'maintai-MaintenanceOrders.csv'), 'utf8');
  const itemCsv = fs.readFileSync(path.join(dataDirectory, 'maintai-MaintenanceItems.csv'), 'utf8');
  const stockCsv = fs.readFileSync(path.join(dataDirectory, 'maintai-Stock.csv'), 'utf8');

  assert.match(orderCsv, /MO-1005/);
  assert.match(itemCsv, /MO-1005,MAT-104/);
  assert.match(stockCsv, /MAT-104/);

  const analysis = analyzeOrder(
    { ID: 'MO-1005', plannedDate: '2026-12-21' },
    { ID: 'EQ-001', criticality: 'CRITICAL' },
    [{ material_ID: 'MAT-104', requiredQuantity: 2, materialDescription: 'Pressure sensor' }],
    [],
    [{ material_ID: 'MAT-104', expectedDate: '2027-01-05' }]
  );

  assert.equal(analysis.riskLevel, 'CRITICAL');
  assert.equal(analysis.shortages[0].missingQuantity, 2);
  assert.equal(analysis.recommendedActions.length > 0, true);
});