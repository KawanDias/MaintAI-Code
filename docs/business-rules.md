# MaintAI Business Rules

## Availability and Supplier Dates

Free stock is the sum of `unrestrictedQuantity`. For legacy rows without that field it is calculated as `physicalQuantity - reservedQuantity`, never below zero. Shortage is `max(0, requiredQuantity - freeStock)`.

The analysis selects the earliest non-cancelled replenishment by adjusted date. Its adjusted delivery date is `promisedDeliveryDate + max(0, supplier.avgDelayDays)`; legacy replenishments use `expectedDate` as the promised date. The operational safe deadline is `plannedDate - safetyMarginDays` (2 days by default). A hidden risk is reported when the promised date is on or before the order date but the supplier-adjusted date is after it.

## Explainable Risk Score

Each shortage receives a score using fixed MVP weights:

- Severity: `min(1, missingQuantity / requiredQuantity) * 40`.
- Deadline pressure: `min(1, lateDays / 10) * 40`, where `lateDays` is the number of days the adjusted delivery misses the operational safe deadline. Missing or invalid delivery dates use the maximum 10-day pressure.
- Equipment criticality multiplier: A = `1.00`, B = `0.75`, C = `0.50`. Legacy CRITICAL/HIGH map to A; MEDIUM maps to B.
- Eligible reservation transfer mitigation: `1 - 0.5 * min(1, transferableQuantity / missingQuantity)`. A possible transfer can reduce the score by at most 50%; it does not make the decision or mutate a reservation.

`riskScore` is the rounded product of the weighted severity and deadline points, the criticality multiplier, and the transfer mitigation. The order score is the highest score among its shortage items. Bands are: 0 = SEM RISCO, 1-19 = BAIXO, 20-49 = MODERADO, 50-74 = ALTO, 75-100 = CRÍTICO. Legacy `riskLevel` values LOW/MODERATE/HIGH/CRITICAL remain in the API for existing clients. Each shortage's `factors` entry records the quantities, dates, weights, mitigation, and resulting score; the explanation identifies the largest factor.

## Reservation Conflicts

A transfer is eligible only when the donor is another order, its equipment has lower criticality, its planned date is later than the target order, and an adjusted replenishment for the material arrives before the donor's planned date minus the safety margin. Transfer quantity is capped by both the shortage and the donor reservation. The system only recommends requesting planner approval; it never reallocates automatically.

Manual reservation registration is a separate planner action: it must fit within unrestricted stock and updates the local reserved/free quantities in the same CAP transaction. Deleting a reservation releases those quantities; MaintAI never performs this operation as a recommendation side effect.

## Material Offenders

The portfolio consolidates active orders with a shortage not covered by the supplier-adjusted delivery before the operational safe deadline. Ranking sorts by blocked-order count, affected equipment criticality weight (A=3, B=2, C=1), then combined order risk score.

## Human Approval

Recommendations are explainable planner actions. The system never executes substitutions, schedule changes, purchases, reservation transfers, or supplier contacts automatically.
