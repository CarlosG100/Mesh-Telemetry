import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import MeshNetworkScene from "./MeshNetworkScene";

describe("3D network scene", () => {
  it("provides an accessible route diagram when WebGL is unavailable", () => {
    render(<MeshNetworkScene route={["D3", "D1", "GS"]} />);
    expect(screen.getByText(/Interactive 3D is unavailable/i)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Network route: D3 → D1 → GS" })).toBeInTheDocument();
  });
});
