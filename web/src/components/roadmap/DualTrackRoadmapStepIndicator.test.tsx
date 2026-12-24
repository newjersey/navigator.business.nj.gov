import { render, screen } from "@testing-library/react";
import { DualTrackRoadmapStepIndicator } from "@/components/roadmap/DualTrackRoadmapStepIndicator";

describe("DualTrackRoadmapStepIndicator", () => {
  it("renders the accessible step number", () => {
    render(<DualTrackRoadmapStepIndicator stepNumber={2} active={false} />);

    expect(screen.getByText("Step 2")).toBeInTheDocument();
  });

  it("marks an active step", () => {
    const { rerender } = render(<DualTrackRoadmapStepIndicator stepNumber={2} active={true} />);

    expect(screen.getByTestId("learn-step-indicator")).toHaveClass("learn-step-indicator--active");

    rerender(<DualTrackRoadmapStepIndicator stepNumber={2} active={false} />);

    expect(screen.getByTestId("learn-step-indicator")).not.toHaveClass(
      "learn-step-indicator--active",
    );
  });
});
