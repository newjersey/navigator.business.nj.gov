import { type ReactElement, useContext } from "react";
import { Icon } from "@/components/njwds/Icon";
import {
  SidebarPageLayout,
  type SidebarPageLayoutProps,
} from "@/components/njwds-layout/SidebarPageLayout";
import { DualTrackMiniRoadmap } from "@/components/roadmap/DualTrackMiniRoadmap";
import { AuthContext } from "@/contexts/authContext";
import { useConfig } from "@/lib/data-hooks/useConfig";
import { useUserData } from "@/lib/data-hooks/useUserData";
import { isLearnModeUser } from "@/lib/domain-logic/isLearnModeUser";
import { templateEval } from "@/lib/utils/helpers";

interface Props extends Omit<SidebarPageLayoutProps, "navChildren"> {
  taskId: string | undefined;
  hideMiniRoadmap?: boolean;
  showBackButton?: boolean;
}

export const DualTrackRoadmapSidebarPageLayout = ({
  children,
  taskId,
  ...props
}: Props): ReactElement => {
  const { Config } = useConfig();
  const { userData } = useUserData();
  const { state } = useContext(AuthContext);
  const isLearnMode = isLearnModeUser({ userData, isAuthenticated: state.isAuthenticated });
  const steps = isLearnMode
    ? Config.dualTrackRoadmap.learnPages.steps
    : Config.dualTrackRoadmap.loggedInPages.steps;
  const activeStepIndex = steps.findIndex((step) => step.id === taskId);
  const stepCounterText = templateEval(Config.dualTrackRoadmap.stepCounterText, {
    currentStep: String(activeStepIndex + 1),
    totalSteps: String(steps.length),
  });

  return (
    <main id="main">
      {!props.hideMiniRoadmap && activeStepIndex >= 0 && (
        <details className="learn-mobile-roadmap">
          <summary className="learn-mobile-roadmap__summary">
            <span>
              <span className="display-block font-body-2xs text-bold">{stepCounterText}</span>
              <span className="display-block text-bold learn-mobile-roadmap__title">
                {steps[activeStepIndex].name}
              </span>
            </span>
            <Icon
              className="usa-icon--size-4 learn-mobile-roadmap__chevron"
              iconName="expand_more"
            />
          </summary>
          <nav
            aria-label={Config.dualTrackRoadmap.stepsHeader}
            className="learn-mobile-roadmap__nav"
          >
            <DualTrackMiniRoadmap activeTaskId={taskId} hideHeader isLearnMode={isLearnMode} />
          </nav>
        </details>
      )}
      <SidebarPageLayout
        navChildren={
          props.hideMiniRoadmap ? null : (
            <DualTrackMiniRoadmap activeTaskId={taskId} isLearnMode={isLearnMode} />
          )
        }
        belowBoxComponent={props.belowBoxComponent}
        outlineBox={false}
        showBackButton={props.showBackButton}
        divider={false}
      >
        {children}
      </SidebarPageLayout>
    </main>
  );
};
