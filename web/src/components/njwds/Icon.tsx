import type { ReactElement } from "react";
import type { IconName } from "@/components/njwds/iconNames";

interface Props {
  iconName: IconName;
  className?: string;
  label?: string;
  "data-testid"?: string;
  id?: string;
}

export const Icon = (props: Props): ReactElement => {
  return (
    <svg
      className={`usa-icon ${props.className ?? ""}`}
      aria-label={props.label}
      aria-hidden="true"
      focusable="false"
      role="img"
      data-testid={props["data-testid"]}
      id={props.id}
    >
      <use xlinkHref={`/vendor/img/sprite.svg#${props.iconName}`} />
    </svg>
  );
};
