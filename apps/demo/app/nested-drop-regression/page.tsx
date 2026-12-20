"use client";

import "@/core/styles.css";
import { Puck } from "@/core";
import type { Config, Data } from "@/core/types";
import React from "react";

/**
 * Deterministic fixture for puckeditor/puck#1955.
 *
 * Structure: Column > [Text, Row > [Panel > [Text], Panel > [Text]]]
 *
 * The panels have a generous fixed hit area so fast drawer drops can be
 * aimed unambiguously at the second (deepest) slot. The Puck `data` prop is
 * intentionally only the initial value (uncontrolled); the latest document is
 * published on `window.__nestedDropData` via onChange for the e2e assertion.
 */

const C1 = "Column-regression-1";
const R1 = "Row-regression-1";
const P1 = "Panel-regression-1";
const P2 = "Panel-regression-2";

const initialData: Data = {
  root: { props: { title: "Nested drop regression" } },
  content: [{ type: "Column", props: { id: C1, items: [] } }],
  zones: {
    [`${C1}:items`]: [
      { type: "Text", props: { id: "Text-top", text: "TOP" } },
      { type: "Row", props: { id: R1, items: [] } },
    ],
    [`${R1}:items`]: [
      { type: "Panel", props: { id: P1, items: [] } },
      { type: "Panel", props: { id: P2, items: [] } },
    ],
    [`${P1}:items`]: [
      { type: "Text", props: { id: "Text-p1", text: "PANEL ONE" } },
    ],
    [`${P2}:items`]: [
      { type: "Text", props: { id: "Text-p2", text: "PANEL TWO" } },
    ],
  },
};

const Column = ({ items: Items }: any) => (
  <div
    style={{
      border: "2px solid #2563eb",
      padding: 12,
      borderRadius: 8,
      background: "#eff6ff",
    }}
  >
    <Items
      style={{ display: "flex", flexDirection: "column", gap: 16 }}
      minEmptyHeight={80}
    />
  </div>
);

const Row = ({ items: Items }: any) => (
  <div
    style={{
      border: "2px solid #16a34a",
      padding: 12,
      borderRadius: 8,
      background: "#f0fdf4",
      display: "flex",
      gap: 16,
    }}
  >
    <Items style={{ display: "flex", gap: 16, flex: 1 }} minEmptyHeight={160} />
  </div>
);

const Panel = ({ items: Items }: any) => (
  <div
    style={{
      flex: "1 1 0",
      minWidth: 180,
      border: "2px solid #dc2626",
      padding: 16,
      borderRadius: 8,
      background: "#fef2f2",
      minHeight: 220,
    }}
  >
    <Items minEmptyHeight={160} style={{ minHeight: 170 }} />
  </div>
);

const Text = ({ text }: any) => (
  <p style={{ margin: 0, fontWeight: 600 }}>{text}</p>
);

const config: Config = {
  components: {
    Column: {
      fields: { items: { type: "slot" } },
      defaultProps: { items: [] },
      render: Column,
    },
    Row: {
      fields: { items: { type: "slot" } },
      defaultProps: { items: [] },
      render: Row,
    },
    Panel: {
      fields: { items: { type: "slot" } },
      defaultProps: { items: [] },
      render: Panel,
    },
    Text: {
      fields: { text: { type: "text" } },
      defaultProps: { text: "Text" },
      render: Text,
    },
  },
};

export default function NestedDropRegressionPage() {
  return (
    <div style={{ height: "100vh" }}>
      <Puck
        config={config}
        data={initialData}
        onChange={(d) => {
          (window as any).__nestedDropData = d;
        }}
        iframe={{ enabled: true }}
      />
    </div>
  );
}
