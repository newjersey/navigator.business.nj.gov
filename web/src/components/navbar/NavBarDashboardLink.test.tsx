import type { Business } from "@businessnjgovnavigator/shared";
import {
  generateBusiness,
  generateProfileData,
  generateUser,
  generateUserDataForBusiness,
} from "@businessnjgovnavigator/shared/test";
import { createEmptyUserData, type UserData } from "@businessnjgovnavigator/shared/userData";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NavBarDashboardLink } from "@/components/navbar/NavBarDashboardLink";
import { IsAuthenticated } from "@/lib/auth/AuthContext";
import { ROUTES } from "@/lib/domain-logic/routes";
import analytics from "@/lib/utils/analytics";
import { withAuth } from "@/test/helpers/helpers-renderers";
import { mockPush, useMockRouter } from "@/test/mock/mockRouter";
import {
  currentUserData,
  setupStatefulUserDataContext,
  userDataWasNotUpdated,
  WithStatefulUserData,
} from "@/test/mock/withStatefulUserData";

jest.mock("next/compat/router", () => ({ useRouter: jest.fn() }));
jest.mock("@/lib/utils/analytics", () => setupMockAnalytics());
jest.mock("@/lib/data-hooks/useUserData", () => ({ useUserData: jest.fn() }));
jest.mock("@/lib/data-hooks/useRoadmap", () => ({ useRoadmap: jest.fn() }));

function setupMockAnalytics(): typeof analytics {
  return {
    ...jest.requireActual("@/lib/utils/analytics").default,
    event: {
      ...jest.requireActual("@/lib/utils/analytics").default.event,
      my_account: {
        click: {
          my_account: jest.fn(),
        },
      },
    },
  };
}
const mockAnalytics = analytics as jest.Mocked<typeof analytics>;
const displayedLinkText = "random-text-to-display";

const renderComponent = ({
  userData,
  previousBusinessId,
  isAuthenticated = IsAuthenticated.UNKNOWN,
}: {
  userData?: UserData | undefined;
  previousBusinessId?: string | undefined;
  isAuthenticated?: IsAuthenticated;
}): void => {
  render(
    withAuth(
      <WithStatefulUserData
        initialUserData={userData === undefined ? createEmptyUserData(generateUser({})) : userData}
      >
        <NavBarDashboardLink linkText={displayedLinkText} previousBusinessId={previousBusinessId} />
      </WithStatefulUserData>,
      { isAuthenticated },
    ),
  );
};

describe("<NavBarDashboardLink/>", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    setupStatefulUserDataContext();
    useMockRouter({});
  });

  describe("when previousBusinessId prop is present", () => {
    let previousBusiness: Business;
    let newBusiness: Business;
    let userData: UserData;

    beforeEach(() => {
      previousBusiness = generateBusiness({
        id: "previous-business-id",
        onboardingFormProgress: "COMPLETED",
      });
      newBusiness = generateBusiness({
        id: "new-business-id",
        onboardingFormProgress: "UNSTARTED",
      });
      userData = generateUserDataForBusiness(newBusiness, {
        businesses: {
          "new-business-id": newBusiness,
          "previous-business-id": previousBusiness,
        },
      });
    });

    it("navigates to dashboard when link is clicked by the user", async () => {
      renderComponent({ userData, previousBusinessId: previousBusiness.id });
      fireEvent.click(screen.getByText(displayedLinkText));
      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith(ROUTES.dashboard);
      });
    });

    it("updates current business to previous business when link is clicked by the user", async () => {
      renderComponent({ userData, previousBusinessId: previousBusiness.id });
      fireEvent.click(screen.getByText(displayedLinkText));
      expect(currentUserData().currentBusinessId).toEqual("previous-business-id");
    });

    it("fires the dashboard analytics event when link is clicked by the user", async () => {
      renderComponent({ userData, previousBusinessId: previousBusiness.id });
      fireEvent.click(screen.getByText(displayedLinkText));
      await waitFor(() => {
        expect(mockAnalytics.event.my_account.click.my_account).toHaveBeenCalled();
      });
    });
  });

  describe("when previousBusinessId prop is not present", () => {
    it("navigates to the onboarding if onboarding hasn't been started", async () => {
      const userData = generateUserDataForBusiness(
        generateBusiness({ onboardingFormProgress: undefined }),
      );
      renderComponent({ userData });
      fireEvent.click(screen.getByText(displayedLinkText));
      expect(mockPush).toHaveBeenCalledWith(ROUTES.onboarding);
    });

    it("navigates to the dashboard when link is clicked by the user", async () => {
      renderComponent({});
      fireEvent.click(screen.getByText(displayedLinkText));
      expect(mockPush).toHaveBeenCalledWith(ROUTES.dashboard);
    });

    describe("when the user is in learn mode", () => {
      const originalFlag = process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW;

      beforeEach(() => {
        process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "true";
      });

      afterAll(() => {
        process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = originalFlag;
      });

      it("navigates to the learn pages instead of the dashboard", async () => {
        const userData = generateUserDataForBusiness(
          generateBusiness({
            onboardingFormProgress: "COMPLETED",
            profileData: generateProfileData({ businessPersona: "STARTING" }),
          }),
          { user: generateUser({ onboardedAsLearningUser: true }) },
        );
        renderComponent({ userData, isAuthenticated: IsAuthenticated.FALSE });
        fireEvent.click(screen.getByText(displayedLinkText));
        await waitFor(() => {
          expect(mockPush).toHaveBeenCalledWith(ROUTES.learnFlowLandingPage);
        });
        expect(mockPush).not.toHaveBeenCalledWith(ROUTES.dashboard);
      });
    });

    describe("when the user is a ready to start guest without an account", () => {
      const originalFlag = process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW;

      beforeEach(() => {
        process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "true";
      });

      afterAll(() => {
        process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = originalFlag;
      });

      it("navigates to account setup instead of the dashboard", async () => {
        const userData = generateUserDataForBusiness(
          generateBusiness({
            onboardingFormProgress: "COMPLETED",
            profileData: generateProfileData({ businessPersona: "STARTING" }),
          }),
          { user: generateUser({ onboardedAsLearningUser: false }) },
        );
        renderComponent({ userData, isAuthenticated: IsAuthenticated.FALSE });
        fireEvent.click(screen.getByText(displayedLinkText));
        await waitFor(() => {
          expect(mockPush).toHaveBeenCalledWith(ROUTES.accountSetup);
        });
        expect(mockPush).not.toHaveBeenCalledWith(ROUTES.dashboard);
      });
    });

    it("doesn't update userData when link is clicked by the user", async () => {
      renderComponent({});
      fireEvent.click(screen.getByText(displayedLinkText));
      return expect(userDataWasNotUpdated()).toBe(true);
    });

    it("fires the dashboard analytics event when link is clicked by the user", async () => {
      renderComponent({});
      fireEvent.click(screen.getByText(displayedLinkText));
      expect(mockAnalytics.event.my_account.click.my_account).toHaveBeenCalled();
    });
  });
});
