
/* =========================================
   GPP LENDING - EXPENSE MANAGEMENT
   Separate admin-only module
   Existing loan functions remain untouched
========================================= */

(function () {
  "use strict";

  const module = {
    initialized: false,
    loading: false,

    async init() {
      if (this.loading) return;

      this.loading = true;

      const container = document.getElementById(
        "expenseManagementContent"
      );

      if (!container) {
        this.loading = false;
        return;
      }

      try {
        const { data: isAdmin, error } =
          await sb.rpc("is_admin");

        if (error || isAdmin !== true) {
          container.textContent = "Admin access required.";
          return;
        }

        this.initialized = true;
        await this.render();

      } catch (error) {
        console.error("Expense module error:", error);
        container.textContent = "Unable to load expenses.";
      } finally {
        this.loading = false;
      }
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

    peso(value) {
      return "₱" + Number(value || 0).toLocaleString(
        "en-PH",
        { minimumFractionDigits: 2, maximumFractionDigits: 2 }
      );
    },

     async refreshFinancialStatements() {
  if (window.GPPFinancialStatements?.initialized) {
    await window.GPPFinancialStatements.loadMonthlySummary();
  }
},

    async render() {
      const container = document.getElementById(
        "expenseManagementContent"
      );

      if (!container) return;

      const { data, error } = await sb
        .from("gpp_expenses")
        .select("*")
        .order("expense_date", { ascending: false });

      if (error) {
        console.error(error);
        container.textContent =
          "Unable to retrieve expense records. Check database permissions.";
        return;
      }

      const expenses = data || [];

      const currentMonth = new Date().toLocaleDateString(
        "en-CA",
        { timeZone: "Asia/Manila" }
      ).slice(0, 7);

      const monthlyExpenses = expenses
        .filter(item => String(item.expense_date).startsWith(currentMonth))
        .reduce((sum, item) => sum + Number(item.amount || 0), 0);

      const totalExpenses = expenses.reduce(
        (sum, item) => sum + Number(item.amount || 0),
        0
      );

      container.innerHTML = `
        <div class="section-card">
          <h2>Expense Management</h2>
          <p>Record and monitor GPP Lending business expenses.</p>

          <div class="financial-summary-cards">
            <div class="financial-summary-card">
              <h3>This Month's Expenses</h3>
              <p>${this.peso(monthlyExpenses)}</p>
            </div>

            <div class="financial-summary-card">
              <h3>Total Recorded Expenses</h3>
              <p>${this.peso(totalExpenses)}</p>
            </div>
          </div>

          <h3>Add New Expense</h3>

          <form id="gppExpenseForm">
            <label>
              Expense Date
              <input type="date" name="expense_date"
                value="${currentMonth}-${new Date().toLocaleDateString("en-CA", {timeZone:"Asia/Manila"}).slice(8,10)}"
                required>
            </label>

            <label>
              Category
              <select name="category" required>
                <option value="">Select category</option>
                <option>Salaries / Allowances</option>
                <option>Internet / Communication</option>
                <option>Office Supplies</option>
                <option>Transportation</option>
                <option>Bank / Payment Fees</option>
                <option>Rent / Utilities</option>
                <option>Other</option>
              </select>
            </label>

            <label>
              Description
              <input type="text" name="description"
                maxlength="250" required>
            </label>

            <label>
              Amount (PHP)
              <input type="number" name="amount"
                min="0.01" step="0.01" required>
            </label>

            <label>
              Payment Method
              <select name="payment_method">
                <option value="">Select method</option>
                <option>Cash</option>
                <option>GCash</option>
                <option>Bank Transfer</option>
                <option>Other</option>
              </select>
            </label>

            <label>
              Reference Number (Optional)
              <input type="text" name="reference_number"
                maxlength="100">
            </label>

            <label>
              Notes (Optional)
              <textarea name="notes" rows="2"></textarea>
            </label>

            <button type="submit" class="primary">
              Save Expense
            </button>

            <p id="gppExpenseMessage" role="status"></p>
          </form>

          <h3>Expense Records</h3>

          <div class="scroll">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Amount</th>
                  <th>Payment Method</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                ${expenses.length ? expenses.map(item => `
                  <tr>
                    <td>${this.escape(item.expense_date)}</td>
                    <td>${this.escape(item.category)}</td>
                    <td>${this.escape(item.description)}</td>
                    <td>${this.peso(item.amount)}</td>
                    <td>${this.escape(item.payment_method)}</td>
                    <td>
                      <button type="button"
                        data-action="edit"
                        data-id="${this.escape(item.id)}">
                        Edit
                      </button>
                      <button type="button"
                        data-action="delete"
                        data-id="${this.escape(item.id)}">
                        Delete
                      </button>
                    </td>
                  </tr>
                `).join("") : `
                  <tr>
                    <td colspan="6">No expense records found.</td>
                  </tr>
                `}
              </tbody>
            </table>
          </div>
        </div>
      `;

      const form = document.getElementById("gppExpenseForm");

      form.addEventListener("submit", async event => {
        event.preventDefault();

        const message = document.getElementById("gppExpenseMessage");
        const formData = new FormData(form);

        const expense = {
          expense_date: formData.get("expense_date"),
          category: formData.get("category"),
          description: formData.get("description").trim(),
          amount: Number(formData.get("amount")),
          payment_method: formData.get("payment_method") || null,
          reference_number: formData.get("reference_number") || null,
          notes: formData.get("notes") || null
        };

        if (!expense.description || !Number.isFinite(expense.amount) ||
            expense.amount <= 0) {
          message.textContent = "Please enter valid expense details.";
          return;
        }

        const { error } = await sb
          .from("gpp_expenses")
          .insert(expense);

        if (error) {
          console.error(error);
          message.textContent = "Unable to save expense.";
          return;
        }

        alert("Expense successfully recorded.");
await this.render();
await this.refreshFinancialStatements();
      });

      container.querySelectorAll("[data-action]").forEach(button => {
        button.addEventListener("click", async () => {
          const id = button.dataset.id;

          if (button.dataset.action === "delete") {
            if (!confirm("Are you sure you want to delete this expense record?")) {
              return;
            }

            const { error } = await sb
              .from("gpp_expenses")
              .delete()
              .eq("id", id);

            if (error) {
              alert("Unable to delete expense.");
              console.error(error);
              return;
            }

            alert("Expense deleted.");
await this.render();
await this.refreshFinancialStatements();
          }

          if (button.dataset.action === "edit") {
            await this.editExpense(id);
          }
        });
      });
    },

    async editExpense(id) {
      const { data, error } = await sb
        .from("gpp_expenses")
        .select("*")
        .eq("id", id)
        .single();

      if (error || !data) {
        alert("Unable to retrieve expense.");
        return;
      }

      const description = prompt("Expense description:", data.description);
      if (description === null) return;

      const amountInput = prompt("Expense amount:", data.amount);
      if (amountInput === null) return;

      const amount = Number(amountInput);

      if (!description.trim() || !Number.isFinite(amount) || amount <= 0) {
        alert("Invalid expense details.");
        return;
      }

      const { error: updateError } = await sb
        .from("gpp_expenses")
        .update({
          description: description.trim(),
          amount: amount,
          updated_at: new Date().toISOString()
        })
        .eq("id", id);

      if (updateError) {
        console.error(updateError);
        alert("Unable to update expense.");
        return;
      }

      alert("Expense updated.");
await this.render();
await this.refreshFinancialStatements();
    }
  };

  window.GPPExpenseManagement = module;
})();

