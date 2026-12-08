import type { BusinessUser } from "@businessnjgovnavigator/shared/businessUser";
import type { BusinessPersona } from "@businessnjgovnavigator/shared/profileData";
import {
  generateBusiness,
  generateProfileData,
  generateUser,
  generateUserDataForBusiness,
} from "@businessnjgovnavigator/shared/test";
import { IsAuthenticated } from "@/lib/auth/AuthContext";
import {
  type IntentFlowUserState,
  isLearnModeUser,
  needsAccountSetup,
} from "@/lib/domain-logic/isLearnModeUser";

const generateIntentFlowUserState = ({
  user,
  businessPersona = "STARTING",
  isAuthenticated = IsAuthenticated.FALSE,
}: {
  readonly user?: Partial<BusinessUser>;
  readonly businessPersona?: BusinessPersona;
  readonly isAuthenticated?: IsAuthenticated;
} = {}): IntentFlowUserState => {
  return {
    userData: generateUserDataForBusiness(
      generateBusiness({ profileData: generateProfileData({ businessPersona }) }),
      { user: generateUser({ onboardedAsLearningUser: true, ...user }) },
    ),
    isAuthenticated,
  };
};

describe("isLearnModeUser", () => {
  const originalFlag = process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW;

  beforeEach(() => {
    process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "true";
  });

  afterAll(() => {
    process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = originalFlag;
  });

  it("returns true for a starting guest who onboarded as a learning user", () => {
    expect(isLearnModeUser(generateIntentFlowUserState())).toBe(true);
  });

  it("returns false when the intent selection flow is disabled", () => {
    process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "false";
    expect(isLearnModeUser(generateIntentFlowUserState())).toBe(false);
  });

  it("returns false when user data is undefined", () => {
    expect(isLearnModeUser({ userData: undefined, isAuthenticated: IsAuthenticated.FALSE })).toBe(
      false,
    );
  });

  it("returns false when the user did not onboard as a learning user", () => {
    expect(
      isLearnModeUser(generateIntentFlowUserState({ user: { onboardedAsLearningUser: false } })),
    ).toBe(false);
    expect(
      isLearnModeUser(
        generateIntentFlowUserState({ user: { onboardedAsLearningUser: undefined } }),
      ),
    ).toBe(false);
  });

  it("returns false when the user is logged in, even without a myNJ key", () => {
    expect(
      isLearnModeUser(generateIntentFlowUserState({ isAuthenticated: IsAuthenticated.TRUE })),
    ).toBe(false);
  });

  it("returns false while authentication is still unknown", () => {
    expect(
      isLearnModeUser(generateIntentFlowUserState({ isAuthenticated: IsAuthenticated.UNKNOWN })),
    ).toBe(false);
  });

  it("returns false when the business persona is not STARTING", () => {
    expect(isLearnModeUser(generateIntentFlowUserState({ businessPersona: "OWNING" }))).toBe(false);
  });
});

describe("needsAccountSetup", () => {
  const originalFlag = process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW;

  beforeEach(() => {
    process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "true";
  });

  afterAll(() => {
    process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = originalFlag;
  });

  it("returns true for a starting guest who chose they are ready to start", () => {
    expect(
      needsAccountSetup(generateIntentFlowUserState({ user: { onboardedAsLearningUser: false } })),
    ).toBe(true);
  });

  it("returns false for a guest who skipped the intent question through the industry query param", () => {
    expect(
      needsAccountSetup(
        generateIntentFlowUserState({ user: { onboardedAsLearningUser: undefined } }),
      ),
    ).toBe(false);
  });

  it("returns false for a learn mode user", () => {
    expect(needsAccountSetup(generateIntentFlowUserState())).toBe(false);
  });

  it("returns false when the intent selection flow is disabled", () => {
    process.env.FEATURE_ENABLE_INTENT_SELECTION_FLOW = "false";
    expect(
      needsAccountSetup(generateIntentFlowUserState({ user: { onboardedAsLearningUser: false } })),
    ).toBe(false);
  });

  it("returns false when user data is undefined", () => {
    expect(needsAccountSetup({ userData: undefined, isAuthenticated: IsAuthenticated.FALSE })).toBe(
      false,
    );
  });

  it("returns false when the user is logged in, even without a myNJ key", () => {
    expect(
      needsAccountSetup(
        generateIntentFlowUserState({
          user: { onboardedAsLearningUser: false },
          isAuthenticated: IsAuthenticated.TRUE,
        }),
      ),
    ).toBe(false);
  });

  it("returns false while authentication is still unknown", () => {
    expect(
      needsAccountSetup(
        generateIntentFlowUserState({
          user: { onboardedAsLearningUser: false },
          isAuthenticated: IsAuthenticated.UNKNOWN,
        }),
      ),
    ).toBe(false);
  });

  it("returns false when the business persona is not STARTING", () => {
    expect(
      needsAccountSetup(
        generateIntentFlowUserState({
          user: { onboardedAsLearningUser: false },
          businessPersona: "OWNING",
        }),
      ),
    ).toBe(false);
  });
});
