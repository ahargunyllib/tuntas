import { ImportKnowledgeDialog } from "../components/import-knowledge-dialog";
import { useImportKnowledge } from "../hooks/use-import-knowledge";

export const ImportKnowledgeContainer = () => {
  const {
    importError,
    clearImportError,
    isImporting,
    importFromUrl,
    uploadFile,
  } = useImportKnowledge();

  return (
    <ImportKnowledgeDialog
      importError={importError}
      isImporting={isImporting}
      onImportUrl={importFromUrl}
      onOpenChange={clearImportError}
      onUploadFile={uploadFile}
    />
  );
};
