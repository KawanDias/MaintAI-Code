const { normalizeLanguage, translate } = require('./i18n');

function generateRecommendations(risk, shortages, conflicts = [], isHiddenRisk = false, language) {
  const locale = normalizeLanguage(language);
  const actions = new Set();

  if (shortages.length) {
    actions.add(translate(locale, 'verifyWarehouse'));
    actions.add(translate(locale, 'reviewForecast'));
  }

  for (const shortage of shortages) {
    if (!shortage.promisedDeliveryDate) {
      actions.add(translate(locale, 'contactSupplier'));
    }
    if (shortage.isHiddenRisk) {
      actions.add(translate(locale, 'escalateSupplier', { materialID: shortage.materialID }));
    }
  }

  for (const conflict of conflicts) {
    actions.add(translate(locale, 'transfer', {
      quantity: conflict.quantity,
      materialID: conflict.materialID,
      fromOrderID: conflict.fromOrderID,
      toOrderID: conflict.toOrderID,
      purchaseOrderID: conflict.purchaseOrderID,
      adjustedDate: conflict.adjustedDeliveryDate,
      coverageDays: conflict.coverageDays
    }));
  }

  if (['HIGH', 'CRITICAL'].includes(risk.riskLevel)) {
    actions.add(translate(locale, 'reviewSchedule'));
  }

  if (isHiddenRisk) {
    actions.add(translate(locale, 'reassessHiddenRisk'));
  }

  if (shortages.length) {
    actions.add(translate(locale, 'evaluateSubstitution'));
  }
  return Array.from(actions);
}

module.exports = { generateRecommendations };
