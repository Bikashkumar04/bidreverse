import { useState } from "react";

export default function CreateRFQ({ onCreated, onCancel }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const form = new FormData(event.currentTarget);

    // Convert the user's local time to UTC.
    const start = new Date(form.get("start_at"));
    const close = new Date(form.get("initial_close_at"));
    const forced = new Date(form.get("forced_close_at"));

    if (close <= start || forced <= close) {
      setError(
        "Close must be after start, and forced close must be after close."
      );
      return;
    }

    const payload = {
      reference_id: form.get("reference_id"),
      name: form.get("name"),
      start_at: start.toISOString(),
      initial_close_at: close.toISOString(),
      forced_close_at: forced.toISOString(),
      service_date: form.get("service_date"),
      british_auction_enabled:
        form.get("british_auction_enabled") === "on",
      trigger_window_minutes: Number(
        form.get("trigger_window_minutes")
      ),
      extension_minutes: Number(form.get("extension_minutes")),
      extension_trigger: form.get("extension_trigger"),
    };

    setSaving(true);

    try {
      const response = await fetch("/api/rfqs", {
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

        throw new Error(message || "Could not create RFQ");
      }

      onCreated(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="form-card">
      <h2>Create RFQ</h2>
      <p>Enter all auction times in your local timezone.</p>

      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <label>
            Reference ID
            <input name="reference_id" maxLength={100} required />
          </label>

          <label>
            RFQ name
            <input name="name" maxLength={200} required />
          </label>

          <label>
            Bid start
            <input name="start_at" type="datetime-local" required />
          </label>

          <label>
            Initial bid close
            <input
              name="initial_close_at"
              type="datetime-local"
              required
            />
          </label>

          <label>
            Forced bid close
            <input
              name="forced_close_at"
              type="datetime-local"
              required
            />
          </label>

          <label>
            Pickup / service date
            <input name="service_date" type="date" required />
          </label>

          <label>
            Trigger window — minutes
            <input
              name="trigger_window_minutes"
              type="number"
              min="1"
              step="1"
              defaultValue="10"
              required
            />
          </label>

          <label>
            Extension duration — minutes
            <input
              name="extension_minutes"
              type="number"
              min="1"
              step="1"
              defaultValue="5"
              required
            />
          </label>

          <label>
            Extension trigger
            <select name="extension_trigger">
              <option value="bid_received">Bid received</option>
              <option value="any_rank_change">
                Any supplier rank change
              </option>
              <option value="l1_change">
                Lowest bidder changes
              </option>
            </select>
          </label>
        </div>

        <label className="checkbox-row">
          <input
            name="british_auction_enabled"
            type="checkbox"
            defaultChecked
          />
          Enable British Auction extensions
        </label>

        {error && <p role="alert">{error}</p>}

        <div className="actions">
          <button type="submit" disabled={saving}>
            {saving ? "Creating..." : "Create RFQ"}
          </button>

          <button
            type="button"
            className="secondary"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}