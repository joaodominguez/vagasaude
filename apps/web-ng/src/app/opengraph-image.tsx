import { ImageResponse } from "next/og";
import { MARK_CROSS } from "@/components/brand";

export const runtime = "nodejs";
export const alt = "MedJobs Nigeria: Healthcare Jobs in Nigeria";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          background:
            "linear-gradient(145deg, #07111a 0%, #0f2930 48%, #134e4a 100%)",
          color: "#f8fafc",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="64" height="64" viewBox="0 0 40 40">
            <rect width="40" height="40" rx="10" fill="#14b8a6" />
            <path d={MARK_CROSS} fill="#07111a" />
          </svg>
          <div style={{ display: "flex", fontSize: 52, fontWeight: 800, letterSpacing: "-0.04em" }}>
            Med<span style={{ color: "#3fc9c9" }}>Jobs</span>
            <span style={{ color: "#94a3b8" }}>.ng</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{
              fontSize: 64,
              fontWeight: 850,
              lineHeight: 1.08,
              letterSpacing: "-0.05em",
              maxWidth: 980,
            }}
          >
            Healthcare jobs in Nigeria
          </div>
          <div style={{ fontSize: 28, color: "#99f6e4", maxWidth: 820 }}>
            Hospital, clinic and NGO jobs, recruitment exercises and salary tables, with sources.
          </div>
        </div>

        <div style={{ fontSize: 24, color: "#cbd5e1" }}>medjobs.ng</div>
      </div>
    ),
    { ...size },
  );
}
