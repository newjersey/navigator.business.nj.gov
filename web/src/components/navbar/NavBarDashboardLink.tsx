import { useRouter } from "next/compat/router";
import { type ReactNode, useContext } from "react";
import { UnStyledButton } from "@/components/njwds-extended/UnStyledButton";
import { AuthContext } from "@/contexts/authContext";
import { useUserData } from "@/lib/data-hooks/useUserData";
import { isLearnModeUser, needsAccountSetup } from "@/lib/domain-logic/isLearnModeUser";
import { removeBusiness } from "@/lib/domain-logic/removeBusiness";
import { ROUTES } from "@/lib/domain-logic/routes";
import analytics from "@/lib/utils/analytics";

interface Props {
  linkText: string;
  className?: string;
  previousBusinessId?: string | undefined;
}

interface PublicProps {
  readonly linkText: string;
  readonly className?: string;
}

const accountLinkText = (props: PublicProps): ReactNode => {
  return (
    <span className={`text-primary text-semibold font-body-sm ${props.className ?? ""}`}>
      {props.linkText}
    </span>
  );
};

export const NavBarPublicDashboardLink = (props: PublicProps): ReactNode => {
  const router = useRouter();

  return (
    <div>
      <UnStyledButton
        onClick={async (): Promise<void> => {
          if (!router) return;
          analytics.event.my_account.click.my_account();
          await router.push(ROUTES.onboarding);
        }}
        ariaLabel="My Account Home"
      >
        {accountLinkText(props)}
      </UnStyledButton>
    </div>
  );
};

export const NavBarDashboardLink = (props: Props): ReactNode => {
  const router = useRouter();
  const { updateQueue, userData, business } = useUserData();
  const { state } = useContext(AuthContext);
  const intentFlowUserState = { userData, isAuthenticated: state.isAuthenticated };
  return (
    <div>
      <UnStyledButton
        onClick={async (): Promise<void> => {
          if (!router) return;
          analytics.event.my_account.click.my_account();
          if (!business?.onboardingFormProgress) {
            await router.push(ROUTES.onboarding);
            return;
          }
          if (isLearnModeUser(intentFlowUserState)) {
            await router.push(ROUTES.learnFlowLandingPage);
            return;
          }
          if (needsAccountSetup(intentFlowUserState)) {
            await router.push(ROUTES.accountSetup);
            return;
          }
          if (props.previousBusinessId) {
            if (!updateQueue || !userData) return;
            await updateQueue
              .queue(
                removeBusiness({
                  userData,
                  newCurrentBusinessId: props.previousBusinessId,
                  idToRemove: userData.currentBusinessId,
                }),
              )
              .update();
          }
          await router.push(ROUTES.dashboard);
        }}
        ariaLabel={
          business?.profileData.businessName
            ? `My Account for ${business?.profileData.businessName} Home`
            : "My Account Home"
        }
      >
        {accountLinkText(props)}
      </UnStyledButton>
    </div>
  );
};
