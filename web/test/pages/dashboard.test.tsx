import { generateOwningProfileData, OperatingPhaseId } from "@businessnjgovnavigator/shared/";
import { SIDEBAR_CARDS } from "@businessnjgovnavigator/shared/domain-logic/sidebarCards";
import {
  generateBusiness,
  generatePreferences,
  generateProfileData,
  generateUser,
  generateUserDataForBusiness,
} from "@businessnjgovnavigator/shared/test";
import type {
  RoadmapDisplayContent,
  SidebarCardContent,
} from "@businessnjgovnavigator/shared/types";
import type { Business } from "@businessnjgovnavigator/shared/userData";
import type * as materialUi from "@mui/material";
import { createTheme, ThemeProvider, useMediaQuery } from "@mui/material";
import { render, screen, waitFor } from "@testing-library/react";
import { IsAuthenticated } from "@/lib/auth/AuthContext";
import { QUERIES, ROUTES } from "@/lib/domain-logic/routes";
import DashboardPage from "@/pages/dashboard";
import { generateSidebarCardContent, generateXrayRenewalCalendarEvent } from "@/test/factories";
import { withAuth } from "@/test/helpers/helpers-renderers";
import { mockPush, useMockRouter } from "@/test/mock/mockRouter";
import { useMockRoadmap } from "@/test/mock/mockUseRoadmap";
import {
  setMockUserDataResponse,
  useMockBusiness,
  useMockUserData,
} from "@/test/mock/mockUseUserData";
import {
  currentBusiness,
  setupStatefulUserDataContext,
  userDataWasNotUpdated,
  WithStatefulUserData,
} from "@/test/mock/withStatefulUserData";

function mockMaterialUI(): typeof materialUi {
  return {
    ...jest.requireActual("@mui/material"),
    useMediaQuery: jest.fn(),
  };
}

const setDesktopScreen = (value: boolean): void => {
  (useMediaQuery as jest.Mock).mockImplementation(() => {
    return value;
  });
};
jest.mock("@mui/material", () => mockMaterialUI());
jest.mock("next/compat/router", () => ({ useRouter: jest.fn() }));
jest.mock("@/lib/data-hooks/useUserData", () => ({ useUserData: jest.fn() }));
jest.mock("@/lib/data-hooks/useRoadmap", () => ({ useRoadmap: jest.fn() }));
jest.mock("@/lib/roadmap/buildUserRoadmap", () => ({ buildUserRoadmap: jest.fn() }));

const createDisplayContent = (
  sidebar?: Record<string, SidebarCardContent>,
): RoadmapDisplayContent => {
  return {
    sidebarDisplayContent: sidebar ?? {
      welcome: generateSidebarCardContent({}),
    },
  };
};

describe("dashboard page", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    useMockBusiness({ onboardingFormProgress: "COMPLETED" });
    useMockRoadmap({});
    useMockRouter({});
    jest.useFakeTimers();
  });

  const renderDashboardPage = ({
    isAuthenticated = IsAuthenticated.UNKNOWN,
  }: {
    readonly isAuthenticated?: IsAuthenticated;
  } = {}): void => {
    render(
      withAuth(
        <ThemeProvider theme={createTheme()}>
          <DashboardPage
            operateReferences={{}}
            displayContent={createDisplayContent()}
            fundings={[]}
            certifications={[]}
            municipalities={[]}
            anytimeActionTasks={[]}
            anytimeActionLicenseReinstatements={[]}
            licenseEvents={[]}
            xrayRenewalEvent={generateXrayRenewalCalendarEvent({})}
            commonBusinessTasks={[]}
          />
        </ThemeProvider>,
        { isAuthenticated },
      ),
    );
  };

  const renderStatefulDashboardComponent = (business: Business): void => {
    setupStatefulUserDataContext();

    render(
      <WithStatefulUserData
        initialUserData={generateUserDataForBusiness(business ?? generateBusiness({}))}
      >
        <ThemeProvider theme={createTheme()}>
          <DashboardPage
            operateReferences={{}}
            displayContent={createDisplayContent()}
            fundings={[]}
            certifications={[]}
            municipalities={[]}
            anytimeActionTasks={[]}
            anytimeActionLicenseReinstatements={[]}
            licenseEvents={[]}
            xrayRenewalEvent={generateXrayRenewalCalendarEvent({})}
            commonBusinessTasks={[]}
          />
        </ThemeProvider>
      </WithStatefulUserData>,
    );
  };

  it("shows loading page if page has not loaded yet", () => {
    setMockUserDataResponse({ userData: undefined });
    renderDashboardPage();
    expect(screen.getByText("Loading", { exact: false })).toBeInTheDocument();
  });

  it("shows loading page if user not finished onboarding", () => {
    useMockBusiness({ onboardingFormProgress: "UNSTARTED" });
    renderDashboardPage();
    expect(screen.getByText("Loading", { exact: false })).toBeInTheDocument();
  });

  it("redirects to onboarding if user not finished onboarding", () => {
    useMockBusiness({ onboardingFormProgress: "UNSTARTED" });
    renderDashboardPage();
    expect(mockPush).toHaveBeenCalledWith(ROUTES.onboarding);
  });

  describe("learn mode", () => {
    const originalFlag = process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW;

    const setupLearnModeUser = (): void => {
      const business = generateBusiness({
        onboardingFormProgress: "COMPLETED",
        profileData: generateProfileData({ businessPersona: "STARTING" }),
      });
      useMockUserData(
        generateUserDataForBusiness(business, {
          user: generateUser({ onboardedAsLearningUser: true }),
        }),
      );
    };

    beforeEach(() => {
      process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "true";
    });

    afterAll(() => {
      process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = originalFlag;
    });

    it("redirects a learn mode user to the learn pages", async () => {
      setupLearnModeUser();
      renderDashboardPage({ isAuthenticated: IsAuthenticated.FALSE });
      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith(ROUTES.learnFlowLandingPage);
      });
    });

    it("does not render the dashboard for a learn mode user", async () => {
      setupLearnModeUser();
      renderDashboardPage({ isAuthenticated: IsAuthenticated.FALSE });
      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith(ROUTES.learnFlowLandingPage);
      });
      expect(screen.getByText("Loading", { exact: false })).toBeInTheDocument();
      expect(screen.queryByTestId("desktop")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mobile")).not.toBeInTheDocument();
    });

    it("does not redirect a learn mode user when the intent selection flow is disabled", () => {
      process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "false";
      setupLearnModeUser();
      renderDashboardPage({ isAuthenticated: IsAuthenticated.FALSE });
      expect(mockPush).not.toHaveBeenCalledWith(ROUTES.learnFlowLandingPage);
    });
  });

  describe("ready to start guest without an account", () => {
    const originalFlag = process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW;

    const setupReadyGuestUser = (): void => {
      const business = generateBusiness({
        onboardingFormProgress: "COMPLETED",
        profileData: generateProfileData({ businessPersona: "STARTING" }),
      });
      useMockUserData(
        generateUserDataForBusiness(business, {
          user: generateUser({ onboardedAsLearningUser: false }),
        }),
      );
    };

    beforeEach(() => {
      process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "true";
    });

    afterAll(() => {
      process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = originalFlag;
    });

    it("redirects to account setup", async () => {
      setupReadyGuestUser();
      renderDashboardPage({ isAuthenticated: IsAuthenticated.FALSE });
      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith(ROUTES.accountSetup);
      });
    });

    it("does not render the dashboard", async () => {
      setupReadyGuestUser();
      renderDashboardPage({ isAuthenticated: IsAuthenticated.FALSE });
      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith(ROUTES.accountSetup);
      });
      expect(screen.getByText("Loading", { exact: false })).toBeInTheDocument();
      expect(screen.queryByTestId("desktop")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mobile")).not.toBeInTheDocument();
    });

    it("does not redirect a guest who skipped the intent question through the industry query param", () => {
      useMockUserData(
        generateUserDataForBusiness(
          generateBusiness({
            onboardingFormProgress: "COMPLETED",
            profileData: generateProfileData({ businessPersona: "STARTING" }),
          }),
          { user: generateUser({ onboardedAsLearningUser: undefined }) },
        ),
      );
      renderDashboardPage({ isAuthenticated: IsAuthenticated.FALSE });
      expect(mockPush).not.toHaveBeenCalledWith(ROUTES.accountSetup);
      expect(screen.getByTestId("mobile")).toBeInTheDocument();
    });

    it("does not redirect a logged-in starting user without a myNJ key", () => {
      setupReadyGuestUser();
      renderDashboardPage({ isAuthenticated: IsAuthenticated.TRUE });
      expect(mockPush).not.toHaveBeenCalledWith(ROUTES.accountSetup);
      expect(screen.getByTestId("mobile")).toBeInTheDocument();
    });

    it("does not redirect when the intent selection flow is disabled", () => {
      process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "false";
      setupReadyGuestUser();
      renderDashboardPage({ isAuthenticated: IsAuthenticated.FALSE });
      expect(mockPush).not.toHaveBeenCalledWith(ROUTES.accountSetup);
    });
  });

  it("renders the DashboardAlert element", () => {
    useMockRouter({ isReady: true, query: { [QUERIES.fromFormBusinessEntity]: "true" } });
    renderDashboardPage();
    expect(screen.getByTestId("dashboard-alerts")).toBeInTheDocument();
  });

  it("renders not-registered card when operatingPhase is GUEST_MODE and businessPersona is STARTING", () => {
    const business = generateBusiness({
      profileData: generateProfileData({
        businessPersona: "STARTING",
        operatingPhase: OperatingPhaseId.GUEST_MODE,
      }),
      preferences: generatePreferences({
        visibleSidebarCards: [],
      }),
    });
    renderStatefulDashboardComponent(business);
    expect(currentBusiness().preferences.visibleSidebarCards).toContain(
      SIDEBAR_CARDS.notRegistered,
    );
  });

  it("renders not-registered card when operatingPhase is GUEST_MODE and businessPersona is FOREIGN", () => {
    const business = generateBusiness({
      profileData: generateProfileData({
        businessPersona: "FOREIGN",
        operatingPhase: OperatingPhaseId.GUEST_MODE,
      }),
      preferences: generatePreferences({
        visibleSidebarCards: [],
      }),
    });
    renderStatefulDashboardComponent(business);

    expect(currentBusiness().preferences.visibleSidebarCards).toContain(
      SIDEBAR_CARDS.notRegistered,
    );
  });

  it("renders not-registered-up-and-running card when operatingPhase is GUEST_MODE_OWNING and businessPersona is OWNING", () => {
    const business = generateBusiness({
      profileData: generateOwningProfileData({
        operatingPhase: OperatingPhaseId.GUEST_MODE_OWNING,
      }),
      preferences: generatePreferences({
        visibleSidebarCards: [],
      }),
    });
    renderStatefulDashboardComponent(business);
    expect(currentBusiness().preferences.visibleSidebarCards).toContain(
      SIDEBAR_CARDS.notRegisteredUpAndRunning,
    );
  });

  describe("phase newly changed indicator", () => {
    it("shows no indicator on desktop", () => {
      const business = generateBusiness({
        preferences: generatePreferences({ phaseNewlyChanged: true }),
      });
      useMockBusiness(business);
      renderDashboardPage();
      expect(screen.queryByTestId("for-you-indicator")).not.toBeInTheDocument();
    });

    it("immediately sets phaseNewlyChanged to false when in desktop mode", async () => {
      setDesktopScreen(true);
      const business = generateBusiness({
        preferences: generatePreferences({ phaseNewlyChanged: true }),
        onboardingFormProgress: "COMPLETED",
      });

      renderStatefulDashboardComponent(business);
      await waitFor(() => {
        return expect(currentBusiness().preferences.phaseNewlyChanged).toBe(false);
      });
    });

    it("does not update userData when phaseNewlyChanged is false in desktop mode", async () => {
      const business = generateBusiness({
        preferences: generatePreferences({ phaseNewlyChanged: false }),
      });
      useMockBusiness(business);
      renderDashboardPage();
      expect(userDataWasNotUpdated()).toBe(true);
    });
  });
});
