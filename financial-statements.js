/* =========================================
   GPP LENDING - FINANCIAL STATEMENTS
   Separate Admin-only module
   Does not modify existing Admin functions
========================================= */

(function () {
  "use strict";

  window.GPPFinancialStatements = {
    initialized: false,

    async init() {
      if (this.initialized) return;

      const { data: isAdmin, error } =
        await window.sb.rpc("is_admin");

      if (error || isAdmin !== true) {
        console.error(
          "Financial Statements: Admin access required."
        );
        return;
      }

      this.initialized = true;

      console.log(
        "GPP Financial Statements module initialized."
      );
    }
  };
})();
