import { RegisterToolForm } from "../components/register-tool-form";
import { useRegisterToolForm } from "../hooks/use-register-tool-form";

export const RegisterToolContainer = () => {
  const { form, isSaving, submitError } = useRegisterToolForm();

  return (
    <RegisterToolForm
      form={form}
      isSaving={isSaving}
      submitError={submitError}
    />
  );
};
