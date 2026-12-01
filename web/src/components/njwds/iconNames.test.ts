import type { ComponentProps } from "react";
import type { Icon } from "./Icon";
import { ICON_NAMES } from "./iconNames";

describe("ICON_NAMES", () => {
  // Enforced by `pnpm run typecheck`: the @ts-expect-error fails the build if Icon ever accepts
  // an arbitrary string again.
  it("is the only set of names Icon accepts", () => {
    const props: ComponentProps<typeof Icon> = {
      // @ts-expect-error the sprite id is do_not_disturb, so this name renders a blank icon
      iconName: "do-not-disturb",
    };
    expect(ICON_NAMES).not.toContain(props.iconName);
  });
});
