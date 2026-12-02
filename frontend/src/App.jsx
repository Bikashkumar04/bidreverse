import { useEffect, useState } from "react";

import "./App.css";
import CreateRFQ from "./CreateRFQ";
import AuctionDetails from "./AuctionDetails";

function formatDate(value) {
  return new Date(value).toLocaleString();
}

export default function App() {
  const [auctions, setAuctions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError("");

    async function loadAuctions() {
      try {
        const response = await fetch("/api/rfqs", {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Could not load auctions");
        }

        const data = await response.json();

        if (!controller.signal.aborted) {
          setAuctions(data);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadAuctions();

    return () => controller.abort();
  }, [refreshKey]);

  // Render the selected auction outside useEffect.
  if (selectedId !== null) {
    return (
      <AuctionDetails
        key={selectedId}
        rfqId={selectedId}
        onBack={() => {
          setSelectedId(null);
          setRefreshKey((value) => value + 1);
        }}
      />
    );
  }

  return (
    <main className="container">
      <header>
        <p className="eyebrow">RFQ MANAGEMENT</p>
        <h1>British Auctions</h1>
        <p>Track supplier quotes and auction deadlines.</p>
      </header>

      <div className="actions">
        <button onClick={() => setShowCreate(true)}>
          + Create RFQ
        </button>

        <button
          className="secondary"
          disabled={loading}
          onClick={() => {
            setRefreshKey((value) => value + 1);
          }}
        >
          Refresh
        </button>
      </div>

      {showCreate && (
        <CreateRFQ
          onCancel={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            setRefreshKey((value) => value + 1);
          }}
        />
      )}

      {loading && <p>Loading auctions...</p>}

      {error && <p role="alert">{error}</p>}

      {!loading && !error && auctions.length === 0 && (
        <p>No auctions yet. Click Create RFQ to add one.</p>
      )}

      {!loading && !error && auctions.length > 0 && (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>RFQ</th>
                <th>Lowest quote</th>
                <th>Current close</th>
                <th>Forced close</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {auctions.map((auction) => (
                <tr key={auction.id}>
                  <td>
                    <button
                      className="link-button"
                      onClick={() => {
                        setSelectedId(auction.id);
                      }}
                    >
                      {auction.name}
                    </button>

                    <small>{auction.reference_id}</small>
                  </td>

                  <td>
                    {auction.current_lowest_bid === null
                      ? "No bids"
                      : Number(
                          auction.current_lowest_bid
                        ).toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                  </td>

                  <td>
                    {formatDate(auction.current_close_at)}
                  </td>

                  <td>
                    {formatDate(auction.forced_close_at)}
                  </td>

                  <td>
                    <span
                      className={`status ${auction.status}`}
                    >
                      {auction.status.replaceAll("_", " ")}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}