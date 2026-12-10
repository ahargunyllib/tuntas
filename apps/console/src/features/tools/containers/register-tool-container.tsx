import { ToolFormCard } from "../components/tool-form-card";
import { useRegisterToolForm } from "../hooks/use-register-tool-form";

export const RegisterToolContainer = () => {
  const { form, isSaving, submitError } = useRegisterToolForm();

  return (
    <ToolFormCard
      form={form}
      isSaving={isSaving}
      mode={{ kind: "register" }}
      submitError={submitError}
    />
  );
};
