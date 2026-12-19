sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/json/JSONModel",
  "sap/m/MessageToast"
], function (Controller, JSONModel, MessageToast) {
  "use strict";

  function riskState(level) {
    return {
      LOW: "Success",
      MODERATE: "Warning",
      HIGH: "Warning",
      CRITICAL: "Error"
    }[level] || "None";
  }

  function parseArray(value) {
    if (Array.isArray(value)) return value;
    if (!value) return [];
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  return Controller.extend("maintai.controller.App", {
    onInit: function () {
      this.getView().setModel(new JSONModel({
        kpis: [],
        orders: [],
        selected: {
          ID: "Select a maintenance order",
          riskLevel: "",
          riskBand: "",
          riskScore: 0,
          isHiddenRisk: false,
          riskState: "None",
          explanation: "Choose an order to view its material availability and recommendations.",
          affectedMaterials: [],
          recommendedActions: []
        },
        topMaterialsOffenders: []
      }), "dashboard");
      this.onRefresh();
    },

    onRefresh: function () {
      const model = this.getView().getModel("dashboard");
      Promise.all([
        fetch("/odata/v4/maintenance/MaintenanceOrders?$expand=equipment"),
        fetch("/odata/v4/maintenance/analyzePortfolio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({})
        })
      ])
        .then(async responses => {
          responses.forEach(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
          });
          const [ordersPayload, portfolio] = await Promise.all(
            responses.map(response => response.json())
          );
          const orderByID = new Map((ordersPayload.value || []).map(order => [order.ID, order]));
          const analyzed = parseArray(portfolio.orderAnalyses).map(result => ({
            ...(orderByID.get(result.orderID) || {}),
            ...result,
            riskState: riskState(result.riskLevel),
            affectedMaterials: result.affectedMaterials || [],
            recommendedActions: result.recommendedActions || []
          }));
          const counts = {
            LOW: 0,
            MODERATE: 0,
            HIGH: 0,
            CRITICAL: 0
          };
          analyzed.forEach(order => counts[order.riskLevel]++);

          model.setData({
            kpis: [
              { title: "Monitored Orders", value: analyzed.length },
              { title: "Low Risk", value: counts.LOW },
              { title: "Moderate Risk", value: counts.MODERATE },
              { title: "High Risk", value: counts.HIGH },
              { title: "Critical", value: counts.CRITICAL }
            ],
            orders: analyzed,
            topMaterialsOffenders: parseArray(portfolio.topMaterialsOffenders)
          });

          if (analyzed.length) {
            model.setProperty("/selected", analyzed[0]);
          } else {
            model.setProperty("/selected", {
              ID: "No active maintenance orders",
              riskLevel: "",
              riskBand: "",
              riskScore: 0,
              isHiddenRisk: false,
              riskState: "None",
              explanation: "No active orders are available for analysis.",
              affectedMaterials: [],
              recommendedActions: []
            });
          }
        })
        .catch(error => MessageToast.show(error.message));
    },

    onOrderPress: function (event) {
      const context = event.getParameter("listItem").getBindingContext("dashboard");
      if (!context) return;
      this.getView().getModel("dashboard").setProperty("/selected", context.getObject());
    }
  });
});
