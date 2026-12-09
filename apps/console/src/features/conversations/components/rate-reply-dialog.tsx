import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/shared/components/ui/field";
import { Spinner } from "@/shared/components/ui/spinner";
import { Textarea } from "@/shared/components/ui/textarea";

export const CORRECTION_MAX_LENGTH = 2000;

export const RateReplyDialog = ({
  formId,
  open,
  onOpenChange,
  correction,
  onCorrectionChange,
  onSubmit,
  isSaving,
}: {
  formId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  correction: string;
  onCorrectionChange: (correction: string) => void;
  onSubmit: () => void;
  isSaving: boolean;
}) => {
  const tooLong = correction.trim().length > CORRECTION_MAX_LENGTH;

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Rate this reply as bad</DialogTitle>
          <DialogDescription>
            Say what the AI should have answered. You can turn the correction
            into a Q&A entry afterwards.
          </DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();

            if (!tooLong) {
              onSubmit();
            }
          }}
        >
          <Field data-invalid={tooLong}>
            <FieldLabel htmlFor={`${formId}-correction`}>
              Correction (optional)
            </FieldLabel>
            <Textarea
              aria-invalid={tooLong}
              className="min-h-32"
              id={`${formId}-correction`}
              onChange={(event) => {
                onCorrectionChange(event.target.value);
              }}
              value={correction}
            />
            {tooLong ? (
              <FieldError>
                Keep it under {CORRECTION_MAX_LENGTH.toLocaleString("en-US")}{" "}
                characters.
              </FieldError>
            ) : (
              <FieldDescription>
                Leave it empty to only mark the reply as bad.
              </FieldDescription>
            )}
          </Field>
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
          <Button disabled={isSaving || tooLong} form={formId} type="submit">
            {isSaving ? <Spinner data-icon="inline-start" /> : null}
            Save rating
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
