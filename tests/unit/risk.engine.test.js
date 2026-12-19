const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeOrder, analyzePortfolio } = require('../../srv/engine/risk.engine');

test('analyzes reserved stock and missing replenishment', () => {
  const result = analyzeOrder(
    { ID: 'MO-TEST', plannedDate: '2026-12-20' },
    { ID: 'EQ-TEST', criticality: 'CRITICAL' },
    [{ ID: 'MI-TEST', material_ID: 'MAT-104', requiredQuantity: 2, materialDescription: 'Sensor' }],
    [{ material_ID: 'MAT-104', physicalQuantity: 0, reservedQuantity: 0 }],
    []
  );

  assert.equal(result.riskLevel, 'CRITICAL');
  assert.equal(result.shortages[0].missingQuantity, 2);
  assert.equal(result.recommendedActions.includes('Contatar o fornecedor para confirmar a data de entrega'), true);
});

test('returns low risk when every required quantity is available', () => {
  const result = analyzeOrder(
    { ID: 'MO-TEST', plannedDate: '2026-12-20' },
    { ID: 'EQ-TEST', criticality: 'MEDIUM' },
    [{ ID: 'MI-TEST', material_ID: 'MAT-100', requiredQuantity: 3 }],
    [{ material_ID: 'MAT-100', physicalQuantity: 5, reservedQuantity: 1 }],
    []
  );

  assert.equal(result.riskLevel, 'LOW');
  assert.equal(result.riskScore, 0);
  assert.equal(result.riskBand, 'SEM RISCO');
  assert.equal(result.shortages.length, 0);
});

test('flags a hidden supplier risk when the adjusted delivery misses the order date', () => {
  const result = analyzeOrder(
    { ID: 'MO-HIDDEN', plannedDate: '2027-01-10' },
    { ID: 'EQ-A', criticality: 'A' },
    [{ material_ID: 'MAT-X', requiredQuantity: 5 }],
    [],
    [{ ID: 'PO-X', material_ID: 'MAT-X', supplier_ID: 'SUP-X', quantity: 5, promisedDeliveryDate: '2027-01-08' }],
    { suppliersById: new Map([['SUP-X', { avgDelayDays: 6, onTimeDeliveryRate: 0.6 }]]) }
  );

  assert.equal(result.isHiddenRisk, true);
  assert.equal(result.affectedMaterials[0].adjustedDeliveryDate, '2027-01-14');
  assert.equal(result.riskScore > 0, true);
  assert.match(result.explanation, /Risco oculto/);
});

test('recommends planner-approved reservation transfer when adjusted replenishment covers donor order', () => {
  const targetOrder = { ID: 'MO-A', equipment_ID: 'EQ-A', plannedDate: '2026-12-20' };
  const donorOrder = { ID: 'MO-C', equipment_ID: 'EQ-C', plannedDate: '2027-01-09' };
  const result = analyzeOrder(
    targetOrder,
    { ID: 'EQ-A', criticality: 'A' },
    [{ material_ID: 'MAT-X', requiredQuantity: 1 }],
    [],
    [{
      ID: 'PO-X',
      material_ID: 'MAT-X',
      supplier_ID: 'SUP-X',
      promisedDeliveryDate: '2026-12-28'
    }],
    {
      orders: [targetOrder, donorOrder],
      equipmentById: new Map([
        ['EQ-A', { ID: 'EQ-A', criticality: 'A' }],
        ['EQ-C', { ID: 'EQ-C', criticality: 'C' }]
      ]),
      suppliersById: new Map([['SUP-X', { avgDelayDays: 0 }]]),
      reservations: [{
        ID: 'RSV-X',
        order_ID: 'MO-C',
        material_ID: 'MAT-X',
        quantity: 1
      }]
    }
  );

  assert.equal(result.reservationConflicts.length, 1);
  assert.equal(result.reservationConflicts[0].quantity, 1);
  const transferRecommendation = result.recommendations.find(action => /transfer/i.test(action));
  assert.match(transferRecommendation, /MO-C/);
  assert.match(transferRecommendation, /MO-A/);
  assert.match(transferRecommendation, /2026-12-28/);
});

test('ranks a shared shortage blocking three orders as a material offender', () => {
  const portfolio = analyzePortfolio({
    orders: [
      { ID: 'MO-A', equipment_ID: 'EQ-A', plannedDate: '2027-01-01', status: 'SCHEDULED' },
      { ID: 'MO-B', equipment_ID: 'EQ-B', plannedDate: '2027-01-02', status: 'SCHEDULED' },
      { ID: 'MO-C', equipment_ID: 'EQ-C', plannedDate: '2027-01-03', status: 'SCHEDULED' }
    ],
    equipment: [
      { ID: 'EQ-A', criticality: 'A' },
      { ID: 'EQ-B', criticality: 'C' },
      { ID: 'EQ-C', criticality: 'C' }
    ],
    items: [
      { order_ID: 'MO-A', material_ID: 'MAT-X', requiredQuantity: 2 },
      { order_ID: 'MO-B', material_ID: 'MAT-X', requiredQuantity: 2 },
      { order_ID: 'MO-C', material_ID: 'MAT-X', requiredQuantity: 2 }
    ]
  });

  assert.equal(portfolio.topMaterialsOffenders[0].materialID, 'MAT-X');
  assert.equal(portfolio.topMaterialsOffenders[0].blockedOrders, 3);
  assert.equal(portfolio.topMaterialsOffenders[0].blockedOrderIDs.includes('MO-A'), true);
  assert.equal(portfolio.topMaterialsOffenders[0].affectedCriticalityWeight, 5);
});

test('excludes a shortage covered before the operational safe deadline from blocked-order ranking', () => {
  const portfolio = analyzePortfolio({
    orders: [
      { ID: 'MO-ON-TIME', equipment_ID: 'EQ-A', plannedDate: '2027-01-20', status: 'SCHEDULED' }
    ],
    equipment: [{ ID: 'EQ-A', criticality: 'A' }],
    items: [{ order_ID: 'MO-ON-TIME', material_ID: 'MAT-X', requiredQuantity: 1 }],
    replenishments: [{
      ID: 'PO-X',
      material_ID: 'MAT-X',
      supplier_ID: 'SUP-X',
      promisedDeliveryDate: '2027-01-10'
    }],
    suppliers: [{ ID: 'SUP-X', avgDelayDays: 0 }]
  });

  assert.equal(portfolio.orderAnalyses[0].shortages[0].isBlocking, false);
  assert.equal(portfolio.topMaterialsOffenders.length, 0);
});

test('returns English risk explanations and recommendations when requested', () => {
  const result = analyzeOrder(
    { ID: 'MO-EN', plannedDate: '2027-01-10' },
    { ID: 'EQ-A', criticality: 'A' },
    [{ material_ID: 'MAT-X', requiredQuantity: 2 }],
    [],
    [],
    { language: 'en' }
  );

  assert.equal(result.riskBand, 'CRITICAL');
  assert.match(result.explanation, /Largest factor/);
  assert.equal(
    result.recommendations.includes('Contact the supplier to confirm the delivery date'),
    true
  );
});