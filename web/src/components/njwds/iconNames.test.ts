import { readNjwdsSpriteIconNames } from "../../scripts/njwdsIconSprite";
import { ICON_NAMES } from "./iconNames";

describe("ICON_NAMES", () => {
  it("matches the installed NJWDS sprite (regenerate with `pnpm --filter @businessnjgovnavigator/web run generate:icon-names`)", () => {
    expect(ICON_NAMES).toEqual(readNjwdsSpriteIconNames());
  });
});
