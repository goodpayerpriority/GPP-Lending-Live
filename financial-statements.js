
/* =========================================
   GPP LENDING - FINANCIAL STATEMENTS
   Separate Admin-only module
   Includes monthly expense deductions
   Existing Admin and Expense functions untouched
========================================= */

(function () {
  "use strict";

  window.GPPFinancialStatements = {
    initialized: false,
    loading: false,
   refreshing: false,
    monthlyData: {},
    monthlyChart: null,
    selectedYear: "all",

    async init() {
      if (this.initialized || this.loading) return;

      this.loading = true;

      const container = document.getElementById(
        "financialStatementsContent"
      );

      if (!container) {
        this.loading = false;
        return;
      }

      container.innerHTML = "<p>Verifying admin access...</p>";

      try {
        const { data: isAdmin, error: adminError } =
          await sb.rpc("is_admin");

        if (adminError || isAdmin !== true) {
          container.innerHTML =
            "<p>Admin access required.</p>";
          return;
        }

        this.initialized = true;

        container.innerHTML =
          "<p>Loading financial statements...</p>";

        await this.loadMonthlySummary();

      } catch (error) {
        console.error(
          "Financial Statements initialization failed:",
          error
        );

        container.innerHTML =
          "<p>Unable to load financial statements.</p>";

      } finally {
        this.loading = false;
      }
    },

    async loadMonthlySummary() {
      const container = document.getElementById(
        "financialStatementsContent"
      );

      if (!container) return;

      // Retrieve loan records.
      const { data, error } = await sb
        .from("applications")
        .select(
          "requested_amount, amount_paid, remaining_balance, payment_status, loan_status, paid_at, payment_date, loan_end_date, is_scam"
        );

      if (error) {
        console.error(
          "Financial Statements loan query failed:",
          error
        );

        container.innerHTML =
          "<p>Unable to retrieve loan financial data.</p>";

        return;
      }

      // Retrieve expense records.
      const {
        data: expenseData,
        error: expenseError
      } = await sb
        .from("gpp_expenses")
        .select("expense_date, amount");

      if (expenseError) {
        console.error(
          "Financial Statements expense query failed:",
          expenseError
        );

        container.innerHTML =
          "<p>Unable to retrieve expense records. Please check database permissions.</p>";

        return;
      }

      const monthly = {};

      // Helper: create monthly record if it does not exist.
      const ensureMonth = (monthKey) => {
        if (!monthly[monthKey]) {
          monthly[monthKey] = {
            income: 0,
            expenses: 0,
            netIncome: 0,
            completedLoans: 0
          };
        }

        return monthly[monthKey];
      };

      // =====================================
      // LOAN INCOME AND SCAM ADJUSTMENTS
      // =====================================

      (data || []).forEach((loan) => {
        const isScam = loan.is_scam === true;

        const isPaidCompleted =
          String(loan.payment_status || "").toLowerCase() === "paid" &&
          String(loan.loan_status || "").toLowerCase() === "completed" &&
          Number(loan.remaining_balance ?? 0) <= 0;

        // Include completed loans and Scam borrowers.
        if (!isScam && !isPaidCompleted) return;

        const dateValue = isScam
          ? (
              loan.paid_at ||
              loan.payment_date ||
              loan.loan_end_date
            )
          : (
              loan.paid_at ||
              loan.payment_date
            );

        if (!dateValue) return;

        const date = new Date(dateValue);

        if (Number.isNaN(date.getTime())) return;

        const monthKey = new Intl.DateTimeFormat(
          "en-CA",
          {
            timeZone: "Asia/Manila",
            year: "numeric",
            month: "2-digit"
          }
        ).format(date);

        const month = ensureMonth(monthKey);

        const normalIncome = Math.max(
          Number(loan.amount_paid || 0) -
          Number(loan.requested_amount || 0),
          0
        );

        if (isScam) {
          // Deduct the exact requested amount.
          const scamAdjustment = Number(
            loan.requested_amount || 0
          );

          month.income +=
            normalIncome - scamAdjustment;

          // Scam borrowers are not counted as completed loans.
          return;
        }

        month.income += normalIncome;
        month.completedLoans += 1;
      });

      // =====================================
      // MONTHLY EXPENSE DEDUCTIONS
      // =====================================

      (expenseData || []).forEach((expense) => {
        if (!expense.expense_date) return;

        // expense_date is stored as YYYY-MM-DD.
        // Use the exact recorded month.
        const monthKey = String(
          expense.expense_date
        ).slice(0, 7);

        if (!/^\d{4}-\d{2}$/.test(monthKey)) return;

        const month = ensureMonth(monthKey);

        month.expenses += Number(
          expense.amount || 0
        );
      });

      // =====================================
      // CALCULATE NET INCOME
      // =====================================

      Object.values(monthly).forEach((month) => {
        month.netIncome =
          month.income - month.expenses;
      });

      this.monthlyData = monthly;

      this.renderMonthlySummary();
    },

    renderMonthlySummary() {
      const container = document.getElementById(
        "financialStatementsContent"
      );

      if (!container) return;

      const entries = Object.entries(
        this.monthlyData || {}
      ).sort((a, b) => a[0].localeCompare(b[0]));

      const availableYears = [
        ...new Set(
          entries.map(([month]) => month.slice(0, 4))
        )
      ].sort();

      const selectedYear = this.selectedYear || "all";

      const filteredEntries = selectedYear === "all"
        ? entries
        : entries.filter(([month]) =>
            month.startsWith(selectedYear)
          );

      if (!filteredEntries.length) {
        if (this.monthlyChart) {
          this.monthlyChart.destroy();
          this.monthlyChart = null;
        }

        container.innerHTML =
          "<p>No financial records found.</p>";

        return;
      }

      // Net income after expenses and scam adjustments.
      const totalIncome = filteredEntries.reduce(
        (sum, item) => sum + item[1].netIncome,
        0
      );

      const totalExpenses = filteredEntries.reduce(
        (sum, item) => sum + item[1].expenses,
        0
      );

      const totalLoans = filteredEntries.reduce(
        (sum, item) => sum + item[1].completedLoans,
        0
      );

      // Highest month is based on NET income.
      const highestMonth = filteredEntries.reduce(
        (highest, current) =>
          current[1].netIncome > highest[1].netIncome
            ? current
            : highest
      );

      const formatPeso = (amount) =>
        "₱" + Number(amount).toLocaleString("en-PH", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });

      container.innerHTML = `
  <div style="
    display:flex;
    justify-content:flex-end;
    margin-bottom:15px;
  ">
    <button
      type="button"
      id="refreshFinancialStatements"
      class="primary"
      style="padding:11px 20px;"
    >
      ↻ Refresh Financial Statements
    </button>
  </div>

  <div class="financial-filter">
          <label for="financialYearFilter">
            Select Year:
          </label>

          <select
            id="financialYearFilter"
            onchange="
              window.GPPFinancialStatements.selectedYear = this.value;
              window.GPPFinancialStatements.renderMonthlySummary();
            "
          >
            <option value="all"
              ${selectedYear === "all" ? "selected" : ""}>
              All Years
            </option>

            ${availableYears.map(year => `
              <option value="${year}"
                ${selectedYear === year ? "selected" : ""}>
                ${year}
              </option>
            `).join("")}
          </select>
        </div>

        <div class="financial-summary-cards">

          <div class="financial-summary-card">
            <h3>Total Income (Net)</h3>
            <p>${formatPeso(totalIncome)}</p>
          </div>

          <div class="financial-summary-card">
            <h3>Total Expenses</h3>
            <p>${formatPeso(totalExpenses)}</p>
          </div>

          <div class="financial-summary-card">
            <h3>Completed Loans</h3>
            <p>${totalLoans}</p>
          </div>

          <div class="financial-summary-card">
            <h3>Highest Income Month</h3>
            <p>${highestMonth[0]}</p>
            <small>
              ${formatPeso(highestMonth[1].netIncome)}
            </small>
          </div>

        </div>

        <h3>Monthly Net Income and Expenses</h3>

        <div class="financial-chart-wrapper"
             style="position:relative; width:100%; height:350px;">
          <canvas id="financialMonthlyChart"></canvas>
        </div>

        <h3>Monthly Financial Summary</h3>

        <div class="financial-table-wrapper">
          <table class="financial-statements-table">
            <thead>
              <tr>
                <th>Month</th>
                <th>Loan Income</th>
                <th>Expenses</th>
                <th>Net Income</th>
                <th>Completed Loans</th>
              </tr>
            </thead>

            <tbody>
              ${filteredEntries.map(([month, values]) => `
                <tr>
                  <td>${month}</td>
                  <td>${formatPeso(values.income)}</td>
                  <td>${formatPeso(values.expenses)}</td>
                  <td>${formatPeso(values.netIncome)}</td>
                  <td>${values.completedLoans}</td>
                </tr>
              `).join("")}
            </tbody>

            <tfoot>
              <tr>
                <th>TOTAL</th>
                <th>${formatPeso(
                  filteredEntries.reduce(
                    (sum, item) => sum + item[1].income,
                    0
                  )
                )}</th>
                <th>${formatPeso(totalExpenses)}</th>
                <th>${formatPeso(totalIncome)}</th>
                <th>${totalLoans}</th>
              </tr>
            </tfoot>
          </table>
        </div>
      `;

      const canvas = document.getElementById(
        "financialMonthlyChart"
      );

      if (!canvas || typeof Chart === "undefined") {
        console.error(
          "Chart.js is not available. Check the Chart.js script in index.html."
        );
        return;
      }

      if (this.monthlyChart) {
        this.monthlyChart.destroy();
        this.monthlyChart = null;
      }

      this.monthlyChart = new Chart(canvas, {
        type: "line",

        data: {
          labels: filteredEntries.map(
            ([month]) => month
          ),

          datasets: [
            {
              label: "Net Income (₱)",

              data: filteredEntries.map(
                ([, values]) => values.netIncome
              ),

              yAxisID: "y",
              borderColor: "#2563eb",
              backgroundColor: "rgba(37, 99, 235, 0.12)",
              borderWidth: 3,
              pointRadius: 4,
              tension: 0.3,
              fill: false
            },

            {
              label: "Expenses (₱)",

              data: filteredEntries.map(
                ([, values]) => values.expenses
              ),

              yAxisID: "y",
              borderColor: "#dc2626",
              backgroundColor: "rgba(220, 38, 38, 0.12)",
              borderWidth: 3,
              pointRadius: 4,
              tension: 0.3,
              fill: false
            },

            {
              label: "Completed Loans",

              data: filteredEntries.map(
                ([, values]) => values.completedLoans
              ),

              yAxisID: "y1",
              borderColor: "#16a34a",
              backgroundColor: "rgba(22, 163, 74, 0.12)",
              borderWidth: 3,
              pointRadius: 4,
              tension: 0.3,
              fill: false
            }
          ]
        },

        options: {
          responsive: true,
          maintainAspectRatio: false,

          interaction: {
            mode: "index",
            intersect: false
          },

          plugins: {
            legend: {
              position: "top"
            }
          },

          scales: {
            y: {
              type: "linear",
              position: "left",
              beginAtZero: false,

              title: {
                display: true,
                text: "Amount (₱)"
              },

              ticks: {
                callback: (value) =>
                  "₱" + Number(value).toLocaleString("en-PH")
              }
            },

            y1: {
              type: "linear",
              position: "right",
              beginAtZero: true,

              grid: {
                drawOnChartArea: false
              },

              title: {
                display: true,
                text: "Completed Loans"
              },

              ticks: {
                precision: 0
              }
            }
          }
        }
          });

      // REFRESH FINANCIAL STATEMENTS
      const refreshButton = document.getElementById(
        "refreshFinancialStatements"
      );

      refreshButton?.addEventListener("click", async () => {
        if (this.refreshing) return;

        this.refreshing = true;
        refreshButton.disabled = true;
        refreshButton.textContent = "Refreshing...";

        try {
          await this.loadMonthlySummary();
        } catch (error) {
          console.error("Financial Statements refresh error:", error);
          alert("Unable to refresh financial statements. Please try again.");
        } finally {
          this.refreshing = false;
        }
      });
    }
  };
})();
