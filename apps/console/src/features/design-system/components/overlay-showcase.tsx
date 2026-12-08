import { InfoIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/components/ui/alert-dialog";
import { Badge } from "@/shared/components/ui/badge";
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
import { Field, FieldGroup, FieldLabel } from "@/shared/components/ui/field";
import { Input } from "@/shared/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/shared/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/shared/components/ui/sheet";
import { Textarea } from "@/shared/components/ui/textarea";
import { toast } from "@/shared/components/ui/toast";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shared/components/ui/tooltip";

import { ShowcaseSection } from "./showcase-section";

const EditAnswerDialog = () => (
  <Dialog>
    <DialogTrigger render={<Button variant="outline" />}>
      Edit Q&A
    </DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Edit answer</DialogTitle>
        <DialogDescription>
          The AI uses this answer word for word when the question matches.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="qa-question">Question</FieldLabel>
          <Input defaultValue="Do you ship to Bali?" id="qa-question" />
        </Field>
        <Field>
          <FieldLabel htmlFor="qa-answer">Answer</FieldLabel>
          <Textarea
            defaultValue="Yes. Orders to Bali arrive in 3 to 5 business days."
            id="qa-answer"
          />
        </Field>
      </FieldGroup>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
        <DialogClose render={<Button />}>Save answer</DialogClose>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

const DeleteDocumentDialog = () => {
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog onOpenChange={setOpen} open={open}>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        Delete document
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-danger-soft text-danger">
            <Trash2Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>Delete Return policy.pdf?</AlertDialogTitle>
          <AlertDialogDescription>
            The AI stops using it right away. 12 saved answers cite this
            document.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep document</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setOpen(false);
              toast.add({
                type: "success",
                title: "Return policy.pdf deleted",
              });
            }}
            variant="destructive"
          >
            Delete document
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

const DocumentSheet = () => (
  <Sheet>
    <SheetTrigger render={<Button variant="outline" />}>
      Open document details
    </SheetTrigger>
    <SheetContent>
      <SheetHeader>
        <SheetTitle>Return policy.pdf</SheetTitle>
        <SheetDescription>Uploaded by Rina on 3 Dec 2026.</SheetDescription>
      </SheetHeader>
      <div className="text-small flex flex-col gap-3 px-4">
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Status</span>
          <Badge variant="attention">Conflict</Badge>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Cited in</span>
          <span>12 answers</span>
        </div>
        <pre className="bg-surface-sunken text-mono rounded-sm p-3 font-mono whitespace-pre-wrap">
          §2 Refunds are accepted within 14 days of delivery.
        </pre>
      </div>
    </SheetContent>
  </Sheet>
);

export const OverlayShowcase = () => (
  <ShowcaseSection
    description="Floating layers are the only place shadows appear."
    title="Overlays"
  >
    <div className="flex flex-wrap items-center gap-2">
      <EditAnswerDialog />
      <DeleteDocumentDialog />
      <DocumentSheet />
      <Popover>
        <PopoverTrigger render={<Button variant="outline" />}>
          Why escalated?
        </PopoverTrigger>
        <PopoverContent>
          <PopoverHeader>
            <PopoverTitle>AI escalated</PopoverTitle>
            <PopoverDescription>
              The refund is $240, above the $100 approval limit.
            </PopoverDescription>
          </PopoverHeader>
        </PopoverContent>
      </Popover>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label="About risk levels"
              size="icon"
              variant="ghost"
            />
          }
        >
          <InfoIcon />
        </TooltipTrigger>
        <TooltipContent>
          Risk levels decide who approves a tool call.
        </TooltipContent>
      </Tooltip>
    </div>
  </ShowcaseSection>
);
