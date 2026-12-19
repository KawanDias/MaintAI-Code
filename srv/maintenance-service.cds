using maintai from '../db/schema';

service MaintenanceService {
  entity Equipment         as projection on maintai.Equipment;
  entity Suppliers         as projection on maintai.Suppliers;
  entity Materials         as projection on maintai.Materials;
  entity Stock             as projection on maintai.Stock;
  entity Reservations      as projection on maintai.Reservations;
  entity Replenishments    as projection on maintai.Replenishments;
  entity PurchaseOrders    as projection on maintai.PurchaseOrders;
  entity MaintenanceOrders as projection on maintai.MaintenanceOrders;
  entity MaintenanceItems  as projection on maintai.MaintenanceItems;
  @readonly entity AnalysisResults as projection on maintai.AnalysisResults;

  type AnalysisResult {
    orderID            : String;
    riskLevel          : String;
    riskBand           : String;
    riskScore          : Integer;
    isHiddenRisk       : Boolean;
    explanation        : String;
    factors            : String;
    affectedMaterials  : String;
    reservationConflicts : String;
    recommendations    : String;
    recommendedActions : String;
  }

  type PortfolioResult {
    orderAnalyses       : String;
    topMaterialsOffenders : String;
  }

  action analyzeOrder(orderID: String) returns AnalysisResult;
  action analyzePortfolio() returns PortfolioResult;
}