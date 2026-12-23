import { generateProfileData } from "@businessnjgovnavigator/shared";
import { getMergedConfig } from "@businessnjgovnavigator/shared/contexts";
import {
  generateBusiness,
  generateUser,
  generateUserDataForBusiness,
} from "@businessnjgovnavigator/shared/test";
import { createEmptyBusiness, type UserData } from "@businessnjgovnavigator/shared/userData";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import * as api from "@/lib/api-client/apiClient";
import { IsAuthenticated } from "@/lib/auth/AuthContext";
import { getNavBarBusinessTitle } from "@/lib/domain-logic/getNavBarBusinessTitle";
import { QUERIES, ROUTES } from "@/lib/domain-logic/routes";
import { templateEval } from "@/lib/utils/helpers";
import { mockPush, useMockRouter } from "@/test/mock/mockRouter";
import {
  currentBusiness,
  currentUserData,
  setupStatefulUserDataContext,
} from "@/test/mock/withStatefulUserData";
import {
  composeOnBoardingTitle,
  mockSuccessfulApiSignups,
  renderPage,
} from "@/test/pages/onboarding/helpers-onboarding";

jest.mock("next/compat/router", () => ({ useRouter: jest.fn() }));
jest.mock("@/lib/data-hooks/useUserData", () => ({ useUserData: jest.fn() }));
jest.mock("@/lib/data-hooks/useRoadmap", () => ({ useRoadmap: jest.fn() }));
jest.mock("@/lib/api-client/apiClient", () => ({
  postNewsletter: jest.fn(),
  postGetAnnualFilings: jest.fn(),
}));

const mockApi = api as jest.Mocked<typeof api>;
const Config = getMergedConfig();
const { none: nexusNoneOfTheAboveCheckboxLabel } =
  Config.profileDefaults.fields.foreignBusinessTypeIds.default.optionContent;

describe("onboarding - additional business", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    setupStatefulUserDataContext();
    mockSuccessfulApiSignups();
    jest.useFakeTimers();
    process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "true";
  });

  it("displays Additional keyword in header", async () => {
    useMockRouter({ isReady: true, query: { additionalBusiness: "true" } });
    renderPage({});

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        expect.objectContaining({ query: expect.objectContaining({ page: 1 }) }),
        undefined,
        { shallow: true },
      );
    });

    const expectedTitle = templateEval(Config.onboardingDefaults.pageTitle, {
      Additional: "Additional",
    });

    expect(screen.getByText(composeOnBoardingTitle(expectedTitle))).toBeInTheDocument();
  });

  it("returns user to previous business without saving", async () => {
    useMockRouter({ isReady: true, query: { additionalBusiness: "true" } });
    const initialBusiness = generateBusiness({});
    const initialData = generateUserDataForBusiness(initialBusiness);
    renderPage({ userData: initialData });
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        expect.objectContaining({ query: expect.objectContaining({ page: 1 }) }),
        undefined,
        { shallow: true },
      );
    });

    const previousBusinessName = getNavBarBusinessTitle(
      initialBusiness,
      IsAuthenticated.TRUE === "TRUE",
    );
    const expectedText = templateEval(Config.onboardingDefaults.returnToPreviousBusiness, {
      previousBusiness: previousBusinessName,
    });

    fireEvent.click(screen.getByText(expectedText));
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(ROUTES.dashboard);
    });
    expect(currentUserData()).toEqual(initialData);
  });

  it("onboards and saves an additional empty business", async () => {
    const userId = "user-id";
    const emptyBusiness = createEmptyBusiness({ userId: userId });
    const initialBusiness = generateBusiness({ userId: userId });
    const initialData = generateUserDataForBusiness(initialBusiness, {
      user: generateUser({ id: userId, myNJUserKey: "some-key", onboardedAsLearningUser: false }),
    });
    expect(Object.keys(initialData.businesses)).toHaveLength(1);

    useMockRouter({ isReady: true, query: { additionalBusiness: "true" } });
    const { page } = renderPage({ userData: initialData });

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        expect.objectContaining({ query: expect.objectContaining({ page: 1 }) }),
        undefined,
        { shallow: true },
      );
    });

    page.chooseRadio("business-persona-starting");
    page.clickNext();

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        expect.objectContaining({ query: expect.objectContaining({ page: 2 }) }),
        undefined,
        { shallow: true },
      );
    });

    const newBusinessId = currentBusiness().id;
    expect(currentBusiness().profileData.businessPersona).toEqual("STARTING");

    page.chooseRadio("starting-learning-business");
    page.clickNext();

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith({
        pathname: ROUTES.loggedInFlowLandingPage,
        query: { [QUERIES.fromAdditionalBusiness]: "true" },
      });
    });

    expect(mockApi.postNewsletter).not.toHaveBeenCalled();

    const expectedUserData: UserData = {
      ...initialData,
      currentBusinessId: newBusinessId,
      businesses: {
        [initialBusiness.id]: initialBusiness,
        [newBusinessId]: {
          ...emptyBusiness,
          id: newBusinessId,
          onboardingFormProgress: "COMPLETED",
          profileData: {
            ...emptyBusiness.profileData,
            businessPersona: "STARTING",
            businessName: "",
            homeBasedBusiness: undefined,
            municipality: undefined,
          },
        },
      },
    };

    expect(currentUserData()).toEqual(expectedUserData);
  });

  it("navigates to the unsupported page with additionalBusiness param when additional business is being added", async () => {
    const initialBusiness = generateBusiness({
      profileData: generateProfileData({
        businessPersona: "STARTING",
      }),
      id: "initial-business-id",
    });
    const initialData = generateUserDataForBusiness(initialBusiness);

    useMockRouter({ isReady: true, query: { [QUERIES.additionalBusiness]: "true" } });

    const { page } = renderPage({ userData: initialData });

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        expect.objectContaining({ query: expect.objectContaining({ page: 1 }) }),
        undefined,
        { shallow: true },
      );
    });

    page.chooseRadio("business-persona-foreign");
    await page.visitOnboardingPage(2);

    page.checkByLabelText(nexusNoneOfTheAboveCheckboxLabel);
    act(() => {
      return page.clickNext();
    });

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith({
        pathname: ROUTES.unsupported,
        query: {
          [QUERIES.additionalBusiness]: "true",
          [QUERIES.previousBusinessId]: "initial-business-id",
        },
      });
    });
  });
});
