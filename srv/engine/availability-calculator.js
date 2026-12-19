const { addDays } = require('./date-utils');

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function adjustDeliveryDate(promisedDeliveryDate, supplier) {
  const averageDelayDays = Math.max(0, toNumber(supplier && supplier.avgDelayDays));
  return {
    promisedDeliveryDate: promisedDeliveryDate || null,
    averageDelayDays,
    adjustedDeliveryDate: promisedDeliveryDate
      ? addDays(promisedDeliveryDate, averageDelayDays)
      : null
  };
}

function calculateAvailability(requiredQuantity, stockRows = []) {
  const physicalQuantity = stockRows.reduce(
    (total, row) => total + toNumber(row.physicalQuantity),
    0
  );
  const reservedQuantity = stockRows.reduce(
    (total, row) => total + toNumber(row.reservedQuantity),
    0
  );
  const explicitUnrestrictedQuantity = stockRows.some(row =>
    row.unrestrictedQuantity !== undefined && row.unrestrictedQuantity !== null
  );
  const availableQuantity = Math.max(0, explicitUnrestrictedQuantity
    ? stockRows.reduce((total, row) => total + toNumber(
      row.unrestrictedQuantity === undefined || row.unrestrictedQuantity === null
        ? toNumber(row.physicalQuantity) - toNumber(row.reservedQuantity)
        : row.unrestrictedQuantity
    ), 0)
    : physicalQuantity - reservedQuantity);
  const required = toNumber(requiredQuantity);
  const missingQuantity = Math.max(0, required - availableQuantity);

  return {
    physicalQuantity,
    reservedQuantity,
    availableQuantity,
    requiredQuantity: required,
    missingQuantity
  };
}

module.exports = { adjustDeliveryDate, calculateAvailability };