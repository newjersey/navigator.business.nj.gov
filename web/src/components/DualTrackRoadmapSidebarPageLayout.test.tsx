import { ConfigContext } from "@businessnjgovnavigator/shared";
import { getMergedConfig } from "@businessnjgovnavigator/shared/contexts";
import {
  generateBusiness,
  generateProfileData,
  generateUser,
  generateUserDataForBusiness,
} from "@businessnjgovnavigator/shared/test/factories";
import type * as materialUi from "@mui/material";
import { useMediaQuery } from "@mui/material";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { DualTrackRoadmapSidebarPageLayout } from "@/components/DualTrackRoadmapSidebarPageLayout";
import { IsAuthenticated } from "@/lib/auth/AuthContext";
import { templateEval } from "@/lib/utils/helpers";
import { withAuth } from "@/test/helpers/helpers-renderers";
import { WithStatefulUserData } from "@/test/mock/withStatefulUserData";

function mockMaterialUI(): typeof materialUi {
  return {
    ...jest.requireActual("@mui/material"),
    useMediaQuery: jest.fn(),
  };
}

jest.mock("@mui/material", () => mockMaterialUI());

const Config = getMergedConfig();
const activeStep = Config.dualTrackRoadmap.learnPages.steps[0];
const getStepCounterText = (currentStep: number, isLearnMode: boolean): string =>
  templateEval(Config.dualTrackRoadmap.stepCounterText, {
    currentStep: String(currentStep),
    totalSteps: isLearnMode
      ? String(Config.dualTrackRoadmap.learnPages.steps.length)
      : String(Config.dualTrackRoadmap.loggedInPages.steps.length),
  });

describe("<DualTrackRoadmapSidebarPageLayout />", () => {
  beforeEach(() => {
    process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "true";
    (useMediaQuery as jest.Mock).mockReturnValue(false);
  });

  type RenderProps = {
    hideMiniRoadmap?: boolean;
    isLearnMode?: boolean;
  };

  const renderDualTrackRoadmapSidebarPageLayout = (props: RenderProps) => {
    const business = generateBusiness({
      profileData: generateProfileData({
        businessPersona: "STARTING",
      }),
    });
    const userData = generateUserDataForBusiness(business, {
      user: generateUser({ onboardedAsLearningUser: props.isLearnMode }),
    });
    render(
      withAuth(
        <WithStatefulUserData initialUserData={userData}>
          <DualTrackRoadmapSidebarPageLayout
            taskId={activeStep.id}
            hideMiniRoadmap={props.hideMiniRoadmap}
          >
            Page content
          </DualTrackRoadmapSidebarPageLayout>
          ,
        </WithStatefulUserData>,
        {
          activeUser: undefined,
          isAuthenticated: props.isLearnMode ? IsAuthenticated.FALSE : IsAuthenticated.TRUE,
        },
      ),
    );
  };

  it("shows the active step and expands the mobile step navigation", () => {
    renderDualTrackRoadmapSidebarPageLayout({ isLearnMode: true });
    const accordion = screen.getByRole("group");
    const summaryTitle = screen.getByText(activeStep.name, { selector: "summary span" });

    expect(accordion).not.toHaveAttribute("open");
    expect(screen.getByText(getStepCounterText(1, true))).toBeInTheDocument();
    expect(summaryTitle).toBeInTheDocument();
    expect(screen.getByText("Page content")).toBeInTheDocument();

    fireEvent.click(summaryTitle);

    expect(accordion).toHaveAttribute("open");
    const navigation = screen.getByRole("navigation", {
      name: Config.dualTrackRoadmap.stepsHeader,
    });
    expect(within(navigation).getAllByRole("link")).toHaveLength(
      Config.dualTrackRoadmap.learnPages.steps.length,
    );
    const activeTask = within(navigation).getByTestId(`mini-roadmap-task-${activeStep.id}`);
    expect(within(navigation).getAllByRole("link")[0]).toHaveAttribute(
      "href",
      `/learn/${activeStep.id}`,
    );
    expect(activeTask).toHaveClass("learn-mini-roadmap-task--active");

    fireEvent.click(summaryTitle);
    expect(accordion).not.toHaveAttribute("open");
  });

  it("keeps the existing desktop sidebar", () => {
    (useMediaQuery as jest.Mock).mockReturnValue(true);
    renderDualTrackRoadmapSidebarPageLayout({ isLearnMode: true });

    const navigation = screen.getByRole("navigation", { name: "Secondary" });
    expect(within(navigation).getByText(Config.dualTrackRoadmap.stepsHeader)).toBeInTheDocument();
    expect(within(navigation).getAllByRole("link")).toHaveLength(
      Config.dualTrackRoadmap.learnPages.steps.length,
    );
  });

  it("uses the configured counter wording", () => {
    const stepCounterText = "${currentStep}/${totalSteps}";
    render(
      <ConfigContext.Provider
        value={{
          config: {
            ...Config,
            dualTrackRoadmap: { ...Config.dualTrackRoadmap, stepCounterText },
          },
          setOverrides: jest.fn(),
        }}
      >
        <WithStatefulUserData initialUserData={undefined}>
          <DualTrackRoadmapSidebarPageLayout taskId={activeStep.id}>
            Page content
          </DualTrackRoadmapSidebarPageLayout>
        </WithStatefulUserData>
      </ConfigContext.Provider>,
    );

    expect(
      screen.getByText(`1/${Config.dualTrackRoadmap.loggedInPages.steps.length}`),
    ).toBeInTheDocument();
  });

  it("updates the active step while keeping the accordion open", () => {
    const { rerender } = render(
      <WithStatefulUserData initialUserData={undefined}>
        <DualTrackRoadmapSidebarPageLayout taskId={activeStep.id}>
          Page content
        </DualTrackRoadmapSidebarPageLayout>
      </WithStatefulUserData>,
    );
    fireEvent.click(screen.getByText(activeStep.name, { selector: "summary span" }));

    const nextStep = Config.dualTrackRoadmap.loggedInPages.steps[1];
    rerender(
      <WithStatefulUserData initialUserData={undefined}>
        <DualTrackRoadmapSidebarPageLayout taskId={nextStep.id}>
          Page content
        </DualTrackRoadmapSidebarPageLayout>
      </WithStatefulUserData>,
    );

    expect(screen.getByRole("group")).toHaveAttribute("open");
    expect(screen.getByText(getStepCounterText(2, false))).toBeInTheDocument();
    expect(screen.getByText(nextStep.name, { selector: "summary span" })).toBeInTheDocument();
  });

  it("hides the mobile navigation when the roadmap is disabled", () => {
    renderDualTrackRoadmapSidebarPageLayout({ hideMiniRoadmap: true });

    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });
});
