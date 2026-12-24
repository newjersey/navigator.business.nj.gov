import {
  type Business,
  businessStructureTaskId,
  createEmptyProfileData,
  createEmptyUser,
  createEmptyUserData,
  determineForeignBusinessType,
  emptyProfileData,
  getCurrentBusiness,
  isRemoteWorkerOrSellerBusiness,
  LookupMunicipalityByName,
  type Municipality,
  OperatingPhaseId,
  type ProfileData,
  type UserData,
} from "@businessnjgovnavigator/shared";
import { loadAllMunicipalities } from "@businessnjgovnavigator/shared/static";
import type {
  FlowType,
  OnboardingErrors,
  Page,
  ProfileError,
} from "@businessnjgovnavigator/shared/types";
import { useMediaQuery } from "@mui/material";
import type { GetStaticPropsResult } from "next";
import { useRouter } from "next/compat/router";
import {
  type ReactElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { SingleColumnContainer } from "@/components/njwds/SingleColumnContainer";
import { Alert } from "@/components/njwds-extended/Alert";
import { PageSkeleton } from "@/components/njwds-layout/PageSkeleton";
import { DevOnlySkipOnboardingButton } from "@/components/onboarding/DevOnlySkipOnboardingButton";
import { OnboardingButtonGroup } from "@/components/onboarding/OnboardingButtonGroup";
import { onboardingFlows as onboardingFlowObject } from "@/components/onboarding/OnboardingFlows";
import { ReturnToPreviousBusinessBar } from "@/components/onboarding/ReturnToPreviousBusinessBar";
import { PageSeo } from "@/components/Seo";
import { CssTransition } from "@/components/transitions/CssTransition";
import { UserDataErrorAlert } from "@/components/UserDataErrorAlert";
import { AuthContext } from "@/contexts/authContext";
import {
  createDataFormErrorMap,
  DataFormErrorMapContext,
} from "@/contexts/dataFormErrorMapContext";
import { MunicipalitiesContext } from "@/contexts/municipalitiesContext";
import { ProfileDataContext } from "@/contexts/profileDataContext";
import * as api from "@/lib/api-client/apiClient";
import { IsAuthenticated } from "@/lib/auth/AuthContext";
import { useConfig } from "@/lib/data-hooks/useConfig";
import { useFormContextHelper } from "@/lib/data-hooks/useFormContextHelper";
import { useUserData } from "@/lib/data-hooks/useUserData";
import { addAdditionalBusiness } from "@/lib/domain-logic/addAdditionalBusiness";
import { hasEssentialQuestion } from "@/lib/domain-logic/essentialQuestions";
import { getNextSeoTitle } from "@/lib/domain-logic/getNextSeoTitle";
import { isLearnModeUser, needsAccountSetup } from "@/lib/domain-logic/isLearnModeUser";
import { modifyContent } from "@/lib/domain-logic/modifyContent";
import {
  QUERIES,
  type QUERY_PARAMS_VALUES,
  ROUTES,
  routeShallowWithQuery,
} from "@/lib/domain-logic/routes";
import { MediaQueries } from "@/lib/PageSizes";
import type { UpdateQueue } from "@/lib/UpdateQueue";
import analytics from "@/lib/utils/analytics";
import {
  sendOnboardingOnSubmitEvents,
  setAnalyticsDimensions,
  setRegistrationDimension,
} from "@/lib/utils/analytics-helpers";
import { getFlow, scrollToTop } from "@/lib/utils/helpers";
import {
  flowQueryParamIsValid,
  getAnimation,
  getTimeout,
  industryQueryParamIsValid,
  mapFlowQueryToPersona,
  pageQueryParamIsValid,
  sectorQueryParamIsValid,
} from "@/lib/utils/onboardingPageHelpers";

interface Props {
  municipalities: Municipality[];
}

const OnboardingPage = (props: Props): ReactElement => {
  const { state } = useContext(AuthContext);

  const router = useRouter();
  const [page, setPage] = useState<Page>({ current: 1, previous: 1 });
  const [profileData, setProfileData] = useState<ProfileData>(createEmptyProfileData());
  const [error, setError] = useState<ProfileError | undefined>(undefined);
  const { updateQueue, createUpdateQueue, hasCompletedFetch } = useUserData();
  const isLargeScreen = useMediaQuery(MediaQueries.desktopAndUp);
  const headerRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const [currentFlow, setCurrentFlow] = useState<FlowType>("STARTING");
  const hasHandledRouting = useRef<boolean>(false);
  const { Config } = useConfig();
  const [isAdditionalBusiness, setIsAdditionalBusiness] = useState<boolean>(false);
  const [previousBusiness, setPreviousBusiness] = useState<Business | undefined>(undefined);

  const configFields = Config.profileDefaults.fields;
  const OnboardingErrorLookup: Record<ProfileError, string> = {
    REQUIRED_ESSENTIAL_QUESTION: Config.profileDefaults.default.essentialQuestionAlertText,
    REQUIRED_EXISTING_BUSINESS: configFields.businessPersona.default.errorTextRequired,
    REQUIRED_FOREIGN_BUSINESS_TYPE: configFields.foreignBusinessTypeIds.default.errorTextRequired,
    REQUIRED_REVIEW_INFO_BELOW: Config.profileDefaults.default.errorDefaultTextBody,
    REQUIRED_SELECT_INTENT: Config.profileDefaults.default.selectIntentAlertText,
  };

  const {
    FormFuncWrapper,
    onSubmit,
    state: formContextState,
  } = useFormContextHelper(createDataFormErrorMap<OnboardingErrors>());

  const onboardingFlows = useMemo(() => {
    let onboardingFlows = onboardingFlowObject;

    const removePageFromFlow = (pageName: string, flow: FlowType): void => {
      onboardingFlows = {
        ...onboardingFlows,
        [flow]: {
          ...onboardingFlows[flow],
          pages: onboardingFlows[flow].pages.filter((it) => {
            return it.name !== pageName;
          }),
        },
      };
    };

    const removeNexusSpecificPages = (): void => {
      if (
        profileData.businessPersona === "FOREIGN" &&
        determineForeignBusinessType(profileData.foreignBusinessTypeIds) !== "NEXUS"
      ) {
        removePageFromFlow("industry-page", "FOREIGN");
        removePageFromFlow("municipality-page", "FOREIGN");
      }
    };

    const removeNonProfitForDomesticEmployer = (): void => {
      const isDomesticEmployer =
        profileData.businessPersona === "STARTING" &&
        profileData.industryId === "domestic-employer";
      if (profileData.businessPersona !== "STARTING") return;
      if (isDomesticEmployer) {
        removePageFromFlow("industry-page", "STARTING");
      } else {
        removePageFromFlow("industry-page-without-nonprofit", "STARTING");
      }
    };

    removeNexusSpecificPages();
    removeNonProfitForDomesticEmployer();

    return onboardingFlows;
  }, [profileData]);

  const routeToPage = useCallback(
    async (page: number): Promise<boolean> => {
      return router ? routeShallowWithQuery(router, "page", page) : false;
    },
    [router],
  );

  useEffect(() => {
    setCurrentFlow(getFlow(profileData));
  }, [profileData]);

  useEffect(() => {
    switch (error) {
      case "REQUIRED_EXISTING_BUSINESS":
        analytics.event.onboarding.error.select_business_status(
          Config.profileDefaults.fields.businessPersona.default.errorTextRequired,
        );
        break;
      case "REQUIRED_SELECT_INTENT":
        analytics.event.onboarding.error.select_business_intent(
          Config.profileDefaults.default.selectIntentAlertText,
        );
        break;
      default:
        break;
    }
  }, [Config, error]);

  const protectUpdateQueueAgainstRaceCondition = (
    currentUserData: UserData | undefined,
  ): boolean => {
    /*
    A user cannot be authenticated and have empty userData. In order to preserve any data that may
    have not yet returned, redirect the user to the landing page and out of the onboarding flow.
    */
    return state.isAuthenticated === IsAuthenticated.TRUE && currentUserData === undefined;
  };

  useEffect(() => {
    void (async (): Promise<void> => {
      if (
        !router?.isReady ||
        hasHandledRouting.current ||
        !state.activeUser ||
        state.isAuthenticated === IsAuthenticated.UNKNOWN ||
        !hasCompletedFetch
      ) {
        return;
      }

      hasHandledRouting.current = true;
      let localUpdateQueue = updateQueue;

      let currentUserData = updateQueue?.current();

      if (protectUpdateQueueAgainstRaceCondition(currentUserData)) {
        await router.push(ROUTES.loggedInFlowLandingPage);
        return;
      }

      if (currentUserData) {
        const queryAdditionalBusiness = router.query[QUERIES.additionalBusiness] as string;
        if (queryAdditionalBusiness === "true") {
          setIsAdditionalBusiness(true);
          setPreviousBusiness(getCurrentBusiness(currentUserData));
          const userDataWithAdditionalBusiness = addAdditionalBusiness(currentUserData);
          await updateQueue?.queue(userDataWithAdditionalBusiness).update({ local: true });
          currentUserData = userDataWithAdditionalBusiness;
        }

        setProfileData(currentUserData.businesses[currentUserData.currentBusinessId].profileData);
        setCurrentFlow(getFlow(currentUserData));
      } else {
        const emptyUser = {
          ...createEmptyUser(),
          email: state.activeUser.email,
          id: state.activeUser.id,
        };
        currentUserData = createEmptyUserData(emptyUser);
        setRegistrationDimension("Began Onboarding");
        localUpdateQueue = await createUpdateQueue(currentUserData);
        setProfileData(currentUserData.businesses[currentUserData.currentBusinessId].profileData);
      }

      const currentBusiness = currentUserData.businesses[currentUserData.currentBusinessId];
      if (currentBusiness.onboardingFormProgress === "COMPLETED") {
        const intentFlowUserState = {
          userData: currentUserData,
          isAuthenticated: state.isAuthenticated,
        };
        if (isLearnModeUser(intentFlowUserState)) {
          await router.replace(ROUTES.learnFlowLandingPage);
          return;
        }

        if (needsAccountSetup(intentFlowUserState)) {
          await router.replace(ROUTES.accountSetup);
          return;
        }

        if (currentBusiness.profileData.businessPersona === "OWNING") {
          await router.replace(ROUTES.dashboard);
        }

        await router.replace(ROUTES.loggedInFlowLandingPage);
        return;
      } else {
        const queryPage = Number(router.query[QUERIES.page]);
        const queryIndustryId = router.query[QUERIES.industry] as string | undefined;
        const querySectorId = router.query[QUERIES.sector] as string | undefined;
        const businessMunicipality = router.query[QUERIES.businessMunicipality] as
          | string
          | undefined;
        const queryFlow = router.query[QUERIES.flow] as string;
        const utmSource = router.query[QUERIES.utmSource] as string | undefined;

        if (businessMunicipality) {
          const municipalityResult = LookupMunicipalityByName(businessMunicipality);
          if (municipalityResult.name) {
            const newProfileData: ProfileData = {
              ...currentBusiness.profileData,
              municipality: municipalityResult,
            };
            setProfileData(newProfileData);
            localUpdateQueue?.queueProfileData(newProfileData);
          }
        }

        if (utmSource) {
          await localUpdateQueue
            ?.queueUser({
              accountCreationSource: utmSource,
            })
            .update({ local: true });
        }

        if (industryQueryParamIsValid(queryIndustryId)) {
          const newProfileData: ProfileData = {
            ...currentBusiness.profileData,
            businessPersona: "STARTING",
            industryId: queryIndustryId,
          };

          setProfileData(newProfileData);
          localUpdateQueue?.queueProfileData(newProfileData);

          if (hasEssentialQuestion(queryIndustryId)) {
            setPage({ current: 2, previous: 1 });
          } else {
            await completeOnboarding(newProfileData, localUpdateQueue);
          }
        } else if (querySectorId && sectorQueryParamIsValid(querySectorId)) {
          const newProfileData: ProfileData = {
            ...currentBusiness.profileData,
            businessPersona: "OWNING",
            sectorId: querySectorId,
            operatingPhase: OperatingPhaseId.GUEST_MODE_OWNING,
          };

          setProfileData(newProfileData);
          localUpdateQueue?.queueProfileData(newProfileData);
          await completeOnboarding(newProfileData, localUpdateQueue);
        } else if (pageQueryParamIsValid(onboardingFlows, currentBusiness, queryPage)) {
          setPage({ current: queryPage, previous: queryPage - 1 });
        } else if (flowQueryParamIsValid(queryFlow)) {
          await setBusinessPersonaAndRouteToPage(queryFlow, localUpdateQueue);
        } else {
          setPage({ current: 1, previous: 1 });
          await routeToPage(1);
        }
      }
    })().catch((error: unknown) => {
      console.error("Failed to initialize onboarding", error);
    });
  }, [router, state.activeUser, state.isAuthenticated, hasCompletedFetch]);

  const setBusinessPersonaAndRouteToPage = async (
    flow: string,
    updateQueue: UpdateQueue | undefined,
  ): Promise<void> => {
    const flowType = mapFlowQueryToPersona[flow as QUERY_PARAMS_VALUES["flow"]];
    const newProfileData: ProfileData = {
      ...profileData,
      businessPersona: flowType,
    };

    setProfileData(newProfileData);
    setCurrentFlow(flowType);

    /* The logic below used to skip the first page of onboarding for STARTING businesses,
    it has been temporarily commented out because it is incompatible with our current AB
    test to skip the second onboarding page.

    if (flowType === "OWNING") {
      setPage({ current: 1, previous: 1 });
    } else {
      setPage({ current: 2, previous: 1 });
    }
    */

    updateQueue?.queueProfileData(newProfileData);
  };

  const completeOnboarding = async (
    newProfileData: ProfileData,
    updateQueue: UpdateQueue | undefined,
  ): Promise<void> => {
    if (!updateQueue) return;

    setRegistrationDimension("Onboarded Guest");

    isAdditionalBusiness
      ? analytics.event.onboarding_last_page_save_additional_business_button.click.finish_additional_business_onboarding()
      : analytics.event.onboarding_last_page.submit.finish_onboarding();

    updateQueue.queueBusiness({
      ...updateQueue.currentBusiness(),
      profileData: newProfileData,
      onboardingFormProgress: "COMPLETED",
    });

    if (
      isRemoteWorkerOrSellerBusiness(updateQueue.currentBusiness()) &&
      OperatingPhaseId.GUEST_MODE
    ) {
      updateQueue.queueProfileData({
        operatingPhase: OperatingPhaseId.GUEST_MODE_WITH_BUSINESS_STRUCTURE,
      });
    }

    if (updateQueue.currentBusiness().profileData.legalStructureId) {
      updateQueue.queueTaskProgress({ [businessStructureTaskId]: "COMPLETED" });
    }

    const newUserData = await api.postGetAnnualFilings(updateQueue.current());
    updateQueue.queue(newUserData);
    await updateQueue.update();

    if (updateQueue.currentBusiness().profileData.businessPersona === "STARTING") {
      const intentFlowUserState = {
        userData: updateQueue.current(),
        isAuthenticated: state.isAuthenticated,
      };

      if (isLearnModeUser(intentFlowUserState)) {
        router &&
          (await router.push({
            pathname: ROUTES.learnFlowLandingPage,
          }));
      } else if (needsAccountSetup(intentFlowUserState)) {
        router &&
          (await router.push({
            pathname: ROUTES.accountSetup,
          }));
      } else {
        router &&
          (await router.push({
            pathname: ROUTES.loggedInFlowLandingPage,
            query: isAdditionalBusiness
              ? { [QUERIES.fromAdditionalBusiness]: "true" }
              : { [QUERIES.fromOnboarding]: "true" },
          }));
      }
    } else {
      router &&
        (await router.push({
          pathname: ROUTES.dashboard,
          query: { [QUERIES.fromOnboarding]: "true" },
        }));
    }
  };

  FormFuncWrapper(
    async (): Promise<void> => {
      scrollToTop();
      if (!updateQueue) return;
      let newProfileData = profileData;

      const hasBusinessPersonaChanged =
        profileData.businessPersona !== updateQueue.currentBusiness().profileData.businessPersona;
      if (page.current === 1 && hasBusinessPersonaChanged) {
        newProfileData = {
          ...emptyProfileData,
          businessName: profileData.businessName,
          industryId: profileData.businessPersona === "OWNING" ? "generic" : undefined,
          homeBasedBusiness: profileData.homeBasedBusiness,
          liquorLicense: profileData.liquorLicense,
          municipality: profileData.municipality,
          businessPersona: profileData.businessPersona,
          requiresCpa: profileData.requiresCpa,
          providesStaffingService: profileData.providesStaffingService,
          certifiedInteriorDesigner: profileData.certifiedInteriorDesigner,
          realEstateAppraisalManagement: profileData.realEstateAppraisalManagement,
          operatingPhase:
            profileData.businessPersona === "OWNING"
              ? OperatingPhaseId.GUEST_MODE_OWNING
              : OperatingPhaseId.GUEST_MODE,
          interstateLogistics: profileData.interstateLogistics,
          interstateMoving: profileData.interstateMoving,
          sectorId: profileData.sectorId,
        };

        setProfileData(newProfileData);
        setCurrentFlow(getFlow(profileData));
      }

      if (
        newProfileData.businessPersona === "FOREIGN" &&
        newProfileData.foreignBusinessTypeIds.length === 0 &&
        page.current === 2
      )
        return;

      const currentPage = onboardingFlows[currentFlow].pages[page.current - 1];
      updateQueue.queueProfileData(newProfileData);
      sendOnboardingOnSubmitEvents(updateQueue.current(), currentPage?.name);
      setAnalyticsDimensions(updateQueue.current());

      const isForeignBusinessTypeUnsupported =
        determineForeignBusinessType(profileData.foreignBusinessTypeIds) === "NONE";
      const hasMoreOnboardingPages = page.current + 1 <= onboardingFlows[currentFlow].pages.length;
      if (isForeignBusinessTypeUnsupported) {
        router &&
          (await router.push({
            pathname: ROUTES.unsupported,
            query: isAdditionalBusiness
              ? {
                  [QUERIES.additionalBusiness]: "true",
                  [QUERIES.previousBusinessId]: previousBusiness?.id,
                }
              : {},
          }));
      } else if (hasMoreOnboardingPages) {
        try {
          await updateQueue.update({ local: true });
        } catch (error) {
          throw new Error("Failed to persist the onboarding page", { cause: error });
        }
        const nextPage = page.current + 1;
        setPage({
          current: nextPage,
          previous: page.current,
        });
        try {
          await routeToPage(nextPage);
        } catch (error) {
          throw new Error("Failed to navigate to the next onboarding page", { cause: error });
        }
        headerRef.current?.focus();
      } else {
        await completeOnboarding(newProfileData, updateQueue);
      }
    },
    (isValid, errors) => {
      if (errors.length > 0 && !isValid) {
        scrollToTop();
        const banner = errors as ProfileError[];
        if (banner.length > 0) {
          setError(banner[0]);
          errorRef.current?.focus();
        } else {
          headerRef.current?.focus();
        }
      } else {
        setError(undefined);
      }
    },
  );

  const onBack = (): void => {
    if (page.current + 1 > 0) {
      setError(undefined);
      const previousPage = page.current - 1;
      setPage({
        current: previousPage,
        previous: page.current,
      });
      if (updateQueue?.current().user.onboardedAsLearningUser !== undefined) {
        updateQueue?.queueUser({ onboardedAsLearningUser: undefined }).update();
      }
      void routeToPage(previousPage).catch((error: unknown) => {
        console.error("Failed to navigate to the previous onboarding page", error);
      });
      headerRef.current?.focus();
    }
  };

  const pageTitle = modifyContent({
    content: Config.onboardingDefaults.pageTitle,
    condition: () => isAdditionalBusiness,
    modificationMap: {
      Additional: "Additional",
      additional: "additional",
    },
  });

  const header = (): ReactElement => {
    return (
      <div
        className="margin-y-2 desktop:margin-y-0 desktop:padding-bottom-1"
        data-testid={`page-${page.current.toString()}-header`}
      >
        <h1 ref={headerRef}>{`${pageTitle}`}</h1>
      </div>
    );
  };
  return (
    <MunicipalitiesContext.Provider value={{ municipalities: props.municipalities }}>
      <DataFormErrorMapContext.Provider value={formContextState}>
        <ProfileDataContext.Provider
          value={{
            state: {
              page: page.current,
              profileData: profileData,
              flow: currentFlow,
            },
            setProfileData,
            onBack,
          }}
        >
          <PageSeo title={getNextSeoTitle(`${pageTitle}`)} />
          <PageSkeleton
            showNavBar
            previousBusinessId={previousBusiness?.id}
            logoOnly={previousBusiness ? "NAVIGATOR_LOGO" : undefined}
          >
            <ReturnToPreviousBusinessBar previousBusiness={previousBusiness} />
            <main className="usa-section padding-top-0 desktop:padding-top-8" id="main">
              <SingleColumnContainer isSmallerWidth>
                {header()}
                {!isLargeScreen && <hr />}
                {error && (
                  <Alert dataTestid={`banner-alert-${error}`} variant="error" ref={errorRef}>
                    {OnboardingErrorLookup[error]}
                  </Alert>
                )}
                <UserDataErrorAlert />
              </SingleColumnContainer>
              <div className="slide-container">
                {onboardingFlows[currentFlow].pages.map((onboardingPage, index) => {
                  return (
                    <CssTransition
                      // biome-ignore lint/suspicious/noArrayIndexKey: a slide's identity is its page position; index + 1 is the page number
                      key={index}
                      isVisible={page.current === index + 1}
                      unmountOnExit
                      timeout={getTimeout(page, index + 1)}
                      className="width-100"
                      transitionClassName={getAnimation(page)}
                    >
                      <SingleColumnContainer isSmallerWidth>
                        <form
                          onSubmit={onSubmit}
                          className={`usa-prose onboarding-form margin-top-2`}
                          data-testid={`page-${index + 1}-form`}
                        >
                          {onboardingPage.component}
                          <hr className="margin-top-6 margin-bottom-2" />
                          <OnboardingButtonGroup
                            isAdditionalBusiness={isAdditionalBusiness}
                            isFinal={page.current === onboardingFlows[currentFlow].pages.length}
                          />
                          <DevOnlySkipOnboardingButton
                            setPage={setPage}
                            routeToPage={routeToPage}
                          />
                        </form>
                      </SingleColumnContainer>
                    </CssTransition>
                  );
                })}
              </div>
            </main>
          </PageSkeleton>
        </ProfileDataContext.Provider>
      </DataFormErrorMapContext.Provider>
    </MunicipalitiesContext.Provider>
  );
};

export const getStaticProps = (): GetStaticPropsResult<Props> => {
  return {
    props: {
      municipalities: loadAllMunicipalities(),
    },
  };
};

export default OnboardingPage;
