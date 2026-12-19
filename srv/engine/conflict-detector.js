const { addDays, daysBetween } = require('./date-utils');

function getId(row, association, legacy) {
  return row[`${association}_ID`] || row[`${association}Id`] || row[legacy] || null;
}

function criticalityRank(value) {
  const level = String(value || '').toUpperCase();
  if (['A', 'HIGH', 'CRITICAL'].includes(level)) return 3;
  if (['B', 'MEDIUM'].includes(level)) return 2;
  return 1;
}

function detectReservationConflicts({
  order,
  shortages,
  reservations = [],
  orders = [],
  equipmentById = new Map(),
  replenishments = [],
  suppliersById = new Map(),
  safetyMarginDays = 0
}) {
  const orderById = new Map(orders.map(candidate => [candidate.ID, candidate]));
  const targetEquipment = equipmentById.get(getId(order, 'equipment', 'equipment'));
  const targetRank = criticalityRank(targetEquipment && targetEquipment.criticality);
  const conflicts = [];

  for (const shortage of shortages) {
    const materialReservations = reservations.filter(reservation =>
      getId(reservation, 'material', 'material') === shortage.materialID
    );

    for (const reservation of materialReservations) {
      const donorOrderID = getId(reservation, 'order', 'order');
      if (!donorOrderID || donorOrderID === order.ID) continue;

      const donorOrder = orderById.get(donorOrderID);
      if (!donorOrder || !donorOrder.plannedDate) continue;
      const donorEquipment = equipmentById.get(getId(donorOrder, 'equipment', 'equipment'));
      if (criticalityRank(donorEquipment && donorEquipment.criticality) >= targetRank) continue;
      if (daysBetween(order.plannedDate, donorOrder.plannedDate) <= 0) continue;

      const purchaseOrder = replenishments
        .filter(row => getId(row, 'material', 'material') === shortage.materialID)
        .map(row => {
          const promisedDate = row.promisedDeliveryDate || row.expectedDate;
          const supplierID = getId(row, 'supplier', 'supplier');
          const adjustedDate = addDays(
            promisedDate,
            suppliersById.get(supplierID)?.avgDelayDays || 0
          );
          return { row, promisedDate, adjustedDate };
        })
        .filter(candidate =>
          candidate.adjustedDate &&
          candidate.adjustedDate <= addDays(donorOrder.plannedDate, -safetyMarginDays)
        )
        .sort((left, right) => left.adjustedDate.localeCompare(right.adjustedDate));

      if (!purchaseOrder.length) continue;

      const reservedQuantity = Math.max(0, Number(reservation.quantity || reservation.reservedQuantity || 0));
      const transferableQuantity = Math.min(shortage.missingQuantity, reservedQuantity);
      if (!transferableQuantity) continue;

      conflicts.push({
        materialID: shortage.materialID,
        fromOrderID: donorOrderID,
        toOrderID: order.ID,
        donorCriticality: donorEquipment ? donorEquipment.criticality : null,
        donorPlannedDate: donorOrder.plannedDate,
        quantity: transferableQuantity,
        purchaseOrderID: purchaseOrder[0].row.ID,
        promisedDeliveryDate: purchaseOrder[0].promisedDate,
        adjustedDeliveryDate: purchaseOrder[0].adjustedDate,
        coverageDays: daysBetween(purchaseOrder[0].adjustedDate, donorOrder.plannedDate)
      });
    }
  }

  return conflicts;
}

module.exports = { criticalityRank, detectReservationConflicts };
