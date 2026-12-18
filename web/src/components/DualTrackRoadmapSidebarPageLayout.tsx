import type { ReactElement } from "react";
import { Icon } from "@/components/njwds/Icon";
import {
  SidebarPageLayout,
  type SidebarPageLayoutProps,
} from "@/components/njwds-layout/SidebarPageLayout";
import { DualTrackMiniRoadmap } from "@/components/roadmap/DualTrackMiniRoadmap";
import { useConfig } from "@/lib/data-hooks/useConfig";
import { useUserData } from "@/lib/data-hooks/useUserData";
import { templateEval } from "@/lib/utils/helpers";

interface Props extends Omit<SidebarPageLayoutProps, "navChildren"> {
  taskId: string | undefined;
  hideMiniRoadmap?: boolean;
}

export const DualTrackRoadmapSidebarPageLayout = ({
  children,
  taskId,
  ...props
}: Props): ReactElement => {
  const { Config } = useConfig();
  const { userData } = useUserData();
  const isUserLoggedIn = !!userData?.user.myNJUserKey;
  const steps = isUserLoggedIn ? [] : Config.dualTrackRoadmap.learnPages.steps;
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
            <DualTrackMiniRoadmap activeTaskId={taskId} hideHeader />
          </nav>
        </details>
      )}
      <SidebarPageLayout
        navChildren={props.hideMiniRoadmap ? null : <DualTrackMiniRoadmap activeTaskId={taskId} />}
        belowBoxComponent={props.belowBoxComponent}
        outlineBox={false}
        showBackButton={false}
        divider={false}
      >
        {children}
      </SidebarPageLayout>
    </main>
  );
};
