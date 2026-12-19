const { adjustDeliveryDate, calculateAvailability } = require('./availability-calculator');
const { detectReservationConflicts, criticalityRank } = require('./conflict-detector');
const { generateRecommendations } = require('./recommendation-engine');
const { classifyRisk } = require('./risk-classifier');
const { addDays } = require('./date-utils');
const { normalizeLanguage, translate } = require('./i18n');

const DEFAULT_SAFETY_MARGIN_DAYS = 2;
const CLOSED_ORDER_STATUSES = new Set(['CLOSED', 'COMPLETED', 'CANCELLED', 'CANCELED']);

function getId(row, association, legacy) {
  return row[`${association}_ID`] || row[`${association}Id`] || row[legacy] || null;
}

function analyzeOrder(
  order,
  equipment,
  items,
  stockRows,
  replenishments,
  options = {}
) {
  const {
    reservations = [],
    orders = [],
    equipmentById = new Map(),
    suppliersById = new Map(),
    safetyMarginDays = DEFAULT_SAFETY_MARGIN_DAYS,
    language = 'pt-BR'
  } = options;
  const locale = normalizeLanguage(language);
  const shortages = [];
  const affectedMaterials = [];

  for (const item of items) {
    const materialID = getId(item, 'material', 'material');
    const materialStock = stockRows.filter(row =>
      getId(row, 'material', 'material') === materialID
    );
    const availability = calculateAvailability(item.requiredQuantity, materialStock);
    const materialReplenishments = replenishments
      .filter(row => getId(row, 'material', 'material') === materialID)
      .filter(row => !['CANCELLED', 'CANCELED', 'REJECTED'].includes(String(row.status || '').toUpperCase()))
      .map(row => {
        const supplierID = getId(row, 'supplier', 'supplier');
        const delivery = adjustDeliveryDate(
          row.promisedDeliveryDate || row.expectedDate,
          suppliersById.get(supplierID)
        );
        return { row, supplierID, ...delivery };
      })
      .filter(row => row.adjustedDeliveryDate)
      .sort((left, right) => left.adjustedDeliveryDate.localeCompare(right.adjustedDeliveryDate));
    const replenishment = materialReplenishments[0];
    const promisedDeliveryDate = replenishment ? replenishment.promisedDeliveryDate : null;
    const adjustedDeliveryDate = replenishment ? replenishment.adjustedDeliveryDate : null;
    const safeDeadline = addDays(order.plannedDate, -safetyMarginDays);
    const isHiddenRisk = Boolean(
      availability.missingQuantity > 0 &&
      promisedDeliveryDate &&
      promisedDeliveryDate <= order.plannedDate &&
      adjustedDeliveryDate > order.plannedDate
    );
    const result = {
      materialID,
      description: item.materialDescription || null,
      requiredQuantity: availability.requiredQuantity,
      availableQuantity: availability.availableQuantity,
      physicalQuantity: availability.physicalQuantity,
      reservedQuantity: availability.reservedQuantity,
      missingQuantity: availability.missingQuantity,
      supplierID: replenishment ? replenishment.supplierID : null,
      promisedDeliveryDate,
      adjustedDeliveryDate,
      averageSupplierDelayDays: replenishment ? replenishment.averageDelayDays : 0,
      safeDeadline,
      isBlocking: Boolean(
        availability.missingQuantity > 0 &&
        (!adjustedDeliveryDate || !safeDeadline || adjustedDeliveryDate > safeDeadline)
      ),
      isHiddenRisk
    };

    affectedMaterials.push(result);
    if (availability.missingQuantity > 0) shortages.push(result);
  }

  const conflicts = detectReservationConflicts({
    order,
    shortages,
    reservations,
    orders,
    equipmentById,
    replenishments,
    suppliersById,
    safetyMarginDays
  });
  for (const shortage of shortages) {
    shortage.reallocatableQuantity = conflicts
      .filter(conflict => conflict.materialID === shortage.materialID)
      .reduce((total, conflict) => total + conflict.quantity, 0);
  }
  const isHiddenRisk = shortages.some(shortage => shortage.isHiddenRisk);
  const classification = classifyRisk({
    plannedDate: order.plannedDate,
    equipmentCriticality: equipment ? equipment.criticality : null,
    shortages,
    safetyMarginDays,
    language: locale
  });
  const explanation = isHiddenRisk
    ? `${classification.explanation} ${translate(locale, 'hiddenRisk', {
      promisedDate: shortages.find(shortage => shortage.isHiddenRisk).promisedDeliveryDate,
      adjustedDate: shortages.find(shortage => shortage.isHiddenRisk).adjustedDeliveryDate,
      plannedDate: order.plannedDate
    })}`
    : classification.explanation;
  const recommendedActions = generateRecommendations(
    classification,
    shortages,
    conflicts,
    isHiddenRisk,
    locale
  );

  return {
    orderID: order.ID,
    riskScore: classification.riskScore,
    riskLevel: classification.riskLevel,
    riskBand: classification.riskBand,
    isHiddenRisk,
    explanation,
    factors: classification.factors,
    affectedMaterials,
    shortages,
    reservationConflicts: conflicts,
    recommendations: recommendedActions,
    recommendedActions
  };
}

function analyzePortfolio({
  orders,
  equipment = [],
  items = [],
  stockRows = [],
  replenishments = [],
  reservations = [],
  suppliers = [],
  safetyMarginDays = DEFAULT_SAFETY_MARGIN_DAYS,
  language = 'pt-BR'
}) {
  const locale = normalizeLanguage(language);
  const equipmentById = new Map(equipment.map(row => [row.ID, row]));
  const suppliersById = new Map(suppliers.map(row => [row.ID, row]));
  const activeOrders = orders.filter(order =>
    !CLOSED_ORDER_STATUSES.has(String(order.status || '').toUpperCase())
  );
  const orderAnalyses = activeOrders.map(order => analyzeOrder(
    order,
    equipmentById.get(getId(order, 'equipment', 'equipment')),
    items.filter(item => getId(item, 'order', 'order') === order.ID),
    stockRows,
    replenishments,
    {
      reservations,
      orders: activeOrders,
      equipmentById,
      suppliersById,
      safetyMarginDays,
      language: locale
    }
  ));
  const analysisByOrderID = new Map(orderAnalyses.map(result => [result.orderID, result]));
  const offenderMap = new Map();

  for (const analysis of orderAnalyses) {
    const order = activeOrders.find(candidate => candidate.ID === analysis.orderID);
    const equipmentRecord = equipmentById.get(getId(order, 'equipment', 'equipment'));
    for (const shortage of analysis.shortages) {
      if (!shortage.isBlocking) continue;
      const current = offenderMap.get(shortage.materialID) || {
        materialID: shortage.materialID,
        description: shortage.description,
        blockedOrderIDs: [],
        blockedOrders: 0,
        affectedCriticalityWeight: 0,
        combinedRiskScore: 0
      };
      current.blockedOrderIDs.push(analysis.orderID);
      current.blockedOrders++;
      current.affectedCriticalityWeight += criticalityRank(
        equipmentRecord && equipmentRecord.criticality
      );
      current.combinedRiskScore += analysis.riskScore;
      offenderMap.set(shortage.materialID, current);
    }
  }

  const topMaterialsOffenders = Array.from(offenderMap.values())
    .sort((left, right) =>
      right.blockedOrders - left.blockedOrders ||
      right.affectedCriticalityWeight - left.affectedCriticalityWeight ||
      right.combinedRiskScore - left.combinedRiskScore
    );

  return {
    orderAnalyses,
    topMaterialsOffenders,
    analysisByOrderID
  };
}

module.exports = { analyzeOrder, analyzePortfolio, DEFAULT_SAFETY_MARGIN_DAYS };
