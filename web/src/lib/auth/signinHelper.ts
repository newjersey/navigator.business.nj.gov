import {
  createEmptyUser,
  getCurrentBusiness,
  type UserData,
} from "@businessnjgovnavigator/shared/";
import type { Dispatch } from "react";
import type { NeedsAccountContextType } from "@/contexts/needsAccountContext";
import * as api from "@/lib/api-client/apiClient";
import type { ActiveUser, AuthAction } from "@/lib/auth/AuthContext";
import { ROUTES } from "@/lib/domain-logic/routes";
import { AccountLinkingErrorStorageFactory } from "@/lib/storage/AccountLinkingErrorStorage";
import { UserDataStorageFactory } from "@/lib/storage/UserDataStorage";
import type { UpdateQueue } from "@/lib/UpdateQueue";
import analytics from "@/lib/utils/analytics";
import {
  setAnalyticsDimensions,
  setOnLoadDimensions,
  setRegistrationDimension,
  setUserId,
} from "@/lib/utils/analytics-helpers";
import * as session from "./sessionHelper";
import { triggerSignOut } from "./sessionHelper";

export const onSignIn = async (dispatch: Dispatch<AuthAction>): Promise<void> => {
  const user = await session.getActiveUser();
  dispatch({
    type: "LOGIN",
    activeUser: user,
  });

  const userData = await api.getUserData(user.id);
  setRegistrationDimension("Fully Registered");
  setOnLoadDimensions(userData);
};

// Pages that work for anonymous visitors still need a logged-in user's session restored,
// but must not send anonymous visitors through guest sign-in, which redirects them away.
export const onOptionalAuthPageLoad = async (dispatch: Dispatch<AuthAction>): Promise<void> => {
  try {
    const activeUser = await session.getActiveUser();
    dispatch({ type: "LOGIN", activeUser });
  } catch {
    dispatch({ type: "LOGOUT", activeUser: undefined });
  }
};

export type SelfRegRouter = {
  replace: (url: string) => Promise<boolean>;
  asPath: string | undefined;
};

export const onSelfRegister = ({
  router,
  updateQueue,
  userData,
  setRegistrationStatus,
}: {
  router: SelfRegRouter;
  updateQueue: UpdateQueue | undefined;
  userData: UserData | undefined;
  setRegistrationStatus: NeedsAccountContextType["setRegistrationStatus"];
}): void => {
  if (!userData || !updateQueue) {
    return;
  }
  setRegistrationStatus("IN_PROGRESS");

  const { returnToLink } = getCurrentBusiness(userData).preferences;
  const fallback = router.asPath?.includes(ROUTES.accountSetup) ? "" : router.asPath || "";
  const route = returnToLink || fallback;

  api
    .postSelfReg({
      ...userData,
      businesses: {
        ...userData.businesses,
        [userData.currentBusinessId]: {
          ...userData.businesses[userData.currentBusinessId],
          preferences: {
            ...userData.businesses[userData.currentBusinessId].preferences,
            returnToLink: route,
          },
        },
      },
    })
    .then(async (response) => {
      await updateQueue.queue(response.userData).update();
      await router.replace(response.authRedirectURL);
    })
    .catch((error) => {
      if (error === 409) {
        setRegistrationStatus("DUPLICATE_ERROR");
      } else {
        setRegistrationStatus("RESPONSE_ERROR");
      }
    });
};

export const onGuestSignIn = async ({
  push,
  pathname,
  asPath,
  dispatch,
  encounteredMyNjLinkingError,
}: {
  push: (url: string) => Promise<boolean>;
  pathname: string;
  asPath?: string;
  dispatch: Dispatch<AuthAction>;
  encounteredMyNjLinkingError?: boolean | undefined;
}): Promise<void> => {
  const userDataStorage = UserDataStorageFactory();
  const accountLinkingErrorStorage = AccountLinkingErrorStorageFactory();
  let userData = userDataStorage.getCurrentUserData();
  if (userData?.user.myNJUserKey) {
    userDataStorage.deleteCurrentUser();
    userData = undefined;
  }

  const emptyUser = createEmptyUser();
  const activeUser: ActiveUser = userData?.user
    ? {
        email: userData.user.email,
        id: userData.user.id,
        encounteredMyNjLinkingError:
          encounteredMyNjLinkingError ??
          accountLinkingErrorStorage.getEncounteredMyNjLinkingError(),
      }
    : {
        email: emptyUser.email,
        id: emptyUser.id,
        encounteredMyNjLinkingError:
          encounteredMyNjLinkingError ??
          accountLinkingErrorStorage.getEncounteredMyNjLinkingError(),
      };
  dispatch({
    type: "LOGIN_GUEST",
    activeUser: activeUser,
  });
  if (encounteredMyNjLinkingError) {
    accountLinkingErrorStorage.setEncounteredMyNjLinkingError(encounteredMyNjLinkingError);
  }
  setUserId(activeUser.id, true);
  const onboardingRoute = asPath?.startsWith(ROUTES.onboarding) ? asPath : ROUTES.onboarding;
  if (userData) {
    setAnalyticsDimensions(userData, true);
    if (getCurrentBusiness(userData).onboardingFormProgress === "UNSTARTED") {
      setRegistrationDimension("Began Onboarding");
      push(onboardingRoute);
    } else if (pathname === ROUTES.login) {
      setRegistrationDimension("Onboarded Guest");
      push(ROUTES.accountSetup);
    } else {
      setRegistrationDimension("Onboarded Guest");
    }
  } else {
    switch (pathname) {
      case ROUTES.welcome: {
        setRegistrationDimension("Not Started");
        push(ROUTES.welcome);
        break;
      }
      case ROUTES.onboarding: {
        setRegistrationDimension("Began Onboarding");
        break;
      }
      case ROUTES.loading: {
        if (!encounteredMyNjLinkingError) {
          setRegistrationDimension("Began Onboarding");
          push(onboardingRoute);
        }
        break;
      }
      case ROUTES.login: {
        setRegistrationDimension("Began Onboarding");
        push(onboardingRoute);
        break;
      }
      case ROUTES.njeda: {
        break;
      }
      case ROUTES.loginSupport: {
        break;
      }
      default: {
        setRegistrationDimension("Not Started");
        push(ROUTES.landing);
      }
    }
  }
};

interface SignOutOptions {
  readonly push: (url: string) => Promise<boolean>;
  readonly dispatch: Dispatch<AuthAction>;
  readonly clearUserData: () => Promise<void>;
}

export const onSignOut = async ({
  push,
  dispatch,
  clearUserData,
}: SignOutOptions): Promise<void> => {
  analytics.event.roadmap_logout_button.click.log_out();
  await triggerSignOut();
  await clearUserData();
  dispatch({
    type: "LOGOUT",
    activeUser: undefined,
  });
  await push(ROUTES.landing);
};
