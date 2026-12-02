import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import Presentation from "./Presentation";
import { SimulationProvider } from "../simulation/SimulationContext";

describe("C-Day presentation mode", () => {
  it("supports next, previous, and keyboard stage navigation", () => {
    render(
      <SimulationProvider>
        <MemoryRouter>
          <Presentation />
        </MemoryRouter>
      </SimulationProvider>,
    );
    expect(screen.getByRole("heading", { name: "Project introduction" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("heading", { name: "The problem" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("heading", { name: "Our solution" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByRole("heading", { name: "The problem" })).toBeInTheDocument();
  });

  it("shows resumed simulated packets on the node-handoff stage", () => {
    render(
      <SimulationProvider>
        <MemoryRouter>
          <Presentation />
        </MemoryRouter>
      </SimulationProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Go to stage 7: Node handoff" }));
    expect(screen.getByRole("heading", { name: "Node handoff" })).toBeInTheDocument();
    expect(screen.getByText(/Simulated packets generated: 18 · Route: D3 → D1 → GS/)).toBeInTheDocument();
  });

  it("discloses the unresolved timing definitions in the validation stage", () => {
    render(
      <SimulationProvider>
        <MemoryRouter>
          <Presentation />
        </MemoryRouter>
      </SimulationProvider>,
    );
    for (let index = 0; index < 7; index += 1) {
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
    }
    expect(screen.getByRole("heading", { name: "Engineering validation" })).toBeInTheDocument();
    expect(screen.getByText(/four-second reroute statement and five-second timeout/i)).toBeInTheDocument();
  });
});
