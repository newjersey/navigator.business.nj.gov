import {
  createEmptyUser,
  createEmptyUserData,
  generateMunicipality,
  generateProfileData,
  generateUserData,
  LookupIndustryById,
  type ProfileData,
  type UserData,
} from "@businessnjgovnavigator/shared/";
import { getMergedConfig } from "@businessnjgovnavigator/shared/contexts";
import { emptyIndustrySpecificData } from "@businessnjgovnavigator/shared/profileData";
import {
  generateBusiness,
  generateUser,
  generateUserDataForBusiness,
} from "@businessnjgovnavigator/shared/test";
import { act, screen, waitFor, within } from "@testing-library/react";
import { onboardingFlows } from "@/components/onboarding/OnboardingFlows";
import { IsAuthenticated } from "@/lib/auth/AuthContext";
import { QUERIES, ROUTES } from "@/lib/domain-logic/routes";
import analytics from "@/lib/utils/analytics";
import * as mockRouter from "@/test/mock/mockRouter";
import { mockPush, useMockRouter } from "@/test/mock/mockRouter";
import {
  currentBusiness,
  currentUserData,
  setupStatefulUserDataContext,
} from "@/test/mock/withStatefulUserData";
import {
  industryIdsWithSingleRequiredEssentialQuestion,
  mockSuccessfulApiSignups,
  renderPage,
} from "@/test/pages/onboarding/helpers-onboarding";

function setupMockAnalytics(): typeof analytics {
  return {
    ...jest.requireActual("@/lib/utils/analytics").default,
    event: {
      ...jest.requireActual("@/lib/utils/analytics").default.event,
      onboarding: {
        business_persona_selection_submit: jest.fn(),
        business_intent_selection_submit: jest.fn(),
        persona_page_view: jest.fn(),
        business_intent_page_view: jest.fn(),
        onboarding_form_submit: jest.fn(),
        onboarding_form_start: jest.fn(),
        onboarding_next_button_click: jest.fn(),
        business_intent_radio_select: jest.fn(),
        business_persona_radio_select: jest.fn(),
        error: {
          select_business_status: jest.fn(),
          select_business_intent: jest.fn(),
        },
      },
    },
  };
}

jest.mock("next/compat/router", () => ({ useRouter: jest.fn() }));
jest.mock("@/lib/data-hooks/useUserData", () => ({ useUserData: jest.fn() }));
jest.mock("@/lib/data-hooks/useRoadmap", () => ({ useRoadmap: jest.fn() }));
jest.mock("@/lib/api-client/apiClient", () => ({
  postGetAnnualFilings: jest.fn(),
}));
jest.mock("@/lib/utils/analytics", () => setupMockAnalytics());

const mockAnalytics = analytics as jest.Mocked<typeof analytics>;
const Config = getMergedConfig();

const generateTestUserData = (overrides: Partial<ProfileData>): UserData => {
  const business = generateBusiness({
    profileData: generateProfileData({
      businessPersona: "STARTING",
      ...overrides,
    }),
    onboardingFormProgress: "UNSTARTED",
  });
  return generateUserDataForBusiness(business, {
    user: generateUser({ id: business.userId }),
  });
};

describe("onboarding - starting a business", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    useMockRouter({ isReady: true });
    setupStatefulUserDataContext();
    mockSuccessfulApiSignups();
    setupMockAnalytics();
    jest.useFakeTimers();
    process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "false";
  });

  describe("industry page", () => {
    it("prevents user from moving after the second onboarding page if you have not selected an industry", async () => {
      const userData = generateTestUserData({ industryId: undefined });
      useMockRouter({ isReady: true, query: { page: "2" } });
      const { page } = renderPage({ userData });
      page.clickNext();
      expect(screen.getByTestId("page-2-header")).toBeInTheDocument();
      expect(screen.getByTestId("banner-alert-REQUIRED_REVIEW_INFO_BELOW")).toBeInTheDocument();
    });

    it("allows user to move past the second onboarding page if you have selected an industry", async () => {
      const userData = generateTestUserData({ industryId: undefined });
      useMockRouter({ isReady: true, query: { page: "2" } });
      const { page } = renderPage({ userData });
      page.selectByText("Industry", "All Other Businesses");
      page.clickNext();
      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith({
          pathname: ROUTES.dashboard,
          query: { [QUERIES.fromOnboarding]: "true" },
        });
      });
    });

    it.each(industryIdsWithSingleRequiredEssentialQuestion)(
      "prevents user from moving to the third onboarding page when %s is selected as industry, but essential question is not answered",
      async (industryId) => {
        const userData = generateTestUserData({
          industryId: industryId,
          ...emptyIndustrySpecificData,
        });
        useMockRouter({ isReady: true, query: { page: "2" } });
        const { page } = renderPage({ userData });

        page.clickNext();
        expect(screen.getByTestId("page-2-header")).toBeInTheDocument();
        expect(screen.getByTestId("banner-alert-REQUIRED_ESSENTIAL_QUESTION")).toBeInTheDocument();
        expect(
          screen.getAllByText(Config.siteWideErrorMessages.errorRadioButton)[0],
        ).toBeInTheDocument();
      },
    );

    it.each(industryIdsWithSingleRequiredEssentialQuestion)(
      "allows user to move past the second onboarding page when you have selected an industry %s and answered the essential question",
      async (industryId) => {
        const userData = generateTestUserData({
          industryId: industryId,
          ...emptyIndustrySpecificData,
        });
        useMockRouter({ isReady: true, query: { page: "2" } });
        const { page } = renderPage({ userData });

        page.chooseEssentialQuestionRadio(industryId, 0);
        page.clickNext();
        await waitFor(() => {
          expect(mockPush).toHaveBeenCalledWith({
            pathname: ROUTES.dashboard,
            query: { [QUERIES.fromOnboarding]: "true" },
          });
        });
      },
    );

    it.each(industryIdsWithSingleRequiredEssentialQuestion)(
      "removes essential question inline error when essential question radio is selected for %s industry",
      async (industryId) => {
        const userData = generateTestUserData({
          industryId: industryId,
          ...emptyIndustrySpecificData,
        });
        useMockRouter({ isReady: true, query: { page: "2" } });
        const { page } = renderPage({ userData });

        page.clickNext();
        expect(screen.getByTestId("page-2-header")).toBeInTheDocument();
        expect(
          screen.getAllByText(Config.siteWideErrorMessages.errorRadioButton)[0],
        ).toBeInTheDocument();
        page.chooseEssentialQuestionRadio(industryId, 0);
        expect(
          screen.queryByText(Config.siteWideErrorMessages.errorRadioButton),
        ).not.toBeInTheDocument();
      },
    );

    const employmentAgencyIndustryId = "employment-agency";

    it("prevents user from moving to the third onboarding page when employment agency is selected as industry, but essential question is not answered", async () => {
      const userData = generateTestUserData({
        industryId: employmentAgencyIndustryId,
        ...emptyIndustrySpecificData,
      });
      useMockRouter({ isReady: true, query: { page: "2" } });
      const { page } = renderPage({ userData });

      page.clickNext();
      expect(screen.getByTestId("page-2-header")).toBeInTheDocument();
      expect(screen.getByTestId("banner-alert-REQUIRED_ESSENTIAL_QUESTION")).toBeInTheDocument();
      expect(
        screen.getAllByText(Config.siteWideErrorMessages.errorRadioButton)[0],
      ).toBeInTheDocument();
    });

    it("allows user to move past the second onboarding page when you have selected an industry employment agency and answered the essential question", async () => {
      const userData = generateTestUserData({
        industryId: employmentAgencyIndustryId,
        ...emptyIndustrySpecificData,
      });
      useMockRouter({ isReady: true, query: { page: "2" } });
      const { page } = renderPage({ userData });

      page.chooseEssentialQuestionRadio(employmentAgencyIndustryId, 1);
      page.clickNext();
      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith({
          pathname: ROUTES.dashboard,
          query: { [QUERIES.fromOnboarding]: "true" },
        });
      });
    });

    it("removes essential question inline error when essential question radio is selected for employment agency industry", async () => {
      const userData = generateTestUserData({
        industryId: employmentAgencyIndustryId,
        ...emptyIndustrySpecificData,
      });
      useMockRouter({ isReady: true, query: { page: "2" } });
      const { page } = renderPage({ userData });

      page.clickNext();
      expect(screen.getByTestId("page-2-header")).toBeInTheDocument();
      expect(
        screen.getAllByText(Config.siteWideErrorMessages.errorRadioButton)[0],
      ).toBeInTheDocument();
      page.chooseEssentialQuestionRadio(employmentAgencyIndustryId, 1);
      expect(
        screen.queryByText(Config.siteWideErrorMessages.errorRadioButton),
      ).not.toBeInTheDocument();
    });
  });

  it("changes url pathname every time a user goes to a different page", async () => {
    const userData = generateTestUserData({});
    const { page } = renderPage({ userData });
    expect(screen.getByTestId("page-1-header")).toBeInTheDocument();
    page.chooseRadio("business-persona-starting");

    await page.visitOnboardingPage(2);
    expect(mockRouter.mockPush).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ page: 2 }) }),
      undefined,
      { shallow: true },
    );
    expect(screen.getByTestId("page-2-header")).toBeInTheDocument();
  });

  it("shows correct next-button text on each page", async () => {
    const newark = generateMunicipality({ displayName: "Newark" });
    const userData = generateTestUserData({});
    const { page } = renderPage({ municipalities: [newark], userData });
    page.chooseRadio("business-persona-starting");
    const page1 = within(screen.getByTestId("page-1-form"));
    expect(page1.getByText(Config.onboardingDefaults.nextButtonText)).toBeInTheDocument();
    expect(
      page1.queryByText(Config.onboardingDefaults.finalNextButtonText),
    ).not.toBeInTheDocument();

    await page.visitOnboardingPage(2);
    const page2 = within(screen.getByTestId("page-2-form"));
    expect(page2.queryByText(Config.onboardingDefaults.nextButtonText)).not.toBeInTheDocument();
    expect(page2.getByText(Config.onboardingDefaults.finalNextButtonText)).toBeInTheDocument();
  });

  it("prefills form from existing user data", async () => {
    const business = generateBusiness({
      id: "12345",
      profileData: generateProfileData({
        businessPersona: "STARTING",
        businessName: "Applebees",
        industryId: "cosmetology",
      }),
    });
    const userData = generateUserData({
      user: generateUser({ id: business.userId }),
      currentBusinessId: "12345",
      businesses: {
        "12345": business,
      },
    });

    const { page } = renderPage({ userData });
    expect(
      page.getRadioButton(
        Config.profileDefaults.fields.businessPersona.default.radioButtonStartingText,
      ),
    ).toBeChecked();

    await page.visitOnboardingPage(2);
    expect(page.getIndustryValue()).toEqual(LookupIndustryById("cosmetology").name);
  });

  it("updates the user data after each form page", async () => {
    const initialUserData = createEmptyUserData(createEmptyUser());
    const businessId = initialUserData.currentBusinessId;
    const { page } = renderPage({ userData: initialUserData });

    page.chooseRadio("business-persona-starting");
    await page.visitOnboardingPage(2);
    expect(currentBusiness().profileData.businessPersona).toEqual("STARTING");

    page.selectByValue("Industry", "e-commerce");
    page.clickNext();

    const expectedUserData: UserData = {
      ...initialUserData,
      businesses: {
        [businessId]: {
          ...initialUserData.businesses[businessId],
          onboardingFormProgress: "COMPLETED",
          profileData: {
            ...initialUserData.businesses[businessId].profileData,
            businessPersona: "STARTING",
            businessName: "",
            industryId: "e-commerce",
            sectorId: "retail-trade-and-ecommerce",
            homeBasedBusiness: undefined,
            municipality: undefined,
          },
          preferences: {
            ...initialUserData.businesses[businessId].preferences,
            visibleSidebarCards: [],
          },
        },
      },
    };

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith({
        pathname: ROUTES.dashboard,
        query: { [QUERIES.fromOnboarding]: "true" },
      });
    });

    expect(currentUserData()).toEqual(expectedUserData);
  });

  it("removes required fields error when user goes back", async () => {
    const { page } = renderPage({});
    page.chooseRadio("business-persona-foreign");
    await page.visitOnboardingPage(2);
    act(() => {
      return page.clickNext();
    });
    expect(screen.getByTestId("page-2-header")).toBeInTheDocument();
    expect(screen.getByTestId("banner-alert-REQUIRED_FOREIGN_BUSINESS_TYPE")).toBeInTheDocument();
    page.clickBack();
    expect(
      screen.queryByTestId("banner-alert-REQUIRED_FOREIGN_BUSINESS_TYPE"),
    ).not.toBeInTheDocument();
  });

  describe("domestic employer", () => {
    it("resets industry-page to industry-page-without-nonprofit for STARTING businessPersona if industry is domestic-employer", () => {
      generateUserDataForBusiness(
        generateBusiness({
          profileData: generateProfileData({
            businessPersona: "STARTING",
            industryId: "domestic-employer",
          }),
        }),
      );
      const industryPageWithoutNonprofitQuestion = onboardingFlows.STARTING.pages.find(
        (page) => page.name === "industry-page-without-nonprofit",
      );
      expect(industryPageWithoutNonprofitQuestion).toBeDefined();
    });
  });

  describe("intent selection flow", () => {
    it("does not use intent selection page if feature flag is false", async () => {
      process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "false";
      const initialUserData = createEmptyUserData(createEmptyUser());
      const { page } = renderPage({ userData: initialUserData });

      page.chooseRadio("business-persona-starting");
      await page.visitOnboardingPage(2);
      expect(currentBusiness().profileData.businessPersona).toEqual("STARTING");
      expect(
        screen.getByRole("heading", {
          name: "Industry",
        }),
      ).toBeInTheDocument();
    });

    it("does not use intent selection page if feature flag is true and user has myNJkey", async () => {
      process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "true";
      const initialUserData = createEmptyUserData(createEmptyUser({ myNJUserKey: "my-nj-key" }));
      const { page } = renderPage({ userData: initialUserData });

      page.chooseRadio("business-persona-starting");
      await page.visitOnboardingPage(2);
      expect(currentBusiness().profileData.businessPersona).toEqual("STARTING");
      expect(
        screen.getByRole("heading", {
          name: "Industry",
        }),
      ).toBeInTheDocument();
    });

    it("uses intent selection page if feature flag is true and user has no myNJkey", async () => {
      process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "true";
      const initialUserData = createEmptyUserData(createEmptyUser());
      const { page } = renderPage({ userData: initialUserData });

      page.chooseRadio("business-persona-starting");
      await page.visitOnboardingPage(2);
      expect(currentBusiness().profileData.businessPersona).toEqual("STARTING");
      expect(
        screen.queryByRole("heading", {
          name: "Industry",
        }),
      ).not.toBeInTheDocument();
    });

    describe("intent selection page", () => {
      beforeEach(() => {
        jest.resetAllMocks();
        useMockRouter({ isReady: true });
        setupStatefulUserDataContext();
        mockSuccessfulApiSignups();
        setupMockAnalytics();
        jest.useFakeTimers();
        process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "true";
      });

      describe("when a guest returns after completing onboarding", () => {
        const generateCompletedStartingGuestUserData = (
          onboardedAsLearningUser: boolean | undefined,
        ): UserData =>
          generateUserDataForBusiness(
            generateBusiness({
              onboardingFormProgress: "COMPLETED",
              profileData: generateProfileData({ businessPersona: "STARTING" }),
            }),
            { user: generateUser({ onboardedAsLearningUser }) },
          );

        it("redirects a learn mode user to the learn pages", async () => {
          renderPage({
            userData: generateCompletedStartingGuestUserData(true),
            isAuthenticated: IsAuthenticated.FALSE,
          });
          await waitFor(() => {
            expect(mockPush).toHaveBeenCalledWith(ROUTES.learnFlowLandingPage);
          });
          expect(mockPush).not.toHaveBeenCalledWith(ROUTES.dashboard);
        });

        it("redirects a ready to start user to account setup", async () => {
          renderPage({
            userData: generateCompletedStartingGuestUserData(false),
            isAuthenticated: IsAuthenticated.FALSE,
          });
          await waitFor(() => {
            expect(mockPush).toHaveBeenCalledWith(ROUTES.accountSetup);
          });
          expect(mockPush).not.toHaveBeenCalledWith(ROUTES.dashboard);
        });
      });

      it("shows error alert if you try to advance without choosing an intent", async () => {
        const initialUserData = createEmptyUserData(createEmptyUser());
        const { page } = renderPage({ userData: initialUserData });

        page.chooseRadio("business-persona-starting");
        await page.visitOnboardingPage(2);

        expect(currentBusiness().profileData.businessPersona).toEqual("STARTING");
        expect(screen.getByTestId("starting-ready-business")).toBeInTheDocument();
        expect(screen.getByTestId("starting-learning-business")).toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();

        page.clickNext();
        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(mockAnalytics.event.onboarding.error.select_business_intent).toHaveBeenCalledTimes(
          1,
        );
      });

      it("removes alert if an intent is chosen", async () => {
        const initialUserData = createEmptyUserData(createEmptyUser());
        const { page } = renderPage({ userData: initialUserData });

        page.chooseRadio("business-persona-starting");
        await page.visitOnboardingPage(2);

        expect(screen.queryByRole("alert")).not.toBeInTheDocument();

        page.clickNext();
        expect(screen.getByRole("alert")).toBeInTheDocument();

        page.chooseRadio("starting-ready-business");
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(mockAnalytics.event.onboarding.error.select_business_intent).toHaveBeenCalledTimes(
          1,
        );
      });

      it("updates userData with learning value", async () => {
        const initialUserData = createEmptyUserData(createEmptyUser());
        const { page } = renderPage({ userData: initialUserData });

        page.chooseRadio("business-persona-starting");
        await page.visitOnboardingPage(2);

        expect(
          mockAnalytics.event.onboarding.business_persona_selection_submit,
        ).toHaveBeenCalledWith("STARTING");

        page.chooseRadio("starting-learning-business");

        page.clickNext();
        await waitFor(() => {
          expect(currentUserData().user.onboardedAsLearningUser).toEqual(true);
        });
      });

      it("updates userData with starting value", async () => {
        const initialUserData = createEmptyUserData(createEmptyUser());
        const { page } = renderPage({ userData: initialUserData });

        page.chooseRadio("business-persona-starting");
        await page.visitOnboardingPage(2);
        expect(
          mockAnalytics.event.onboarding.business_persona_selection_submit,
        ).toHaveBeenCalledWith("STARTING");

        page.chooseRadio("starting-ready-business");

        page.clickNext();
        await waitFor(() => {
          expect(currentUserData().user.onboardedAsLearningUser).toEqual(false);
        });
      });

      it("clears userData with starting value if user goes back to step 1", async () => {
        const initialUserData = createEmptyUserData(createEmptyUser());
        const { page } = renderPage({ userData: initialUserData });

        page.chooseRadio("business-persona-starting");
        await page.visitOnboardingPage(2);
        expect(
          mockAnalytics.event.onboarding.business_persona_selection_submit,
        ).toHaveBeenCalledWith("STARTING");

        page.chooseRadio("starting-ready-business");

        page.clickBack();
        await waitFor(() => {
          expect(currentUserData().user.onboardedAsLearningUser).toEqual(undefined);
        });
      });

      it("sends form_start and form_submitted analytics events", async () => {
        const initialUserData = createEmptyUserData(createEmptyUser());
        const { page } = renderPage({ userData: initialUserData });

        expect(mockAnalytics.event.onboarding.onboarding_form_start).toHaveBeenCalled();

        page.chooseRadio("business-persona-starting");
        await page.visitOnboardingPage(2);
        expect(
          mockAnalytics.event.onboarding.business_persona_selection_submit,
        ).toHaveBeenCalledWith("STARTING");

        page.chooseRadio("starting-ready-business");

        page.clickNext();
        await waitFor(() => {
          expect(mockAnalytics.event.onboarding.onboarding_form_submit).toHaveBeenCalled();
        });
      });

      it("directs user to learn pages if using learn flow with only 1 business", async () => {
        const initialUserData = createEmptyUserData(createEmptyUser());
        const { page } = renderPage({ userData: initialUserData });

        expect(mockAnalytics.event.onboarding.onboarding_form_start).toHaveBeenCalled();

        page.chooseRadio("business-persona-starting");
        await page.visitOnboardingPage(2);
        expect(
          mockAnalytics.event.onboarding.business_persona_selection_submit,
        ).toHaveBeenCalledWith("STARTING");

        page.chooseRadio("starting-learning-business");

        page.clickNext();
        await waitFor(() => {
          expect(mockPush).toHaveBeenCalledWith({
            pathname: ROUTES.learnFlowLandingPage,
          });
        });
      });

      it("directs user to account setup if using ready flow with only 1 business", async () => {
        const initialUserData = createEmptyUserData(createEmptyUser());
        const { page } = renderPage({ userData: initialUserData });

        expect(mockAnalytics.event.onboarding.onboarding_form_start).toHaveBeenCalled();

        page.chooseRadio("business-persona-starting");
        await page.visitOnboardingPage(2);
        expect(
          mockAnalytics.event.onboarding.business_persona_selection_submit,
        ).toHaveBeenCalledWith("STARTING");

        page.chooseRadio("starting-ready-business");

        page.clickNext();
        await waitFor(() => {
          expect(mockPush).toHaveBeenCalledWith({
            pathname: ROUTES.accountSetup,
          });
        });
      });
    });
  });
});
