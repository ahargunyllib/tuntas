import { MAX_KNOWLEDGE_UPLOAD_BYTES } from "@tuntas/contracts";
import { CircleAlertIcon, DownloadIcon } from "lucide-react";
import { useId, useState } from "react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/shared/components/ui/field";
import { Input } from "@/shared/components/ui/input";
import { Spinner } from "@/shared/components/ui/spinner";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/shared/components/ui/tabs";

const MAX_UPLOAD_MB = MAX_KNOWLEDGE_UPLOAD_BYTES / 1024 / 1024;

type ImportSource = "url" | "file";

export const ImportKnowledgeDialog = ({
  importError,
  isImporting,
  onOpenChange,
  onImportUrl,
  onUploadFile,
}: {
  importError: string | null;
  isImporting: boolean;
  onOpenChange: () => void;
  onImportUrl: (url: string) => void;
  onUploadFile: (file: File) => void;
}) => {
  const formId = useId();
  const [source, setSource] = useState<ImportSource>("url");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const canImport =
    !isImporting && (source === "url" ? url.trim().length > 0 : file !== null);

  return (
    <Dialog onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button variant="outline" />}>
        <DownloadIcon data-icon="inline-start" />
        Import
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Import knowledge</DialogTitle>
          <DialogDescription>
            Tuntas keeps the text as a new document. You can edit it after the
            import.
          </DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();

            if (source === "url") {
              onImportUrl(url.trim());
            } else if (file !== null) {
              onUploadFile(file);
            }
          }}
        >
          <Tabs
            onValueChange={(value: ImportSource) => {
              setSource(value);
            }}
            value={source}
          >
            <TabsList>
              <TabsTrigger value="url">Website page</TabsTrigger>
              <TabsTrigger value="file">File</TabsTrigger>
            </TabsList>
            <TabsContent value="url">
              <FieldGroup className="pt-4">
                <Field>
                  <FieldLabel htmlFor={`${formId}-url`}>
                    Page address
                  </FieldLabel>
                  <Input
                    id={`${formId}-url`}
                    inputMode="url"
                    onChange={(event) => {
                      setUrl(event.target.value);
                    }}
                    placeholder="https://www.example.com/returns"
                    type="url"
                    value={url}
                  />
                  <FieldDescription>
                    One public page, such as your returns policy. Links on it
                    aren't followed.
                  </FieldDescription>
                </Field>
              </FieldGroup>
            </TabsContent>
            <TabsContent value="file">
              <FieldGroup className="pt-4">
                <Field data-invalid={fileError !== null}>
                  <FieldLabel htmlFor={`${formId}-file`}>File</FieldLabel>
                  <Input
                    accept=".pdf,.md,.markdown,.txt,application/pdf,text/markdown,text/plain"
                    aria-invalid={fileError !== null}
                    id={`${formId}-file`}
                    onChange={(event) => {
                      const picked = event.target.files?.[0] ?? null;

                      const tooLarge =
                        picked !== null &&
                        picked.size > MAX_KNOWLEDGE_UPLOAD_BYTES;

                      setFileError(
                        tooLarge
                          ? `Pick a file up to ${String(MAX_UPLOAD_MB)} MB.`
                          : null
                      );
                      setFile(tooLarge ? null : picked);
                    }}
                    type="file"
                  />
                  <FieldDescription>
                    PDF, Markdown, or plain text, up to {MAX_UPLOAD_MB} MB.
                  </FieldDescription>
                  {fileError === null ? null : (
                    <p className="text-danger text-small">{fileError}</p>
                  )}
                </Field>
              </FieldGroup>
            </TabsContent>
          </Tabs>
          {importError === null ? null : (
            <Alert className="mt-4" variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>Nothing was imported</AlertTitle>
              <AlertDescription>{importError}</AlertDescription>
            </Alert>
          )}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
          <Button disabled={!canImport} form={formId} type="submit">
            {isImporting ? <Spinner data-icon="inline-start" /> : null}
            Import
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
