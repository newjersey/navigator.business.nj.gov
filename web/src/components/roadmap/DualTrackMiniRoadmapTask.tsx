import Link from "next/link";
import type { ReactElement } from "react";
import { DualTrackRoadmapStepIndicator } from "@/components/roadmap/DualTrackRoadmapStepIndicator";

interface Props {
  task: { id: string; name: string };
  active: boolean;
  onTaskClick?: () => void;
  stepNumber: number;
  isLearnTask?: boolean;
}

export const DualTrackMiniRoadmapTask = (props: Props): ReactElement => {
  const linkPrefix = props.isLearnTask ? "learn" : "tasks";
  return (
    <Link
      className="width-full display-block text-no-underline"
      href={`/${linkPrefix}/${props.task.id}`}
      onClick={props.onTaskClick}
    >
      <div
        className={`flex flex-row width-full padding-y-1 padding-right-4 text-underline-hover h6-styling ${
          props.active ? "learn-mini-roadmap-task--active" : ""
        }`}
        data-task={props.task.id}
        data-testid={`mini-roadmap-task-${props.task.id}`}
      >
        <DualTrackRoadmapStepIndicator stepNumber={props.stepNumber} active={props.active} />
        <div className="margin-left-5">{props.task.name}</div>
      </div>
    </Link>
  );
};
