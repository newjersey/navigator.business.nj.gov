import type { ReactElement } from "react";

interface Props {
  className?: string;
  "data-testid"?: string;
}

/** Takes up the same space as an `Icon`, so neighboring content doesn't shift when there is none. */
export const IconPlaceholder = (props: Props): ReactElement => {
  return (
    <span
      className={`usa-icon ${props.className ?? ""}`}
      aria-hidden="true"
      data-testid={props["data-testid"]}
    />
  );
};
