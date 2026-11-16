import { stageCategories, stagesList } from "@nextrole/shared";
import { PageSection } from "../components/Page";
import { OptionListEditor } from "./OptionListEditor";

const categories = new Intl.ListFormat("en-US", { type: "disjunction" }).format(stageCategories.values.map((category) => category.label.toLowerCase()));

export function StagesSection() {
  return (
    <PageSection id="stages" title="Stages" description={`An application's steps, in order. The category decides whether it is ${categories}.`}>
      <OptionListEditor definition={stagesList} untitled />
    </PageSection>
  );
}
