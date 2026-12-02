import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HardwareExplorer from "./HardwareExplorer";

describe("hardware explorer", () => {
  it("keeps component details available in the WebGL fallback and updates selection", () => {
    render(<HardwareExplorer />);

    expect(screen.getByRole("img", { name: /conceptual quadcopter schematic/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "MicroAir743v2 · PX4" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Flight battery" }));

    expect(screen.getByRole("heading", { name: "Flight battery" })).toBeInTheDocument();
    expect(screen.getByText(/exact battery specification/i)).toBeInTheDocument();
  });
});
