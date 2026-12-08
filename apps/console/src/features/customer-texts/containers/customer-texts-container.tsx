import { useQuery } from "@tanstack/react-query";
import type { CustomerTexts } from "@tuntas/contracts";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { orpc } from "@/shared/lib/orpc";

import { CustomerTextsEditor } from "../components/customer-texts-editor";
import { useCustomerTextsForm } from "../hooks/use-customer-texts-form";

const CustomerTextsFormContainer = ({ texts }: { texts: CustomerTexts }) => {
  const { form, isSaving } = useCustomerTextsForm(texts);

  return <CustomerTextsEditor form={form} isSaving={isSaving} />;
};

export const CustomerTextsContainer = () => {
  const texts = useQuery(orpc.console.customerTexts.get.queryOptions());

  if (texts.isPending) {
    return <LoadingState label="Loading the Customer texts…" />;
  }

  if (texts.isError) {
    return <LoadError title="We couldn't load the Customer texts" />;
  }

  return <CustomerTextsFormContainer texts={texts.data} />;
};
