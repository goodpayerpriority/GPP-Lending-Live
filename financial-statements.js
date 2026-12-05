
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

      try {
        const { data: isAdmin, error } =
          await sb.rpc("is_admin");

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

      } catch (error) {
        console.error(
          "Financial Statements initialization failed:",
          error
        );
      }
    }
  };
})();
