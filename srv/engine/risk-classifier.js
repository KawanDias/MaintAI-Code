const { addDays, daysBetween } = require('./date-utils');
const { criticalityRank } = require('./conflict-detector');
const { normalizeLanguage, translate } = require('./i18n');

const SEVERITY_WEIGHT = 40;
const DEADLINE_WEIGHT = 40;
const MAX_LATE_DAYS_FOR_FULL_PRESSURE = 10;

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function classifyRisk({
  plannedDate,
  equipmentCriticality,
  shortages,
  safetyMarginDays = 0,
  language = 'pt-BR'
}) {
  const locale = normalizeLanguage(language);
  if (!shortages.length) {
    return {
      riskScore: 0,
      riskLevel: 'LOW',
      riskBand: translate(locale, 'noRisk'),
      explanation: translate(locale, 'baseline'),
      factors: []
    };
  }

  const rank = criticalityRank(equipmentCriticality);
  const equipmentWeight = rank === 3 ? 1 : rank === 2 ? 0.75 : 0.5;
  const adjustedDeadline = addDays(plannedDate, -safetyMarginDays);
  const factors = shortages.map(shortage => {
    const hasQuantityInfo =
      shortage.requiredQuantity !== undefined ||
      shortage.missingQuantity !== undefined;
    const requiredQuantity = Math.max(0, Number(shortage.requiredQuantity || 0));
    const missingQuantity = Math.max(0, Number(shortage.missingQuantity || 0));
    const shortageRatio = hasQuantityInfo
      ? requiredQuantity
        ? clamp(missingQuantity / requiredQuantity, 0, 1)
        : 0
      : 1;
    const deliveryDate = shortage.adjustedDeliveryDate || shortage.expectedDeliveryDate;
    const lateDays = deliveryDate && adjustedDeadline
      ? Math.max(0, daysBetween(adjustedDeadline, deliveryDate))
      : 10;
    const deadlinePressure = clamp(lateDays / MAX_LATE_DAYS_FOR_FULL_PRESSURE, 0, 1);
    const reallocatableQuantity = Math.min(
      missingQuantity,
      Math.max(0, Number(shortage.reallocatableQuantity || 0))
    );
    const mitigation = missingQuantity
      ? 1 - (reallocatableQuantity / missingQuantity) * 0.5
      : 1;
    const severityPoints = Math.round(shortageRatio * SEVERITY_WEIGHT);
    const deadlinePoints = Math.round(deadlinePressure * DEADLINE_WEIGHT);
    const riskScore = Math.round(
      (severityPoints + deadlinePoints) * equipmentWeight * mitigation
    );

    return {
      materialID: shortage.materialID,
      requiredQuantity,
      missingQuantity,
      shortageRatio: Number(shortageRatio.toFixed(2)),
      severityPoints,
      adjustedDeliveryDate: deliveryDate || null,
      safeDeadline: adjustedDeadline,
      lateDays,
      deadlinePressure: Number(deadlinePressure.toFixed(2)),
      deadlinePoints,
      equipmentCriticality,
      equipmentWeight,
      reallocatableQuantity,
      mitigation: Number(mitigation.toFixed(2)),
      riskScore
    };
  });

  const riskScore = Math.max(...factors.map(factor => factor.riskScore));
  let riskLevel = 'LOW';
  let bandKey = 'low';
  if (riskScore >= 75) {
    riskLevel = 'CRITICAL';
    bandKey = 'critical';
  } else if (riskScore >= 50) {
    riskLevel = 'HIGH';
    bandKey = 'high';
  } else if (riskScore >= 20) {
    riskLevel = 'MODERATE';
    bandKey = 'moderate';
  }
  const riskBand = translate(locale, bandKey);

  const limitingFactor = factors.reduce((highest, factor) =>
    factor.riskScore > highest.riskScore ? factor : highest
  );
  const explanation = [
    translate(locale, 'scoreIntro', { score: riskScore, band: riskBand }),
    translate(locale, 'scoreMaterial', {
      materialID: limitingFactor.materialID,
      missing: limitingFactor.missingQuantity,
      required: limitingFactor.requiredQuantity,
      percentage: Math.round(limitingFactor.shortageRatio * 100)
    }),
    translate(locale, 'scoreDeadline', {
      points: limitingFactor.deadlinePoints,
      weight: DEADLINE_WEIGHT,
      criticality: limitingFactor.equipmentCriticality || translate(locale, 'unknownCriticality'),
      criticalityWeight: limitingFactor.equipmentWeight
    }),
    limitingFactor.reallocatableQuantity
      ? translate(locale, 'mitigated', { quantity: limitingFactor.reallocatableQuantity })
      : translate(locale, 'noMitigation')
  ].join(' ');

  return { riskScore, riskLevel, riskBand, explanation, factors };
}

module.exports = {
  DEADLINE_WEIGHT,
  MAX_LATE_DAYS_FOR_FULL_PRESSURE,
  SEVERITY_WEIGHT,
  classifyRisk
};
