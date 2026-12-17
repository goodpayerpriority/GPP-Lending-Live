
/* =========================================
   GPP LENDING - FINANCIAL STATEMENTS
   Separate Admin-only module
   Does not modify existing Admin functions
========================================= */

(function () {
  "use strict";

  window.GPPFinancialStatements = {
    initialized: false,
    loading: false,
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

      const { data, error } = await sb
        .from("applications")
        .select(
          "requested_amount, amount_paid, remaining_balance, payment_status, loan_status, paid_at, payment_date, loan_end_date, is_scam"
        );

      if (error) {
        console.error(
          "Financial Statements query failed:",
          error
        );

        container.innerHTML =
          "<p>Unable to retrieve financial data. Please check database permissions.</p>";

        return;
      }

      const monthly = {};

      (data || []).forEach((loan) => {
        const isScam = loan.is_scam === true;

        const isPaidCompleted =
          String(loan.payment_status || "").toLowerCase() === "paid" &&
          String(loan.loan_status || "").toLowerCase() === "completed" &&
          Number(loan.remaining_balance ?? 0) <= 0;

        // Include completed loans and Scam borrowers.
        if (!isScam && !isPaidCompleted) return;

        // Use the loan end date for unpaid Scam borrowers.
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

        if (!monthly[monthKey]) {
          monthly[monthKey] = {
            income: 0,
            completedLoans: 0
          };
        }

        const normalIncome = Math.max(
          Number(loan.amount_paid || 0) -
          Number(loan.requested_amount || 0),
          0
        );

        if (isScam) {
          // Deduct the exact amount requested by the borrower.
          const scamAdjustment = Number(
            loan.requested_amount || 0
          );

          monthly[monthKey].income +=
            normalIncome - scamAdjustment;

          // Scam borrowers are not counted as completed loans.
          return;
        }

        monthly[monthKey].income += normalIncome;
        monthly[monthKey].completedLoans += 1;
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
          "<p>No completed loan records found.</p>";

        return;
      }

      const totalIncome = filteredEntries.reduce(
        (sum, item) => sum + item[1].income,
        0
      );

      const totalLoans = filteredEntries.reduce(
        (sum, item) => sum + item[1].completedLoans,
        0
      );

      const highestMonth = filteredEntries.reduce(
        (highest, current) =>
          current[1].income > highest[1].income
            ? current
            : highest
      );

      const formatPeso = (amount) =>
        "₱" + amount.toLocaleString("en-PH", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });

      container.innerHTML = `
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
            <h3>Total Income</h3>
            <p>${formatPeso(totalIncome)}</p>
          </div>

          <div class="financial-summary-card">
            <h3>Completed Loans</h3>
            <p>${totalLoans}</p>
          </div>

          <div class="financial-summary-card">
            <h3>Highest Income Month</h3>
            <p>${highestMonth[0]}</p>
            <small>
              ${formatPeso(highestMonth[1].income)}
            </small>
          </div>
        </div>

        <h3>Monthly Income and Completed Loans</h3>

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
                <th>Total Income</th>
                <th>Completed Loans</th>
              </tr>
            </thead>

            <tbody>
              ${filteredEntries.map(([month, values]) => `
                <tr>
                  <td>${month}</td>
                  <td>${formatPeso(values.income)}</td>
                  <td>${values.completedLoans}</td>
                </tr>
              `).join("")}
            </tbody>

            <tfoot>
              <tr>
                <th>TOTAL</th>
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
              label: "Total Income (₱)",

              data: filteredEntries.map(
                ([, values]) => values.income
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
              beginAtZero: true,

              title: {
                display: true,
                text: "Total Income (₱)"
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
    }
  };
})();
