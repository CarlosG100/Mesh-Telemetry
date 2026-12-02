import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import Home from "./Home";
import { SimulationProvider } from "../simulation/SimulationContext";

vi.mock("../components/MeshNetworkScene", () => ({
  default: () => <div>Procedural network scene</div>,
}));

describe("C-Day homepage", () => {
  it("shows the official project identity and working primary actions", () => {
    render(
      <SimulationProvider>
        <MemoryRouter>
          <Home navOffset="" />
        </MemoryRouter>
      </SimulationProvider>,
    );
    expect(screen.getByRole("heading", { name: /Distributed Mesh Telemetry & Node Handoff/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Launch interactive demo/i })).toHaveAttribute("href", "/demo");
    expect(screen.getByRole("link", { name: /View research poster/i })).toHaveAttribute(
      "href",
      "https://cmt3.research.microsoft.com/api/CDAY2026/Files/435",
    );
  });
});
