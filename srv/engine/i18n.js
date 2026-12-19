const messages = {
  'pt-BR': {
    noRisk: 'SEM RISCO',
    low: 'BAIXO',
    moderate: 'MODERADO',
    high: 'ALTO',
    critical: 'CRÍTICO',
    baseline: 'Score 0: todos os materiais necessários estão cobertos pelo estoque disponível.',
    scoreIntro: 'Score {score}/100 ({band}).',
    scoreMaterial: 'Maior fator: material {materialID}, déficit de {missing}/{required} unidades ({percentage}%).',
    scoreDeadline: 'Pressão de prazo {points}/{weight} pontos; criticidade {criticality} (peso {criticalityWeight}).',
    mitigated: 'Realocação elegível de {quantity} unidade(s) reduz parcialmente o risco.',
    noMitigation: 'Nenhuma reserva elegível para realocação identificada.',
    unknownCriticality: 'não informada',
    hiddenRisk: 'Risco oculto: a data prometida ({promisedDate}) antecede a ordem, mas o ajuste pelo atraso médio do fornecedor leva a entrega para {adjustedDate}, após a data planejada ({plannedDate}).',
    verifyWarehouse: 'Verificar disponibilidade em outros depósitos',
    reviewForecast: 'Revisar a previsão de reposição',
    contactSupplier: 'Contatar o fornecedor para confirmar a data de entrega',
    escalateSupplier: 'Escalar o risco de confiabilidade do fornecedor para o material {materialID}',
    transfer: 'Solicitar aprovação do planejador para transferir {quantity} unidade(s) do material {materialID} da ordem {fromOrderID} para a ordem {toOrderID}; a entrega ajustada do pedido {purchaseOrderID} em {adjustedDate} deixa {coverageDays} dia(s) antes da ordem {fromOrderID}.',
    reviewSchedule: 'Avaliar o cronograma de manutenção',
    reassessHiddenRisk: 'Reavaliar a ordem considerando a data ajustada pelo histórico do fornecedor',
    evaluateSubstitution: 'Avaliar substituição de material pelo processo autorizado',
    invalidStock: 'As quantidades devem ser não negativas e a reserva não pode exceder o estoque físico.',
    reservationRequired: 'Informe um material e uma quantidade de reserva positiva.',
    reservationExceedsStock: 'A reserva excede o estoque livre disponível para este material.',
    reservationIDRequired: 'O ID da reserva é obrigatório.',
    reservationStockMismatch: 'A quantidade da reserva não corresponde ao total reservado no estoque.',
    reservationUpdateUnsupported: 'A edição direta de reservas não é permitida; exclua e cadastre a reserva novamente para manter os saldos.',
    orderIDRequired: 'O ID da ordem de manutenção é obrigatório.',
    orderNotFound: 'A ordem de manutenção {orderID} não foi encontrada.'
  },
  en: {
    noRisk: 'NO RISK',
    low: 'LOW',
    moderate: 'MODERATE',
    high: 'HIGH',
    critical: 'CRITICAL',
    baseline: 'Score 0: all required materials are covered by available stock.',
    scoreIntro: 'Score {score}/100 ({band}).',
    scoreMaterial: 'Largest factor: material {materialID}, shortage of {missing}/{required} units ({percentage}%).',
    scoreDeadline: 'Deadline pressure {points}/{weight} points; criticality {criticality} (weight {criticalityWeight}).',
    mitigated: 'An eligible transfer of {quantity} unit(s) partially reduces the risk.',
    noMitigation: 'No eligible reservation for transfer was identified.',
    unknownCriticality: 'not provided',
    hiddenRisk: 'Hidden risk: the promised date ({promisedDate}) is before the order date, but the supplier-delay adjustment moves delivery to {adjustedDate}, after the planned date ({plannedDate}).',
    verifyWarehouse: 'Check availability at other warehouses',
    reviewForecast: 'Review the replenishment forecast',
    contactSupplier: 'Contact the supplier to confirm the delivery date',
    escalateSupplier: 'Escalate supplier reliability risk for material {materialID}',
    transfer: 'Request planner approval to transfer {quantity} unit(s) of material {materialID} from order {fromOrderID} to order {toOrderID}; purchase order {purchaseOrderID} adjusted delivery on {adjustedDate} leaves {coverageDays} day(s) before order {fromOrderID}.',
    reviewSchedule: 'Evaluate the maintenance schedule',
    reassessHiddenRisk: 'Reassess the order using the supplier-adjusted delivery date',
    evaluateSubstitution: 'Evaluate material substitution through the authorized process',
    invalidStock: 'Stock quantities must be non-negative and reservations cannot exceed physical stock.',
    reservationRequired: 'A material and a positive reservation quantity are required.',
    reservationExceedsStock: 'Reservation exceeds unrestricted stock for this material.',
    reservationIDRequired: 'Reservation ID is required.',
    reservationStockMismatch: 'Reservation quantity is not reflected in stock reserved quantities.',
    reservationUpdateUnsupported: 'Reservations cannot be edited directly; delete and recreate the reservation to preserve stock totals.',
    orderIDRequired: 'Maintenance order ID is required.',
    orderNotFound: 'Maintenance order {orderID} was not found.'
  }
};

function normalizeLanguage(language) {
  return String(language || '').toLowerCase().startsWith('en') ? 'en' : 'pt-BR';
}

function translate(language, key, values = {}) {
  const locale = normalizeLanguage(language);
  const template = messages[locale][key];
  if (!template) throw new Error(`Missing ${locale} translation: ${key}`);
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match
  );
}

module.exports = { normalizeLanguage, translate };
