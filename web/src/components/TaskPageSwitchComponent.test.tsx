import { generateBusiness } from "@businessnjgovnavigator/shared/test";
import { screen } from "@testing-library/react";
import { TaskPageSwitchComponent } from "@/components/TaskPageSwitchComponent";
import { generateFormationDbaContent, generateRoadmap, generateTask } from "@/test/factories";
import { renderWithUserData } from "@/test/render/renderWithUserData";

describe("TaskPageSwitchComponent", () => {
  const initialFeatureCigaretteLicense = process.env.FEATURE_CIGARETTE_LICENSE;

  afterEach(() => {
    process.env.FEATURE_CIGARETTE_LICENSE = initialFeatureCigaretteLicense;
  });

  describe("when business and roadmap are unavailable", () => {
    const renderWithoutBusinessOrRoadmap = (taskId: string, contentMd = ""): void => {
      renderWithUserData(
        <TaskPageSwitchComponent
          task={generateTask({ id: taskId, contentMd })}
          displayContent={{ formationDbaContent: generateFormationDbaContent({}) }}
        />,
      );
    };

    it("renders the x-ray search for the x-ray registration task", () => {
      renderWithoutBusinessOrRoadmap("xray-reg");
      expect(screen.getByTestId("check-status-tab")).toBeInTheDocument();
    });

    it("renders the task's own content for other tasks", () => {
      renderWithoutBusinessOrRoadmap("some-other-task", "some task content");
      expect(screen.getByText("some task content")).toBeInTheDocument();
      expect(screen.queryByTestId("check-status-tab")).not.toBeInTheDocument();
    });
  });

  describe("FEATURE_CIGARETTE_LICENSE feature flag", () => {
    const task = generateTask({ id: "cigarette-license" });
    const roadmap = generateRoadmap({});
    const business = generateBusiness({});
    const displayContent = {
      formationDbaContent: generateFormationDbaContent({}),
    };

    it("renders multi step cigarette task when true", () => {
      process.env.FEATURE_CIGARETTE_LICENSE = "true";

      renderWithUserData(
        <TaskPageSwitchComponent
          task={task}
          displayContent={displayContent}
          business={business}
          roadmap={roadmap}
        />,
      );

      const firstTab = screen.getAllByRole("tab")[0];
      expect(firstTab).toHaveAttribute("aria-selected", "true");
    });

    it("renders static content cigarette task when not true", () => {
      process.env.FEATURE_CIGARETTE_LICENSE = "some other string";

      renderWithUserData(
        <TaskPageSwitchComponent
          task={task}
          displayContent={displayContent}
          business={business}
          roadmap={roadmap}
        />,
      );
      expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    });
  });
});
