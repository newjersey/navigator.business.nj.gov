// Regenerates src/components/njwds/iconNames.ts from the installed @newjersey/njwds sprite.
// njwdsIconSprite.test.ts fails when an upgrade changes the sprite's icons. Running this script will fix the issue.
import fs from "node:fs";
import {
  ICON_NAMES_MODULE_PATH,
  NJWDS_SPRITE_PATH,
  readNjwdsSpriteIconNames,
  renderIconNamesModule,
} from "./njwdsIconSprite";

const iconNames = readNjwdsSpriteIconNames();
if (iconNames.length === 0) {
  console.error(`No <symbol id="..."> entries found in ${NJWDS_SPRITE_PATH}.`);
  process.exitCode = 1;
} else {
  fs.writeFileSync(ICON_NAMES_MODULE_PATH, renderIconNamesModule(iconNames));
  console.log(`Wrote ${iconNames.length} icon names to ${ICON_NAMES_MODULE_PATH}.`);
}
