const cds = require('@sap/cds');
const { analyzeOrder, analyzePortfolio } = require('./engine/risk.engine');
const { normalizeLanguage, translate } = require('./engine/i18n');

function requestLanguage(req) {
  const acceptLanguage = req.headers && req.headers['accept-language'];
  return normalizeLanguage(acceptLanguage);
}

async function loadAnalysisData(tx) {
  const [
    orders,
    equipment,
    items,
    stockRows,
    reservations,
    purchaseOrders,
    replenishments,
    suppliers,
    materials
  ] = await Promise.all([
    tx.run(SELECT.from('maintai.MaintenanceOrders')),
    tx.run(SELECT.from('maintai.Equipment')),
    tx.run(SELECT.from('maintai.MaintenanceItems')),
    tx.run(SELECT.from('maintai.Stock')),
    tx.run(SELECT.from('maintai.Reservations')),
    tx.run(SELECT.from('maintai.PurchaseOrders')),
    tx.run(SELECT.from('maintai.Replenishments')),
    tx.run(SELECT.from('maintai.Suppliers')),
    tx.run(SELECT.from('maintai.Materials'))
  ]);
  const descriptions = new Map(materials.map(material => [material.ID, material.description]));
  const enrichedItems = items.map(item => ({
    ...item,
    materialDescription: descriptions.get(item.material_ID) || null
  }));

  return {
    orders,
    equipment,
    items: enrichedItems,
    stockRows,
    reservations,
    replenishments: purchaseOrders.length ? purchaseOrders : replenishments,
    suppliers
  };
}

function toAnalysisResponse(analysis) {
  return {
    orderID: analysis.orderID,
    riskLevel: analysis.riskLevel,
    riskBand: analysis.riskBand,
    riskScore: analysis.riskScore,
    isHiddenRisk: analysis.isHiddenRisk,
    explanation: analysis.explanation,
    factors: JSON.stringify(analysis.factors),
    affectedMaterials: JSON.stringify(analysis.affectedMaterials),
    reservationConflicts: JSON.stringify(analysis.reservationConflicts),
    recommendations: JSON.stringify(analysis.recommendations),
    recommendedActions: JSON.stringify(analysis.recommendedActions)
  };
}

async function recordAnalysisResults(tx, analyses) {
  if (!analyses.length) return;
  await tx.run(INSERT.into('maintai.AnalysisResults').entries(analyses.map(analysis => ({
    ID: cds.utils.uuid(),
    order_ID: analysis.orderID,
    riskScore: analysis.riskScore,
    riskLevel: analysis.riskLevel,
    riskBand: analysis.riskBand,
    isHiddenRisk: analysis.isHiddenRisk,
    explanation: analysis.explanation,
    recommendedAction: JSON.stringify(analysis.recommendations),
    analyzedAt: new Date().toISOString()
  }))));
}

module.exports = cds.service.impl(function () {
  this.before('CREATE', 'Stock', async req => {
    const physicalQuantity = Number(req.data.physicalQuantity);
    const reservedQuantity = Number(req.data.reservedQuantity || 0);
    if (
      !Number.isFinite(physicalQuantity) ||
      !Number.isFinite(reservedQuantity) ||
      physicalQuantity < 0 ||
      reservedQuantity < 0 ||
      reservedQuantity > physicalQuantity
    ) {
      return req.reject(400, translate(requestLanguage(req), 'invalidStock'));
    }
    req.data.unrestrictedQuantity = physicalQuantity - reservedQuantity;
  });

  this.before('CREATE', 'Reservations', async req => {
    const quantity = Number(req.data.quantity);
    if (!req.data.material_ID || !Number.isFinite(quantity) || quantity <= 0) {
      return req.reject(400, translate(requestLanguage(req), 'reservationRequired'));
    }

    const tx = cds.tx(req);
    const stockRows = await tx.run(
      SELECT.from('maintai.Stock')
        .where({ material_ID: req.data.material_ID })
        .orderBy('ID')
    );
    let remainingQuantity = quantity;

    for (const stock of stockRows) {
      const physicalQuantity = Number(stock.physicalQuantity || 0);
      const reservedQuantity = Number(stock.reservedQuantity || 0);
      const unrestrictedQuantity = stock.unrestrictedQuantity === null ||
        stock.unrestrictedQuantity === undefined
        ? Math.max(0, physicalQuantity - reservedQuantity)
        : Number(stock.unrestrictedQuantity);
      const allocatedQuantity = Math.min(unrestrictedQuantity, remainingQuantity);
      if (allocatedQuantity <= 0) continue;

      await tx.run(
        UPDATE('maintai.Stock')
          .set({
            reservedQuantity: reservedQuantity + allocatedQuantity,
            unrestrictedQuantity: unrestrictedQuantity - allocatedQuantity
          })
          .where({ ID: stock.ID })
      );
      remainingQuantity -= allocatedQuantity;
      if (remainingQuantity <= 0) break;
    }

    if (remainingQuantity > 0) {
      return req.reject(409, translate(requestLanguage(req), 'reservationExceedsStock'));
    }
  });

  this.before('DELETE', 'Reservations', async req => {
    const tx = cds.tx(req);
    const reservationID = req.data.ID || (req.params[0] && req.params[0].ID);
    if (!reservationID) {
      return req.reject(400, translate(requestLanguage(req), 'reservationIDRequired'));
    }
    const reservation = await tx.run(
      SELECT.one.from('maintai.Reservations').where({ ID: reservationID })
    );
    if (!reservation) return;

    const stockRows = await tx.run(
      SELECT.from('maintai.Stock')
        .where({ material_ID: reservation.material_ID })
        .orderBy('ID')
    );
    let remainingQuantity = Number(reservation.quantity || 0);

    for (const stock of stockRows) {
      const reservedQuantity = Number(stock.reservedQuantity || 0);
      const releasedQuantity = Math.min(reservedQuantity, remainingQuantity);
      if (releasedQuantity <= 0) continue;

      const physicalQuantity = Number(stock.physicalQuantity || 0);
      const unrestrictedQuantity = stock.unrestrictedQuantity === null ||
        stock.unrestrictedQuantity === undefined
        ? Math.max(0, physicalQuantity - reservedQuantity)
        : Number(stock.unrestrictedQuantity);
      await tx.run(
        UPDATE('maintai.Stock')
          .set({
            reservedQuantity: reservedQuantity - releasedQuantity,
            unrestrictedQuantity: Math.min(
              physicalQuantity - reservedQuantity + releasedQuantity,
              unrestrictedQuantity + releasedQuantity
            )
          })
          .where({ ID: stock.ID })
      );
      remainingQuantity -= releasedQuantity;
      if (remainingQuantity <= 0) break;
    }

    if (remainingQuantity > 0) {
      return req.reject(409, translate(requestLanguage(req), 'reservationStockMismatch'));
    }
  });

  this.before('UPDATE', 'Reservations', req =>
    req.reject(405, translate(requestLanguage(req), 'reservationUpdateUnsupported'))
  );

  this.on('analyzeOrder', async req => {
    const orderID = req.data.orderID;
    if (!orderID) req.reject(400, translate(requestLanguage(req), 'orderIDRequired'));

    const tx = cds.tx(req);
    const data = await loadAnalysisData(tx);
    const order = data.orders.find(candidate => candidate.ID === orderID);
    if (!order) {
      req.reject(404, translate(requestLanguage(req), 'orderNotFound', { orderID }));
    }

    const equipmentById = new Map(data.equipment.map(row => [row.ID, row]));
    const suppliersById = new Map(data.suppliers.map(row => [row.ID, row]));
    const equipment = equipmentById.get(order.equipment_ID);
    const analysis = analyzeOrder(
      order,
      equipment,
      data.items.filter(item => item.order_ID === orderID),
      data.stockRows,
      data.replenishments,
      {
        reservations: data.reservations,
        orders: data.orders,
        equipmentById,
        suppliersById,
        language: requestLanguage(req)
      }
    );
    await recordAnalysisResults(tx, [analysis]);
    return toAnalysisResponse(analysis);
  });

  this.on('analyzePortfolio', async req => {
    const tx = cds.tx(req);
    const data = await loadAnalysisData(tx);
    const portfolio = analyzePortfolio({
      ...data,
      language: requestLanguage(req)
    });
    await recordAnalysisResults(tx, portfolio.orderAnalyses);
    return {
      orderAnalyses: JSON.stringify(portfolio.orderAnalyses),
      topMaterialsOffenders: JSON.stringify(portfolio.topMaterialsOffenders)
    };
  });
});
