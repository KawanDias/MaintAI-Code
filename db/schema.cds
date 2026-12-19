namespace maintai;

entity Equipment {
  key ID            : String(36);
  description       : String(255);
  category          : String(100);
  location          : String(100);
  criticality       : String(20);
  operationalImpact : Decimal;
  operationalStatus : String(20);
}

entity Suppliers {
  key ID        : String(36);
  name          : String(255);
  location      : String(100);
  leadTimeDays  : Integer;
  avgDelayDays  : Integer;
  onTimeDeliveryRate : Decimal;
}

entity Materials {
  key ID        : String(36);
  description   : String(255);
  category      : String(100);
  unitOfMeasure : String(20);
}

entity Stock {
  key ID            : String(36);
  material          : Association to Materials;
  warehouse         : String(100);
  physicalQuantity  : Decimal;
  reservedQuantity  : Decimal;
  unrestrictedQuantity : Decimal;
}

entity Reservations {
  key ID          : String(36);
  order           : Association to MaintenanceOrders;
  material        : Association to Materials;
  quantity        : Decimal;
}

entity Replenishments {
  key ID        : String(36);
  material      : Association to Materials;
  supplier      : Association to Suppliers;
  quantity      : Decimal;
  expectedDate  : Date;
  status        : String(20);
}

entity PurchaseOrders {
  key ID                    : String(36);
  material                  : Association to Materials;
  supplier                  : Association to Suppliers;
  quantity                  : Decimal;
  promisedDeliveryDate      : Date;
  status                    : String(20);
}

entity MaintenanceOrders {
  key ID         : String(36);
  equipment      : Association to Equipment;
  description    : String(255);
  plannedDate    : Date;
  status         : String(20);
  priority       : String(20);
  items          : Composition of many MaintenanceItems on items.order = $self;
}

entity MaintenanceItems {
  key ID            : String(36);
  order             : Association to MaintenanceOrders;
  material          : Association to Materials;
  requiredQuantity  : Decimal;
}

entity AnalysisResults {
  key ID              : UUID;
  order               : Association to MaintenanceOrders;
  riskScore           : Integer;
  riskLevel           : String(20);
  riskBand            : String(20);
  isHiddenRisk        : Boolean;
  explanation         : LargeString;
  recommendedAction   : LargeString;
  analyzedAt          : Timestamp;
}