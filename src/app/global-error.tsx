"use client";

/**
 * Last resort for a failure in the root layout itself. The layout's styles
 * and fonts are gone at this point, so it brings its own.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="de">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#faf8f3",
          color: "#151a28",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
        }}
      >
        <title>Fehler · MietCheck Map</title>
        <main style={{ padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 32, fontWeight: 600 }}>Da ist etwas schiefgelaufen.</h1>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: 16,
              padding: "12px 24px",
              border: 0,
              borderRadius: 999,
              background: "#151a28",
              color: "#faf8f3",
              font: "inherit",
              cursor: "pointer",
            }}
          >
            Noch einmal versuchen
          </button>
        </main>
      </body>
    </html>
  );
}
