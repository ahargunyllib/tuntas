import { AddMcpServerForm } from "../components/add-mcp-server-form";
import { useAddMcpServerForm } from "../hooks/use-add-mcp-server-form";

export const AddMcpServerContainer = () => {
  const { form, isSaving, submitError } = useAddMcpServerForm();

  return (
    <AddMcpServerForm
      form={form}
      isSaving={isSaving}
      submitError={submitError}
    />
  );
};
