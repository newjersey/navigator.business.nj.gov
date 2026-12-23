import { getMergedConfig } from "@businessnjgovnavigator/shared/index";
import { screen } from "@testing-library/react";
import { DualTrackMiniRoadmap } from "@/components/roadmap/DualTrackMiniRoadmap";
import { renderWithUserData } from "@/test/render/renderWithUserData";

const Config = getMergedConfig();

describe("DualTrackMiniRoadmap", () => {
  it("renders the CMS heading and steps", () => {
    renderWithUserData(
      <DualTrackMiniRoadmap
        activeTaskId={Config.dualTrackRoadmap.learnPages.steps[1].id}
        isLearnMode={true}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 3, name: Config.dualTrackRoadmap.stepsHeader }),
    ).toBeInTheDocument();

    for (const [index, step] of Config.dualTrackRoadmap.learnPages.steps.entries()) {
      expect(screen.getByRole("link", { name: `Step ${index + 1} ${step.name}` })).toHaveAttribute(
        "href",
        `/learn/${step.id}`,
      );
    }
  });

  it("marks the active CMS step", () => {
    const activeStep = Config.dualTrackRoadmap.learnPages.steps[1];
    const inactiveStep = Config.dualTrackRoadmap.learnPages.steps[0];

    renderWithUserData(<DualTrackMiniRoadmap activeTaskId={activeStep.id} isLearnMode={true} />);

    expect(screen.getByTestId(`mini-roadmap-task-${activeStep.id}`)).toHaveClass(
      "learn-mini-roadmap-task--active",
    );
    expect(screen.getByTestId(`mini-roadmap-task-${inactiveStep.id}`)).not.toHaveClass(
      "learn-mini-roadmap-task--active",
    );
  });

  describe("dual track", () => {
    it("renders the learn mode steps if isLearnMode is true", () => {
      const activeStep = Config.dualTrackRoadmap.learnPages.steps[1];
      renderWithUserData(<DualTrackMiniRoadmap activeTaskId={activeStep.id} isLearnMode={true} />);
      for (const [index, step] of Config.dualTrackRoadmap.learnPages.steps.entries()) {
        expect(
          screen.getByRole("link", { name: `Step ${index + 1} ${step.name}` }),
        ).toHaveAttribute("href", `/learn/${step.id}`);
      }
    });

    it("renders the logged in mode steps if isLearnMode is false", () => {
      const activeStep = Config.dualTrackRoadmap.loggedInPages.steps[1];
      renderWithUserData(<DualTrackMiniRoadmap activeTaskId={activeStep.id} isLearnMode={false} />);
      for (const [index, step] of Config.dualTrackRoadmap.loggedInPages.steps.entries()) {
        expect(
          screen.getByRole("link", { name: `Step ${index + 1} ${step.name}` }),
        ).toHaveAttribute("href", `/tasks/${step.id}`);
      }
    });
  });
});
