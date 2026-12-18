
/* =========================================
   GPP LENDING - LOAN DISBURSEMENT
   Automatic Recording Only
   Monthly Summary and Filters
   Separate admin-only module
   Preserves existing automatic records
========================================= */

(function () {
  "use strict";

  const module = {
    loading: false,
    selectedYear: "all",
    selectedMonth: "all",

    async init() {
      if (this.loading) return;

      this.loading = true;

      const container = document.getElementById(
        "loanDisbursementContent"
      );

      if (!container) {
        this.loading = false;
        return;
      }

      try {
        const { data: isAdmin, error: adminError } =
          await sb.rpc("is_admin");

        if (adminError || isAdmin !== true) {
          container.textContent = "Admin access required.";
          return;
        }

        await this.render();

      } catch (error) {
        console.error("Disbursement initialization error:", error);
        container.textContent = "Unable to load disbursements.";
      } finally {
        this.loading = false;
      }
    },

    peso(value) {
      return "₱" + Number(value || 0).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
    },

    escape(value) {
      return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[char]);
    },

    monthName(monthNumber) {
      return new Date(2000, Number(monthNumber) - 1, 1)
        .toLocaleString("en-PH", { month: "long" });
    },

    formatMonth(monthKey) {
      if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) {
        return "Date not available";
      }

      const [year, month] = monthKey.split("-");
      return `${this.monthName(month)} ${year}`;
    },

    async render() {
      const container = document.getElementById(
        "loanDisbursementContent"
      );

      if (!container) return;

      container.innerHTML = "<p>Loading loan records...</p>";

      const { data: recorded, error: recordError } = await sb
        .from("gpp_loan_disbursements")
        .select("*")
        .order("disbursement_date", { ascending: false });

      if (recordError) {
        console.error(recordError);
        container.textContent = "Unable to retrieve disbursement records.";
        return;
      }

      const records = recorded || [];

      const totalReleased = records.reduce(
        (sum, item) => sum + Number(item.amount || 0),
        0
      );

      const automaticCount = records.filter(
        item => item.notes ===
          "Automatically recorded upon loan activation."
      ).length;

      const otherCount = records.length - automaticCount;

      // MONTHLY GROUPING
      const monthlyData = {};

      records.forEach(item => {
        const date = String(item.disbursement_date || "");
        const monthKey = /^\d{4}-\d{2}/.test(date)
          ? date.slice(0, 7)
          : "unknown";

        if (!monthlyData[monthKey]) {
          monthlyData[monthKey] = {
            amount: 0,
            count: 0,
            records: []
          };
        }

        monthlyData[monthKey].amount += Number(item.amount || 0);
        monthlyData[monthKey].count += 1;
        monthlyData[monthKey].records.push(item);
      });

      const availableYears = [
        ...new Set(
          Object.keys(monthlyData)
            .filter(key => key !== "unknown")
            .map(key => key.slice(0, 4))
        )
      ].sort((a, b) => b.localeCompare(a));

      const filteredRecords = records.filter(item => {
        const date = String(item.disbursement_date || "");
        const year = date.slice(0, 4);
        const month = date.slice(5, 7);

        const yearMatch =
          this.selectedYear === "all" ||
          year === this.selectedYear;

        const monthMatch =
          this.selectedMonth === "all" ||
          month === this.selectedMonth;

        return yearMatch && monthMatch;
      });

      const filteredTotal = filteredRecords.reduce(
        (sum, item) => sum + Number(item.amount || 0),
        0
      );

      const groupedFiltered = {};

      filteredRecords.forEach(item => {
        const date = String(item.disbursement_date || "");
        const monthKey = /^\d{4}-\d{2}/.test(date)
          ? date.slice(0, 7)
          : "unknown";

        if (!groupedFiltered[monthKey]) {
          groupedFiltered[monthKey] = [];
        }

        groupedFiltered[monthKey].push(item);
      });

      const sortedMonthKeys = Object.keys(groupedFiltered).sort(
        (a, b) => b.localeCompare(a)
      );

      const monthOptions = [
        ["all", "All Months"],
        ["01", "January"],
        ["02", "February"],
        ["03", "March"],
        ["04", "April"],
        ["05", "May"],
        ["06", "June"],
        ["07", "July"],
        ["08", "August"],
        ["09", "September"],
        ["10", "October"],
        ["11", "November"],
        ["12", "December"]
      ];

      container.innerHTML = `
        <div class="section-card">

          <h2>Loan Disbursement Management</h2>

          <p>
            Monitor all loan amounts automatically recorded
            upon loan activation.
          </p>

          <div class="financial-summary-cards">

            <div class="financial-summary-card">
              <h3>Total Amount Released</h3>
              <p>${this.peso(totalReleased)}</p>
            </div>

            <div class="financial-summary-card">
              <h3>Total Recorded Releases</h3>
              <p>${records.length}</p>
            </div>

            <div class="financial-summary-card">
              <h3>Automatic Records</h3>
              <p>${automaticCount}</p>
            </div>

            <div class="financial-summary-card">
              <h3>Other Records</h3>
              <p>${otherCount}</p>
            </div>

          </div>

          <h3>Monthly Disbursement Summary</h3>

          <p>
            View the total amount released and number of loans for each month.
          </p>

          <div class="financial-table-wrapper">
            <table class="financial-statements-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Number of Releases</th>
                  <th>Total Amount Released</th>
                </tr>
              </thead>

              <tbody>
                ${
                  Object.keys(monthlyData)
                    .filter(key => key !== "unknown")
                    .sort((a, b) => b.localeCompare(a))
                    .map(key => `
                      <tr>
                        <td>${this.escape(this.formatMonth(key))}</td>
                        <td>${monthlyData[key].count}</td>
                        <td>${this.peso(monthlyData[key].amount)}</td>
                      </tr>
                    `).join("")
                  || `
                    <tr>
                      <td colspan="3">No monthly records found.</td>
                    </tr>
                  `
                }
              </tbody>
            </table>
          </div>

          <h3>Disbursement History</h3>

          <div style="
            display:flex;
            gap:12px;
            flex-wrap:wrap;
            margin:15px 0;
          ">

            <label>
              Select Year

              <select id="gppDisbursementYear">
                <option value="all">All Years</option>

                ${availableYears.map(year => `
                  <option
                    value="${year}"
                    ${this.selectedYear === year ? "selected" : ""}
                  >
                    ${year}
                  </option>
                `).join("")}
              </select>
            </label>

            <label>
              Select Month

              <select id="gppDisbursementMonth">
                ${monthOptions.map(([value, label]) => `
                  <option
                    value="${value}"
                    ${this.selectedMonth === value ? "selected" : ""}
                  >
                    ${label}
                  </option>
                `).join("")}
              </select>
            </label>

          </div>

          <div class="financial-summary-cards">

            <div class="financial-summary-card">
              <h3>Filtered Releases</h3>
              <p>${filteredRecords.length}</p>
            </div>

            <div class="financial-summary-card">
              <h3>Filtered Amount Released</h3>
              <p>${this.peso(filteredTotal)}</p>
            </div>

          </div>

          ${
            sortedMonthKeys.length
              ? sortedMonthKeys.map(monthKey => {
                  const monthRecords = groupedFiltered[monthKey];

                  const monthTotal = monthRecords.reduce(
                    (sum, item) => sum + Number(item.amount || 0),
                    0
                  );

                  return `
                    <div style="margin-top:25px;">

                      <h3>
                        ${this.escape(
                          monthKey === "unknown"
                            ? "Date Not Available"
                            : this.formatMonth(monthKey)
                        )}
                      </h3>

                      <p>
                        <strong>${monthRecords.length}</strong>
                        release(s) —
                        <strong>${this.peso(monthTotal)}</strong>
                      </p>

                      <div class="scroll">

                        <table class="admin-table">

                          <thead>
                            <tr>
                              <th>Date</th>
                              <th>Borrower</th>
                              <th>Application ID</th>
                              <th>Amount Released</th>
                              <th>Payment Method</th>
                              <th>Reference</th>
                              <th>Record Source</th>
                            </tr>
                          </thead>

                          <tbody>
                            ${monthRecords.map(item => {
                              const isAutomatic =
                                item.notes ===
                                "Automatically recorded upon loan activation.";

                              return `
                                <tr>
                                  <td>${this.escape(item.disbursement_date)}</td>
                                  <td>${this.escape(item.borrower_name)}</td>
                                  <td>${this.escape(item.application_id)}</td>
                                  <td>${this.peso(item.amount)}</td>
                                  <td>${this.escape(item.payment_method || "—")}</td>
                                  <td>${this.escape(item.reference_number || "—")}</td>
                                  <td>
                                    <span class="status-badge">
                                      ${isAutomatic ? "Automatic" : "Manual / Other"}
                                    </span>
                                  </td>
                                </tr>
                              `;
                            }).join("")}
                          </tbody>

                        </table>

                      </div>

                    </div>
                  `;
                }).join("")
              : `
                <p style="margin-top:20px;">
                  No disbursement records found for the selected period.
                </p>
              `
          }

        </div>
      `;

      // YEAR FILTER
      document.getElementById("gppDisbursementYear")
        ?.addEventListener("change", async event => {
          this.selectedYear = event.target.value;
          await this.render();
        });

      // MONTH FILTER
      document.getElementById("gppDisbursementMonth")
        ?.addEventListener("change", async event => {
          this.selectedMonth = event.target.value;
          await this.render();
        });
    }
  };

  window.GPPLoanDisbursement = module;

})();
