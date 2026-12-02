import { useEffect, useState } from "react";

import BidForm from "./BidForm";
import Countdown from "./Countdown";

function formatDate(value) {
  return new Date(value).toLocaleString();
}

function formatMoney(value) {
  return Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function AuctionDetails({ rfqId, onBack }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer;

    setError("");

    async function load() {
      try {
        const urls = [
          `/api/rfqs/${rfqId}`,
          `/api/rfqs/${rfqId}/rankings`,
          `/api/rfqs/${rfqId}/activity`,
        ];

        const responses = await Promise.all(
          urls.map((url) =>
            fetch(url, { signal: controller.signal })
          )
        );

        if (responses.some((response) => !response.ok)) {
          throw new Error("Could not refresh auction details");
        }

        const [rfq, rankings, activity] = await Promise.all(
          responses.map((response) => response.json())
        );

        if (!controller.signal.aborted) {
          setData({ rfq, rankings, activity });
          setError("");
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          timer = setTimeout(load, 5000);
        }
      }
    }

    load();

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [rfqId, refreshKey]);

  const currentData = data?.rfq.id === rfqId ? data : null;

  return (
    <main className="container">
      <button className="secondary" onClick={onBack}>
        ← Back to auctions
      </button>

      {error && <p role="alert">{error}</p>}

      {!currentData && !error && <p>Loading auction...</p>}

      {currentData && (
        <>
          <header className="details-header">
            <p className="eyebrow">
              {currentData.rfq.reference_id}
            </p>

            <h1>{currentData.rfq.name}</h1>

            <span className={`status ${currentData.rfq.status}`}>
              {currentData.rfq.status.replaceAll("_", " ")}
            </span>
          </header>

          <section className="summary-grid">
            <div className="summary-card">
              <small>Lowest quote</small>
              <strong>
                {currentData.rfq.current_lowest_bid === null
                  ? "No bids yet"
                  : formatMoney(
                      currentData.rfq.current_lowest_bid
                    )}
              </strong>
            </div>

            <div className="summary-card">
              <small>Current close</small>
              <strong>
                {formatDate(currentData.rfq.current_close_at)}
              </strong>
            </div>

            <div className="summary-card">
              <small>Forced close</small>
              <strong>
                {formatDate(currentData.rfq.forced_close_at)}
              </strong>
            </div>
          </section>

          <section className="form-card">
            <h2>
              {currentData.rfq.status === "scheduled"
                ? "Auction starts in"
                : "Time remaining"}
            </h2>

            {["scheduled", "active"].includes(
              currentData.rfq.status
            ) ? (
              <Countdown
                deadline={
                  currentData.rfq.status === "scheduled"
                    ? currentData.rfq.start_at
                    : currentData.rfq.current_close_at
                }
                serverTime={currentData.rfq.server_time}
              />
            ) : (
              <strong>Auction closed</strong>
            )}
          </section>

          <BidForm
            key={rfqId}
            rfqId={rfqId}
            disabled={
              currentData.rfq.status !== "active" ||
              Boolean(error)
            }
            onSubmitted={() => {
              setRefreshKey((value) => value + 1);
            }}
          />

          <section className="form-card">
            <h2>Auction configuration</h2>

            <dl className="config-grid">
              <div>
                <dt>Bid start</dt>
                <dd>{formatDate(currentData.rfq.start_at)}</dd>
              </div>

              <div>
                <dt>Original close</dt>
                <dd>
                  {formatDate(currentData.rfq.initial_close_at)}
                </dd>
              </div>

              <div>
                <dt>Pickup / service date</dt>
                <dd>{currentData.rfq.service_date}</dd>
              </div>

              <div>
                <dt>British Auction extensions</dt>
                <dd>
                  {currentData.rfq.british_auction_enabled
                    ? "Enabled"
                    : "Disabled"}
                </dd>
              </div>

              <div>
                <dt>Trigger window</dt>
                <dd>
                  {currentData.rfq.trigger_window_minutes} minutes
                </dd>
              </div>

              <div>
                <dt>Extension duration</dt>
                <dd>
                  {currentData.rfq.extension_minutes} minutes
                </dd>
              </div>

              <div>
                <dt>Extension trigger</dt>
                <dd>
                  {currentData.rfq.extension_trigger.replaceAll(
                    "_",
                    " "
                  )}
                </dd>
              </div>
            </dl>
          </section>

          <section>
            <h2>Supplier rankings</h2>
            <p>Each supplier’s latest accepted quote.</p>

            {currentData.rankings.length === 0 ? (
              <p>No supplier quotes yet.</p>
            ) : (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Rank</th>
                      <th>Supplier / Carrier</th>
                      <th>Freight</th>
                      <th>Origin</th>
                      <th>Destination</th>
                      <th>Total</th>
                      <th>Transit</th>
                      <th>Valid until</th>
                    </tr>
                  </thead>

                  <tbody>
                    {currentData.rankings.map((bid) => (
                      <tr key={bid.id}>
                        <td>
                          <strong>L{bid.rank}</strong>
                        </td>

                        <td>
                          {bid.supplier_name}
                          <small>{bid.carrier_name}</small>
                        </td>

                        <td>
                          {formatMoney(bid.freight_charges)}
                        </td>

                        <td>
                          {formatMoney(bid.origin_charges)}
                        </td>

                        <td>
                          {formatMoney(bid.destination_charges)}
                        </td>

                        <td>
                          <strong>
                            {formatMoney(bid.total_price)}
                          </strong>
                        </td>

                        <td>{bid.transit_days} days</td>
                        <td>{bid.valid_until}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="activity-section">
            <h2>Recent activity</h2>
            <p>Latest 50 events. Updates every five seconds.</p>

            {currentData.activity.length === 0 ? (
              <p>No activity yet.</p>
            ) : (
              <ul className="activity-list">
                {currentData.activity.map((event) => (
                  <li key={event.id}>
                    <strong>
                      {event.event_type.replaceAll("_", " ")}
                    </strong>

                    <p>{event.reason}</p>

                    {event.previous_close_at &&
                      event.new_close_at && (
                        <p>
                          {formatDate(event.previous_close_at)}
                          {" → "}
                          {formatDate(event.new_close_at)}
                        </p>
                      )}

                    <small>
                      {formatDate(event.created_at)}
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}