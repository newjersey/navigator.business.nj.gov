import { getCurrentBusiness, type UserData } from "@businessnjgovnavigator/shared";
import { IsAuthenticated } from "@/lib/auth/AuthContext";

export interface IntentFlowUserState {
  readonly userData: UserData | undefined;
  readonly isAuthenticated: IsAuthenticated;
}

const isStartingGuestInIntentFlow = (
  state: IntentFlowUserState,
): state is IntentFlowUserState & { readonly userData: UserData } => {
  if (process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW !== "true" || !state.userData) {
    return false;
  }
  return (
    state.isAuthenticated === IsAuthenticated.FALSE &&
    getCurrentBusiness(state.userData).profileData.businessPersona === "STARTING"
  );
};

export const isLearnModeUser = (state: IntentFlowUserState): boolean => {
  return isStartingGuestInIntentFlow(state) && state.userData.user.onboardedAsLearningUser === true;
};

export const needsAccountSetup = (state: IntentFlowUserState): boolean => {
  return (
    isStartingGuestInIntentFlow(state) && state.userData.user.onboardedAsLearningUser === false
  );
};
