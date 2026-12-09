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

export const DeleteToolButton = ({
  toolName,
  isDeleting,
  onDelete,
}: {
  toolName: string;
  isDeleting: boolean;
  onDelete: () => void;
}) => {
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog onOpenChange={setOpen} open={open}>
      <AlertDialogTrigger
        render={
          <Button
            aria-label={`Delete ${toolName}`}
            disabled={isDeleting}
            size="icon"
            variant="ghost"
          />
        }
      >
        {isDeleting ? <Spinner /> : <Trash2Icon />}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-danger-soft text-danger">
            <Trash2Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>Delete {toolName}?</AlertDialogTitle>
          <AlertDialogDescription>
            The AI stops calling it from the next Agent run, and its secret
            headers are deleted. Past calls stay in the record.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep tool</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
            variant="destructive"
          >
            Delete tool
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
