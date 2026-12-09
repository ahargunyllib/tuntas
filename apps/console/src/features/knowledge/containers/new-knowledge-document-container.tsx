import { KnowledgeDocumentEditor } from "../components/knowledge-document-editor";
import { useKnowledgeDocumentForm } from "../hooks/use-knowledge-document-form";

export const NewKnowledgeDocumentContainer = () => {
  const { form, isSaving, submitError } = useKnowledgeDocumentForm(null);

  return (
    <KnowledgeDocumentEditor
      document={null}
      form={form}
      isSaving={isSaving}
      submitError={submitError}
    />
  );
};
