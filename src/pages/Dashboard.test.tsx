import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Dashboard from "./Dashboard";
import { SimulationProvider } from "../simulation/SimulationContext";

describe("simulated telemetry console", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("generates packets and updates delivery metrics from simulation state", async () => {
    vi.useFakeTimers();
    render(
      <SimulationProvider>
        <Dashboard />
      </SimulationProvider>,
    );
    expect(screen.getByText("Packets sent").nextElementSibling).toHaveTextContent("0");
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(screen.getByText("Packets sent").nextElementSibling).toHaveTextContent("4");
    expect(screen.getByText("Packet delivery").nextElementSibling).not.toHaveTextContent("—");
  });

  it("waits for the heartbeat timeout before selecting a valid relay-failure route", async () => {
    vi.useFakeTimers();
    render(
      <SimulationProvider>
        <Dashboard />
      </SimulationProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    fireEvent.click(screen.getByRole("button", { name: "Disconnect D2" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(screen.getByText(/Failure detection pending/)).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByText("Network status").nextElementSibling).toHaveTextContent("Failure detected");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(screen.getByTitle("D3 → D1 → GS")).toBeInTheDocument();
    expect(screen.getByText(/heartbeat timeout after 5s/)).toBeInTheDocument();
  });

  it("exports the generated simulated event log as CSV", async () => {
    vi.useFakeTimers();
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:simulation");
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(
      <SimulationProvider>
        <Dashboard />
      </SimulationProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    createObjectURL.mockRestore();
    click.mockRestore();
  });
});
