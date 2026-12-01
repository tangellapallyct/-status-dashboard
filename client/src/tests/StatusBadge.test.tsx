import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Service, Status } from "@status/shared";
import { StatusBadge } from "../components/StatusBadge.tsx";
import { SummaryBar, overallStatus } from "../components/SummaryBar.tsx";

describe("StatusBadge", () => {
  it.each<[Status, string]>([
    ["up", "Operational"],
    ["degraded", "Degraded"],
    ["down", "Down"],
  ])("shows a text label for %s, not colour alone", (status, label) => {
    const { container } = render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    // The icon is decorative; screen readers should only hear the label.
    expect(container.querySelector(".badge__icon")).toHaveAttribute("aria-hidden", "true");
  });
});

const service = (id: string, status: Status): Service => ({
  id,
  name: id,
  description: "",
  status,
  latencyMs: status === "down" ? null : 50,
  uptimePercent: 99.9,
  lastCheckedAt: new Date().toISOString(),
  activeIncident: null,
});

describe("SummaryBar", () => {
  it("counts operational services and reports the worst status", () => {
    const services = [service("a", "up"), service("b", "up"), service("c", "degraded"), service("d", "up")];
    render(<SummaryBar services={services} lastUpdated={Date.now()} refreshing={false} onRefresh={() => {}} />);

    expect(screen.getByText("3 of 4 services operational")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Some services are degraded" })).toBeInTheDocument();
  });

  it("treats any outage as the overall status", () => {
    expect(overallStatus([service("a", "degraded"), service("b", "down")])).toBe("down");
    expect(overallStatus([service("a", "up")])).toBe("up");
  });
});
