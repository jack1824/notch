import { toBookItem } from "@/components/studio/swatchbook/model";
import { getSwatchbook } from "@/lib/data/studio";
import { RoundThreeDemos } from "./RoundThreeDemos";

// Round 3's new parts on /dev/components (the client demos are in RoundThreeDemos). The
// delete confirm asks the store what uses a picture, so it shows on the signed-in student's
// newest Swatchbook item (read only: the demo never deletes); any student works, and one
// with an empty Swatchbook gets a line saying so.

export async function RoundThreeSection() {
  const { items } = await getSwatchbook();
  const first = items[0];
  return <RoundThreeDemos deleteItem={first ? toBookItem(first) : null} />;
}
