import type { ReactElement } from "react";
import { Heading } from "@/components/njwds-extended/Heading";
import { DualTrackMiniRoadmapTask } from "@/components/roadmap/DualTrackMiniRoadmapTask";
import { useConfig } from "@/lib/data-hooks/useConfig";
import analytics from "@/lib/utils/analytics";

interface Props {
  activeTaskId?: string | undefined;
  onTaskClick?: () => void;
  hideHeader?: boolean;
  isLearnMode?: boolean;
}

export const DualTrackMiniRoadmap = (props: Props): ReactElement => {
  const { Config } = useConfig();
  const steps = props.isLearnMode
    ? Config.dualTrackRoadmap.learnPages.steps
    : Config.dualTrackRoadmap.loggedInPages.steps;

  return (
    <>
      {!props.hideHeader && (
        <Heading level={3} className="flex flex-align-center margin-0-override padding-bottom-1">
          {Config.dualTrackRoadmap.stepsHeader}
        </Heading>
      )}

      <div className="learn-mini-roadmap-steps">
        {steps.map((task, index) => {
          return (
            <div key={task.id} className="learn-mini-roadmap-step padding-y-05">
              <DualTrackMiniRoadmapTask
                task={task}
                active={task.id === props.activeTaskId}
                isLearnTask={props.isLearnMode}
                onTaskClick={() => {
                  props.onTaskClick?.();
                  const currentTaskId = steps.findIndex((t) => t.id === props.activeTaskId) + 1;
                  const targetTaskId = steps.findIndex((t) => t.id === task.id) + 1;
                  if (props.isLearnMode) {
                    analytics.event.learn_page.click.side_nav_click(
                      currentTaskId,
                      targetTaskId,
                      task.name,
                    );
                  }
                }}
                stepNumber={index + 1}
              />
            </div>
          );
        })}
      </div>
    </>
  );
};
