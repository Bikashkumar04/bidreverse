import { useEffect, useState } from "react";

export default function BidForm({ rfqId, disabled, onSubmitted }) {
  const [suppliers, setSuppliers] = useState([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(true);
  const [supplierLoadError, setSupplierLoadError] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [supplierName, setSupplierName] = useState("");
  const [creatingSupplier, setCreatingSupplier] = useState(false);
  const [supplierError, setSupplierError] = useState("");
  const [supplierSuccess, setSupplierSuccess] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadSuppliers() {
      try {
        const items = [];
        let offset = 0;

        while (true) {
          const response = await fetch(
            `/api/suppliers?limit=100&offset=${offset}`,
            { signal: controller.signal }
          );

          if (!response.ok) {
            throw new Error("Could not load suppliers. Refresh to retry.");
          }

          const page = await response.json();
          items.push(...page);

          if (page.length < 100) {
            break;
          }

          offset += 100;
        }

        if (!controller.signal.aborted) {
          // Preserve suppliers registered while the request was loading.
          setSuppliers((current) => {
            const merged = new Map(
              items.map((supplier) => [supplier.id, supplier])
            );

            for (const supplier of current) {
              merged.set(supplier.id, supplier);
            }

            return [...merged.values()];
          });
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setSupplierLoadError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingSuppliers(false);
        }
      }
    }

    loadSuppliers();

    return () => controller.abort();
  }, []);

  async function handleCreateSupplier(event) {
    event.preventDefault();

    setSupplierError("");
    setSupplierSuccess("");

    const name = supplierName.trim();

    if (!name) {
      setSupplierError("Enter a supplier name");
      return;
    }

    setCreatingSupplier(true);

    try {
      const response = await fetch("/api/suppliers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name }),
      });

      const data = await response.json();

      if (!response.ok) {
        const message = Array.isArray(data.detail)
          ? data.detail.map((item) => item.msg).join("; ")
          : data.detail;

        throw new Error(message || "Could not register supplier");
      }

      setSuppliers((current) => [...current, data]);
      setSupplierName("");
      setSupplierSuccess(
        `${data.name} registered. Select it below to submit a quote.`
      );
    } catch (err) {
      setSupplierError(err.message);
    } finally {
      setCreatingSupplier(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    setError("");
    setSuccess("");
    setSaving(true);

    const payload = {
      supplier_id: Number(form.get("supplier_id")),
      carrier_name: form.get("carrier_name"),
      freight_charges: form.get("freight_charges"),
      origin_charges: form.get("origin_charges"),
      destination_charges: form.get("destination_charges"),
      transit_days: Number(form.get("transit_days")),
      valid_until: form.get("valid_until"),
    };

    try {
      const response = await fetch(`/api/rfqs/${rfqId}/bids`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        const message = Array.isArray(data.detail)
          ? data.detail.map((item) => item.msg).join("; ")
          : data.detail;

        throw new Error(message || "Could not submit quote");
      }

      formElement.reset();
      setSuccess("Quote accepted.");
      onSubmitted();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="form-card">
      <h2>Submit a quote</h2>

      <details className="supplier-registration">
        <summary>Register a new supplier</summary>

        <form onSubmit={handleCreateSupplier}>
          <label>
            Supplier name
            <input
              value={supplierName}
              onChange={(event) => {
                setSupplierName(event.target.value);
              }}
              maxLength={200}
              placeholder="Example: Express Logistics"
              disabled={creatingSupplier}
              required
            />
          </label>

          <button
            className="submit-quote"
            type="submit"
            disabled={creatingSupplier}
          >
            {creatingSupplier
              ? "Registering..."
              : "Register supplier"}
          </button>

          {supplierError && (
            <p role="alert">{supplierError}</p>
          )}

          {supplierSuccess && (
            <p role="status">{supplierSuccess}</p>
          )}
        </form>
      </details>

      {loadingSuppliers && <p>Loading suppliers...</p>}

      {supplierLoadError && (
        <p role="alert">{supplierLoadError}</p>
      )}

      {!loadingSuppliers && suppliers.length === 0 && (
        <p>Register a supplier above to submit quotes.</p>
      )}

      <form onSubmit={handleSubmit}>
        <fieldset
          className="bid-fields"
          disabled={
            disabled ||
            saving ||
            loadingSuppliers ||
            suppliers.length === 0
          }
        >
          <div className="form-grid">
            <label>
              Supplier
              <select
                name="supplier_id"
                defaultValue=""
                required
              >
                <option value="" disabled>
                  Select supplier
                </option>

                {suppliers.map((supplier) => (
                  <option
                    key={supplier.id}
                    value={supplier.id}
                  >
                    {supplier.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Carrier name
              <input
                name="carrier_name"
                maxLength={200}
                required
              />
            </label>

            {[
              ["freight_charges", "Freight charges"],
              ["origin_charges", "Origin charges"],
              ["destination_charges", "Destination charges"],
            ].map(([name, label]) => (
              <label key={name}>
                {label}
                <input
                  name={name}
                  type="number"
                  min="0"
                  max="9999999999.99"
                  step="0.01"
                  required
                />
              </label>
            ))}

            <label>
              Transit time — days
              <input
                name="transit_days"
                type="number"
                min="1"
                step="1"
                required
              />
            </label>

            <label>
              Quote valid until
              <input
                name="valid_until"
                type="date"
                required
              />
            </label>
          </div>

          <button
            className="submit-quote"
            type="submit"
          >
            {saving ? "Submitting..." : "Submit quote"}
          </button>
        </fieldset>

        {disabled && (
          <p>Bidding is currently unavailable.</p>
        )}

        {error && <p role="alert">{error}</p>}

        {success && <p role="status">{success}</p>}
      </form>
    </section>
  );
}