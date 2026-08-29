import { useEffect, useRef } from "react";
import Plotly from "plotly.js-dist-min";
import type { BoxplotPoint } from "../types";

const COLORS: Record<string, string> = { yes: "#ff0090", no: "#888888" };

export function BoxPlot({ points }: { points: BoxplotPoint[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;

    const traces = (["yes", "no"] as const).map((response) => {
      const subset = points.filter((p) => p.response === response);
      return {
        type: "box" as const,
        name: response === "yes" ? "responder" : "non-responder",
        x: subset.map((p) => p.population),
        y: subset.map((p) => p.percentage),
        marker: { color: COLORS[response] },
        boxpoints: "outliers" as const,
        notched: true,
      };
    });

    Plotly.react(ref.current, traces, {
      font: { family: "Menlo, ui-monospace, Consolas, monospace" },
      boxmode: "group",
      yaxis: { title: { text: "relative frequency (%)" }, automargin: false },
      xaxis: { title: { text: "population" }, automargin: false },
      margin: { t: 20, r: 20, b: 50, l: 60, autoexpand: false } as Partial<Plotly.Margin>,
      legend: { orientation: "h", y: -0.2 },
    }, { responsive: true, displayModeBar: false });
  }, [points]);

  return <div ref={ref} style={{ width: "100%", height: 420 }} />;
}
