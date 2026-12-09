import { Trash2Icon } from "lucide-react";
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
import { Button } from "@/shared/components/ui/button";
import { Spinner } from "@/shared/components/ui/spinner";

export const RemoveKnowledgeDocumentButton = ({
  title,
  isRemoving,
  onRemove,
}: {
  title: string;
  isRemoving: boolean;
  onRemove: () => void;
}) => {
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog onOpenChange={setOpen} open={open}>
      <AlertDialogTrigger
        render={
          <Button
            aria-label={`Remove ${title}`}
            disabled={isRemoving}
            size="icon"
            variant="ghost"
          />
        }
      >
        {isRemoving ? <Spinner /> : <Trash2Icon />}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-danger-soft text-danger">
            <Trash2Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>Remove {title}?</AlertDialogTitle>
          <AlertDialogDescription>
            The AI stops answering from it from the next message. Past
            Conversations still name it as a source.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep document</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setOpen(false);
              onRemove();
            }}
            variant="destructive"
          >
            Remove document
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
