
/* =========================================
   GPP LENDING - LOAN DISBURSEMENT
   Automatic + Manual Recording
   Monthly Summary and Filters
   Separate admin-only module
   Does not modify existing loan functions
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

      const { data: applications, error: appError } = await sb
        .from("applications")
        .select("id, application_id, full_name, requested_amount, loan_status")
        .eq("loan_status", "Active")
        .order("application_id");

      if (appError) {
        console.error(appError);
        container.textContent = "Unable to retrieve active loans.";
        return;
      }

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

      const recordedIds = new Set(
        records.map(item => String(item.application_id))
      );

      const eligibleLoans = (applications || []).filter(
        item => !recordedIds.has(String(item.application_id))
      );

      const totalReleased = records.reduce(
        (sum, item) => sum + Number(item.amount || 0),
        0
      );

      const automaticCount = records.filter(
        item => item.notes ===
          "Automatically recorded upon loan activation."
      ).length;

      const manualCount = records.length - automaticCount;

      const today = new Date().toLocaleDateString(
        "en-CA",
        { timeZone: "Asia/Manila" }
      );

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
            Track all loan amounts released to GPP Lending borrowers.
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
              <h3>Manual / Other Records</h3>
              <p>${manualCount}</p>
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

          <h3>Manual Disbursement Recording</h3>

          <p>
            Optional only. Newly activated loans are automatically recorded.
            Use this form only for eligible loans that have no existing record.
          </p>

          <form id="gppDisbursementForm">

            <label>
              Active Borrower

              <select name="application_id" required>
                <option value="">Select borrower</option>

                ${eligibleLoans.map(item => `
                  <option value="${this.escape(item.application_id)}">
                    ${this.escape(item.full_name)}
                    - ${this.escape(item.application_id)}
                    (${this.peso(item.requested_amount)})
                  </option>
                `).join("")}

              </select>
            </label>

            <label>
              Actual Amount Released (PHP)

              <input
                type="number"
                name="amount"
                min="0.01"
                step="0.01"
                required
              >
            </label>

            <label>
              Disbursement Date

              <input
                type="date"
                name="disbursement_date"
                value="${today}"
                required
              >
            </label>

            <label>
              Payment Method

              <select name="payment_method" required>
                <option value="">Select method</option>
                <option>GCash</option>
                <option>Bank Transfer</option>
                <option>Cash</option>
                <option>Other</option>
              </select>
            </label>

            <label>
              Reference Number

              <input
                type="text"
                name="reference_number"
                maxlength="100"
              >
            </label>

            <label>
              Notes

              <textarea name="notes" rows="2"></textarea>
            </label>

            <button
              type="submit"
              class="primary"
              ${eligibleLoans.length ? "" : "disabled"}
            >
              Record Manual Disbursement
            </button>

            <p id="gppDisbursementMessage" role="status"></p>

          </form>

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

      // MONTH AND YEAR FILTER EVENTS
      document.getElementById("gppDisbursementYear")
        ?.addEventListener("change", async event => {
          this.selectedYear = event.target.value;
          await this.render();
        });

      document.getElementById("gppDisbursementMonth")
        ?.addEventListener("change", async event => {
          this.selectedMonth = event.target.value;
          await this.render();
        });

      // MANUAL RECORDING - PRESERVED
      const form = document.getElementById(
        "gppDisbursementForm"
      );

      form.addEventListener("submit", async event => {
        event.preventDefault();

        const message = document.getElementById(
          "gppDisbursementMessage"
        );

        const submitButton = form.querySelector(
          'button[type="submit"]'
        );

        const formData = new FormData(form);

        const applicationId = formData.get("application_id");

        const borrower = (applications || []).find(
          item =>
            String(item.application_id) === String(applicationId)
        );

        const amount = Number(formData.get("amount"));

        if (!borrower || !Number.isFinite(amount) || amount <= 0) {
          message.textContent =
            "Please select a valid borrower and amount.";
          return;
        }

        if (amount > Number(borrower.requested_amount || 0)) {
          message.textContent =
            "The released amount cannot exceed the requested loan amount.";
          return;
        }

        const confirmed = confirm(
          `Confirm manual disbursement of ${this.peso(amount)} to ${borrower.full_name}?`
        );

        if (!confirmed) return;

        submitButton.disabled = true;
        message.textContent = "Saving manual disbursement...";

        try {
          const { error } = await sb
            .from("gpp_loan_disbursements")
            .insert({
              application_id: borrower.application_id,
              borrower_name: borrower.full_name,
              disbursement_date: formData.get("disbursement_date"),
              amount,
              payment_method: formData.get("payment_method"),
              reference_number:
                formData.get("reference_number") || null,
              notes:
                "MANUAL: " +
                (formData.get("notes") || "Manually recorded.")
            });

          if (error) {
            console.error(error);

            message.textContent = error.code === "23505"
              ? "A disbursement is already recorded for this application."
              : "Unable to save the disbursement. Please check the details.";

            return;
          }

          alert("Manual loan disbursement successfully recorded.");

          await this.render();

        } catch (error) {
          console.error("Manual disbursement error:", error);
          message.textContent =
            error.message || "Unable to save the disbursement.";

        } finally {
          if (submitButton.isConnected) {
            submitButton.disabled = false;
          }
        }
      });
    }
  };

  window.GPPLoanDisbursement = module;

})();
